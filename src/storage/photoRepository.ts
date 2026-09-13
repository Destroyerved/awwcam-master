import { getDB, closeDB, StoredPhotoRecord } from './db';
import { AspectRatio } from '../types/capture';
import { AdjustmentValues } from '../types/filter';
import { calculateCappedDimensions } from '../rendering/resolution';
import { canvasToBlob } from '../capture/capturePipeline';
import { generateFilename } from '../capture/captureUtils';

export class StorageQuotaExceededError extends Error {
  constructor(message = 'Storage quota exceeded. Please free up space by deleting older photos.') {
    super(message);
    this.name = 'StorageQuotaExceededError';
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof StorageQuotaExceededError) return true;
  if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)) {
    return true;
  }
  if (typeof err === 'object' && 'name' in err && (err as any).name === 'QuotaExceededError') {
    return true;
  }
  if (err instanceof Error && err.message.toLowerCase().includes('quota')) {
    return true;
  }
  return false;
}

export interface SavePhotoInput {
  blob: Blob;
  thumbnailBlob?: Blob;
  timestamp?: number;
  filterId: string;
  adjustments: AdjustmentValues;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  filename?: string;
  id?: string;
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      URL.revokeObjectURL(url);
      resolve(img);
    }
  });
}

/**
 * Generates a scaled-down thumbnail Blob from a source Blob, Image, or Canvas.
 */
export async function generateThumbnail(
  source: Blob | HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  maxEdge = 320
): Promise<Blob> {
  let imgSource: HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  let shouldCloseBitmap = false;

  if (source instanceof Blob) {
    if (typeof createImageBitmap !== 'undefined') {
      try {
        imgSource = await createImageBitmap(source);
        shouldCloseBitmap = true;
      } catch {
        imgSource = await loadImageFromBlob(source);
      }
    } else {
      imgSource = await loadImageFromBlob(source);
    }
  } else {
    imgSource = source;
  }

  try {
    const srcWidth =
      'naturalWidth' in imgSource ? imgSource.naturalWidth || imgSource.width : imgSource.width;
    const srcHeight =
      'naturalHeight' in imgSource ? imgSource.naturalHeight || imgSource.height : imgSource.height;

    const { width, height } = calculateCappedDimensions(srcWidth, srcHeight, maxEdge);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(width, 1);
    canvas.height = Math.max(height, 1);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(imgSource as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    }

    const thumbBlob = await canvasToBlob(canvas, 0.85);
    return thumbBlob;
  } finally {
    if (shouldCloseBitmap && 'close' in imgSource! && typeof (imgSource as ImageBitmap).close === 'function') {
      (imgSource as ImageBitmap).close();
    }
  }
}

export const photoRepository = {
  /**
   * Saves a captured or edited photo with generated thumbnail to IndexedDB.
   * Includes automatic retry with connection recovery for transient write failures.
   */
  async savePhoto(input: SavePhotoInput, maxRetries = 2): Promise<StoredPhotoRecord> {
    const id = input.id ?? `photo_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const timestamp = input.timestamp ?? Date.now();
    const filename = input.filename ?? generateFilename();

    // Generate thumbnail if not explicitly provided
    let thumbnailBlob = input.thumbnailBlob;
    if (!thumbnailBlob) {
      try {
        thumbnailBlob = await generateThumbnail(input.blob, 320);
      } catch (err) {
        console.warn('[photoRepository] Failed to generate thumbnail, using original blob as fallback:', err);
        thumbnailBlob = input.blob;
      }
    }

    const record: StoredPhotoRecord = {
      id,
      blob: input.blob,
      thumbnailBlob,
      timestamp,
      filterId: input.filterId,
      adjustments: input.adjustments,
      aspectRatio: input.aspectRatio,
      width: input.width,
      height: input.height,
      filename,
    };

    let attempt = 0;
    while (true) {
      try {
        const db = await getDB();
        await db.put('photos', record);
        return record;
      } catch (err) {
        if (isQuotaExceededError(err)) {
          throw new StorageQuotaExceededError();
        }

        attempt += 1;
        if (attempt > maxRetries) {
          console.error(`[photoRepository] Failed to save photo to IndexedDB after ${attempt} attempts:`, err);
          throw err;
        }

        console.warn(`[photoRepository] Save attempt ${attempt} failed, recovering connection and retrying...`, err);
        try {
          await closeDB();
        } catch {
          // Ignore close error
        }

        // Exponential backoff: 50ms, 150ms
        await new Promise((resolve) => setTimeout(resolve, attempt * 50));
      }
    }
  },

  /**
   * Retrieves a single photo record by ID.
   */
  async getPhoto(id: string): Promise<StoredPhotoRecord | undefined> {
    const db = await getDB();
    return db.get('photos', id);
  },

  /**
   * Retrieves all photos sorted in reverse chronological order (newest first).
   * Includes full blobs — use getAllPhotoMetadata() when only thumbnails are needed.
   */
  async getAllPhotos(): Promise<StoredPhotoRecord[]> {
    const db = await getDB();
    const photos = await db.getAllFromIndex('photos', 'by-timestamp');
    // Index retrieves ascending, reverse for newest first
    return photos.reverse();
  },

  /**
   * Retrieves all photo metadata with thumbnails only (no full-size blobs).
   * Used by the gallery grid to avoid holding N full-res images in memory.
   */
  async getAllPhotoMetadata(): Promise<Omit<StoredPhotoRecord, 'blob'>[]> {
    const db = await getDB();
    const photos = await db.getAllFromIndex('photos', 'by-timestamp');
    return photos.reverse().map(({ blob: _blob, ...metadata }) => metadata);
  },

  /**
   * Deletes a photo record by ID.
   */
  async deletePhoto(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('photos', id);
  },

  /**
   * Clears all photos from the store.
   */
  async clearAllPhotos(): Promise<void> {
    const db = await getDB();
    await db.clear('photos');
  },
};
