export const PRODUCT_IMAGE_PRESET = {
  maxWidth: 800,
  maxHeight: 800,
  maxKB: 100,
} as const;

export const BANNER_DESKTOP_PRESET = {
  maxWidth: 1600,
  maxHeight: 900,
  maxKB: 250,
} as const;

export const BANNER_MOBILE_PRESET = {
  maxWidth: 1080,
  maxHeight: 608,
  maxKB: 150,
} as const;

export interface CompressedBase64Result {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  base64Bytes: number;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

export interface CompressImageOptions {
  maxWidth: number;
  maxHeight: number;
  maxKB: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function isDataUrl(value: string | undefined): boolean {
  return typeof value === 'string' && value.trimStart().startsWith('data:image/');
}

/** Exact UTF-8 byte size of a string stored inside a Firestore document field. */
export function getStringByteSize(value: string | undefined): number {
  if (!value) return 0;
  return value.length;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert compressed image to Base64 data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image data.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function decodeImage(
  file: File
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement for browsers that reject options or format
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Could not decode this image file. Please try a JPG, PNG, or WebP photo.'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxWidth, height: maxHeight };
  }
  const scale = Math.min(1, maxWidth / srcWidth, maxHeight / srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

async function compressWithFormat(
  decoded: {
    width: number;
    height: number;
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  },
  mimeType: 'image/webp' | 'image/jpeg',
  maxWidth: number,
  maxHeight: number,
  maxBytes: number
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  actualMime: 'image/webp' | 'image/jpeg';
} | null> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas compression is unavailable in this browser.');
  }

  let currentMaxW = maxWidth;
  let currentMaxH = maxHeight;
  const qualitySteps = [0.88, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4, 0.32, 0.24, 0.18];

  for (let pass = 0; pass < 6; pass++) {
    const { width, height } = computeTargetDimensions(
      decoded.width,
      decoded.height,
      currentMaxW,
      currentMaxH
    );
    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.draw(ctx, width, height);

    const qualities = pass === 0 ? qualitySteps : [0.74, 0.62, 0.5, 0.38, 0.28, 0.18];
    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, mimeType, q);
      if (!blob) continue;

      // Older Safari returns image/png when asked for image/webp; bail out so JPEG fallback runs
      if (mimeType === 'image/webp' && blob.type !== 'image/webp') {
        return null;
      }

      if (blob.size < maxBytes) {
        return {
          blob,
          width,
          height,
          actualMime: mimeType,
        };
      }
    }

    currentMaxW = Math.max(320, Math.round(currentMaxW * 0.82));
    currentMaxH = Math.max(240, Math.round(currentMaxH * 0.82));
  }

  return null;
}

/**
 * Resizes an image within maxWidth × maxHeight (preserving aspect ratio), compresses
 * via Canvas API (WebP preferred, JPEG fallback) strictly under maxKB, and returns
 * a Base64 data URL ready to be saved directly inside a Firestore document (Spark plan).
 */
export async function compressImageToBase64(
  file: File,
  options: CompressImageOptions
): Promise<CompressedBase64Result> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }

  const maxWidth = Math.max(100, Math.round(options.maxWidth));
  const maxHeight = Math.max(100, Math.round(options.maxHeight));
  const maxKB = Math.max(20, Math.round(options.maxKB));
  // Multiply by 990 bytes so output is strictly under maxKB in both decimal (1000) and binary (1024) units
  const maxBytes = maxKB * 990;

  const decoded = await decodeImage(file);
  try {
    let compressed = await compressWithFormat(decoded, 'image/webp', maxWidth, maxHeight, maxBytes);
    if (!compressed) {
      compressed = await compressWithFormat(decoded, 'image/jpeg', maxWidth, maxHeight, maxBytes);
    }

    if (!compressed || compressed.blob.size >= maxBytes) {
      throw new Error(
        `Could not compress this image under ${maxKB} KB. Please choose a simpler or smaller photo.`
      );
    }

    const dataUrl = await blobToDataUrl(compressed.blob);
    return {
      dataUrl,
      originalBytes: file.size,
      compressedBytes: compressed.blob.size,
      base64Bytes: dataUrl.length,
      width: compressed.width,
      height: compressed.height,
      mimeType: compressed.actualMime,
    };
  } finally {
    decoded.cleanup();
  }
}
