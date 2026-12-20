import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';
import { compressImage, CompressedImageResult } from './imageCompression';

export type StorageFolder = 'products' | 'banners';

export interface UploadImageOptions {
  onStageChange?: (stage: 'compressing' | 'uploading') => void;
  onCompressed?: (compressed: CompressedImageResult) => void;
  onProgress?: (percent: number) => void;
}

export interface UploadImageResult extends CompressedImageResult {
  url: string;
  path: string;
}

export interface FormattedStorageError {
  code: string;
  message: string;
  hint: string;
  fullText: string;
}

export function formatStorageError(error: unknown, folder: StorageFolder = 'products'): FormattedStorageError {
  const err = error as { code?: string; message?: string } | null;
  const code = typeof err?.code === 'string' && err.code.trim() ? err.code.trim() : 'upload/error';
  const rawMessage =
    typeof err?.message === 'string' && err.message.trim()
      ? err.message.trim()
      : 'An unexpected error occurred while uploading the image.';

  let hint = `Verify Firebase Storage is enabled and rules allow authenticated writes to /${folder}/{fileName} in h21-cables.`;
  switch (code) {
    case 'storage/unauthorized':
      hint = `In Firebase Console (h21-cables) → Storage → Rules, allow signed-in admin users to write to /${folder}/{fileName}.`;
      break;
    case 'storage/unauthenticated':
      hint = 'Please sign out and sign back in to the Admin Panel before uploading.';
      break;
    case 'storage/bucket-not-found':
      hint = 'Enable Firebase Storage (Get Started) in your h21-cables Firebase Console.';
      break;
    case 'storage/project-not-found':
      hint = 'Check that the Firebase projectId (h21-cables) matches your Firebase Console.';
      break;
    case 'storage/quota-exceeded':
      hint = 'Free up space or upgrade the Storage plan in your h21-cables Firebase Console.';
      break;
    case 'storage/retry-limit-exceeded':
      hint = 'Upload timed out on a slow/unstable connection. Check internet and try again.';
      break;
    case 'storage/canceled':
      hint = 'Upload was canceled before completing. Select the image again to retry.';
      break;
    case 'storage/invalid-argument':
      hint = 'Choose a valid JPG, PNG, or WebP image file and try again.';
      break;
    default:
      if (code === 'upload/error') {
        hint = 'Please try another JPG, PNG, or WebP image file, or paste a direct Image URL below.';
      }
      break;
  }

  const fullText = `${code}: ${rawMessage}`;
  return {
    code,
    message: rawMessage,
    hint,
    fullText,
  };
}

/**
 * Shared Firebase Storage image uploader for Products and Banners.
 * Compresses the image in the browser to fit within maxWidth × maxHeight and strictly under maxKB,
 * then uploads via uploadBytesResumable to `${folder}/${timestamp}-${filename}` with live progress.
 */
export async function uploadImageToStorage(
  file: File,
  folder: StorageFolder,
  maxWidth: number,
  maxHeight: number,
  maxKB: number,
  options?: UploadImageOptions
): Promise<UploadImageResult> {
  options?.onStageChange?.('compressing');
  const compressed = await compressImage(file, { maxWidth, maxHeight, maxKB });
  options?.onCompressed?.(compressed);

  options?.onStageChange?.('uploading');
  options?.onProgress?.(0);

  const safeName = compressed.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
  const path = `${folder}/${Date.now()}-${safeName}`;
  const storageRef = ref(storage, path);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, compressed.file, {
      contentType: compressed.mimeType,
      cacheControl: 'public,max-age=31536000,immutable',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(100, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          options?.onProgress?.(pct);
        }
      },
      (error) => {
        reject(error);
      },
      () => {
        options?.onProgress?.(100);
        resolve();
      }
    );
  });

  const url = await getDownloadURL(storageRef);
  return {
    ...compressed,
    url,
    path,
  };
}
