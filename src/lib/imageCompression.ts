export const MAX_PRODUCT_IMAGE_DIMENSION = 800;
/** Strictly under 100 KB in both decimal (100,000 B) and binary (102,400 B). */
export const MAX_PRODUCT_IMAGE_BYTES = 99 * 1000;

export interface CompressedImageResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function buildCompressedFileName(originalName: string, mimeType: 'image/webp' | 'image/jpeg'): string {
  const withoutExt = originalName.replace(/\.[^/.]+$/, '');
  const sanitized = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const ext = mimeType === 'image/webp' ? 'webp' : 'jpg';
  return `${sanitized || 'product-image'}.${ext}`;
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
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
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
      el.onerror = () => reject(new Error('Could not decode this image file. Please try a JPG, PNG, or WebP photo.'));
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
  maxDim: number
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: maxDim, height: maxDim };
  }
  const scale = Math.min(1, maxDim / srcWidth, maxDim / srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

async function compressWithFormat(
  decoded: { width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void },
  mimeType: 'image/webp' | 'image/jpeg',
  maxDimension: number,
  maxBytes: number
): Promise<{ blob: Blob; width: number; height: number; actualMime: 'image/webp' | 'image/jpeg' } | null> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas compression is unavailable in this browser.');
  }

  let currentMax = maxDimension;
  const qualitySteps = [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3, 0.24, 0.18];

  for (let pass = 0; pass < 5; pass++) {
    const { width, height } = computeTargetDimensions(decoded.width, decoded.height, currentMax);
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

    const qualities = pass === 0 ? qualitySteps : [0.72, 0.6, 0.48, 0.36, 0.26, 0.18];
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

    currentMax = Math.max(320, Math.round(currentMax * 0.82));
  }

  return null;
}

/**
 * Resizes an image to max 800x800px (preserving aspect ratio) and compresses it
 * using Canvas API (WebP preferred, JPEG fallback) strictly under 100 KB.
 */
export async function compressProductImage(
  file: File,
  options?: { maxDimension?: number; maxBytes?: number }
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }

  const maxDimension = options?.maxDimension ?? MAX_PRODUCT_IMAGE_DIMENSION;
  const maxBytes = options?.maxBytes ?? MAX_PRODUCT_IMAGE_BYTES;
  const decoded = await decodeImage(file);

  try {
    // Prefer WebP first for smallest clean output; fall back to JPEG automatically
    let compressed = await compressWithFormat(decoded, 'image/webp', maxDimension, maxBytes);
    if (!compressed) {
      compressed = await compressWithFormat(decoded, 'image/jpeg', maxDimension, maxBytes);
    }

    if (!compressed || compressed.blob.size >= maxBytes) {
      throw new Error(
        'Could not compress this image under 100 KB. Please choose a clearer or smaller photo.'
      );
    }

    const fileName = buildCompressedFileName(file.name, compressed.actualMime);
    const compressedFile = new File([compressed.blob], fileName, {
      type: compressed.actualMime,
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      previewUrl: URL.createObjectURL(compressed.blob),
      originalBytes: file.size,
      compressedBytes: compressed.blob.size,
      width: compressed.width,
      height: compressed.height,
      mimeType: compressed.actualMime,
    };
  } finally {
    decoded.cleanup();
  }
}
