import type { EditRecipe, ExifMetadata } from '@awwcam/shared-types';
import { getDB, closeDB, StoredPhotoRecord, LocalPhotoSyncStatus } from './db';
import { syncQueueRepository } from './syncQueueRepository';
import { requestPersistentStorage } from './persistence';
import { isCloudSyncEnabled } from '../services/api/syncConfig';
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
  if (typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'QuotaExceededError') {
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
  rawBlob?: Blob;
  timestamp?: number;
  filterId: string;
  adjustments: AdjustmentValues;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  filename?: string;
  id?: string;
  uploadId?: string;
  syncStatus?: LocalPhotoSyncStatus;

  // Extended photographic & format metadata (human-readable)
  aspectRatioLabel?: string;
  frameStyle?: string;
  grainPreset?: string;
  grainDensity?: number;
  digicamProfile?: string;
  photoMode?: string;
  filterName?: string;

  // Color Treatment metadata
  colorTreatmentType?: 'none' | 'monochrome' | 'duotone';
  monochromeColor?: string;
  monochromeStrength?: number;
  duotoneShadowColor?: string;
  duotoneHighlightColor?: string;
  duotoneStrength?: number;
  duotoneMidpoint?: number;

  // v3 Studio & Library metadata
  filmProfileId?: string;
  isFavorite?: boolean;
  albumIds?: string[];
  editRecipe?: EditRecipe;
  exifMetadata?: ExifMetadata;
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
    const uploadId = input.uploadId ?? `up_${id}`;
    const syncStatus: LocalPhotoSyncStatus = input.syncStatus ?? 'LOCAL';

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
      uploadId,
      blob: input.blob,
      thumbnailBlob,
      rawBlob: input.rawBlob,
      timestamp,
      syncStatus,
      filterId: input.filterId,
      adjustments: input.adjustments,
      aspectRatio: input.aspectRatio,
      width: input.width,
      height: input.height,
      filename,
      retryCount: 0,
      aspectRatioLabel: input.aspectRatioLabel,
      frameStyle: input.frameStyle,
      grainPreset: input.grainPreset,
      grainDensity: input.grainDensity,
      digicamProfile: input.digicamProfile,
      photoMode: input.photoMode,
      filterName: input.filterName,
      ...(input.filmProfileId ? { filmProfileId: input.filmProfileId } : {}),
      ...(typeof input.isFavorite === 'boolean' ? { isFavorite: input.isFavorite } : {}),
      ...(input.albumIds ? { albumIds: input.albumIds } : {}),
      ...(input.editRecipe ? { editRecipe: input.editRecipe } : {}),
      ...(input.exifMetadata ? { exifMetadata: input.exifMetadata } : {}),
    };

    // Retain only relevant Color Treatment metadata (no redundant null fields)
    if (input.colorTreatmentType && input.colorTreatmentType !== 'none') {
      record.colorTreatmentType = input.colorTreatmentType;
      if (input.colorTreatmentType === 'monochrome') {
        if (input.monochromeColor) record.monochromeColor = input.monochromeColor;
        if (typeof input.monochromeStrength === 'number') record.monochromeStrength = input.monochromeStrength;
      } else if (input.colorTreatmentType === 'duotone') {
        if (input.duotoneShadowColor) record.duotoneShadowColor = input.duotoneShadowColor;
        if (input.duotoneHighlightColor) record.duotoneHighlightColor = input.duotoneHighlightColor;
        if (typeof input.duotoneStrength === 'number') record.duotoneStrength = input.duotoneStrength;
        if (typeof input.duotoneMidpoint === 'number') record.duotoneMidpoint = input.duotoneMidpoint;
      }
    }

    let attempt = 0;
    while (true) {
      try {
        const db = await getDB();
        await db.put('photos', record);

        if (input.editRecipe) {
          try {
            await db.put('editRecipes', {
              photoId: id,
              editRecipe: input.editRecipe,
              updatedAt: Date.now(),
            });
          } catch {
            // Non-critical secondary store mirror
          }
        }

        // Ask the browser not to evict the photo library under storage pressure (fire and forget)
        void requestPersistentStorage();

        // Enqueue to persistent background sync queue if it's local and a sync backend exists
        if (syncStatus === 'LOCAL' && isCloudSyncEnabled()) {
          try {
            await syncQueueRepository.enqueue({
              localId: id,
              operation: 'upload',
              retryCount: 0,
              nextRetryAt: Date.now(),
            });
          } catch (qErr) {
            console.warn('[photoRepository] Failed to enqueue upload into syncQueue:', qErr);
          }
        }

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
   * Updates synchronization state and serverId for a local photo.
   */
  async updatePhotoSyncStatus(
    id: string,
    updates: Partial<Pick<StoredPhotoRecord, 'syncStatus' | 'serverId' | 'lastSyncAttempt' | 'retryCount' | 'syncError'>>
  ): Promise<void> {
    const db = await getDB();
    const existing = await db.get('photos', id);
    if (!existing) return;

    const updated: StoredPhotoRecord = {
      ...existing,
      ...updates,
      syncStatus: updates.syncStatus ?? existing.syncStatus,
    };

    await db.put('photos', updated);
  },

  /**
   * Toggles isFavorite flag for a photo in IndexedDB.
   */
  async toggleFavorite(id: string): Promise<boolean> {
    const db = await getDB();
    const existing = await db.get('photos', id);
    if (!existing) return false;
    const nextFav = !existing.isFavorite;
    await db.put('photos', {
      ...existing,
      isFavorite: nextFav,
      version: (existing.version ?? 1) + 1,
    });
    return nextFav;
  },

  /**
   * Updates EXIF / descriptive metadata (title, caption, tags, GPS strip) non-destructively.
   */
  async updatePhotoMetadata(
    id: string,
    exifMetadata: ExifMetadata
  ): Promise<StoredPhotoRecord | undefined> {
    const db = await getDB();
    const existing = await db.get('photos', id);
    if (!existing) return undefined;
    const updated: StoredPhotoRecord = {
      ...existing,
      exifMetadata: {
        ...existing.exifMetadata,
        ...exifMetadata,
      },
      version: (existing.version ?? 1) + 1,
    };
    await db.put('photos', updated);
    return updated;
  },

  /**
   * Updates a photo's rendered blob + editRecipe non-destructively while keeping rawBlob pristine.
   */
  async updatePhotoRecipe(
    id: string,
    updates: {
      blob?: Blob;
      thumbnailBlob?: Blob;
      editRecipe?: EditRecipe;
      filterId?: string;
      filterName?: string;
      digicamProfile?: string;
      filmProfileId?: string;
      photoMode?: string;
      adjustments?: AdjustmentValues;
      aspectRatio?: AspectRatio;
      aspectRatioLabel?: string;
      frameStyle?: string;
      grainPreset?: string;
      grainDensity?: number;
      width?: number;
      height?: number;
      colorTreatmentType?: 'none' | 'monochrome' | 'duotone';
      monochromeColor?: string;
      monochromeStrength?: number;
      duotoneShadowColor?: string;
      duotoneHighlightColor?: string;
      duotoneStrength?: number;
      duotoneMidpoint?: number;
    }
  ): Promise<StoredPhotoRecord | undefined> {
    const db = await getDB();
    const existing = await db.get('photos', id);
    if (!existing) return undefined;

    let nextThumb = updates.thumbnailBlob ?? existing.thumbnailBlob;
    if (updates.blob && !updates.thumbnailBlob) {
      try {
        nextThumb = await generateThumbnail(updates.blob, 320);
      } catch {
        nextThumb = updates.blob;
      }
    }

    const updated: StoredPhotoRecord = {
      ...existing,
      rawBlob: existing.rawBlob ?? existing.blob,
      ...(updates.blob ? { blob: updates.blob } : {}),
      thumbnailBlob: nextThumb,
      ...(updates.editRecipe ? { editRecipe: updates.editRecipe } : {}),
      ...(updates.filterId !== undefined ? { filterId: updates.filterId } : {}),
      ...(updates.filterName !== undefined ? { filterName: updates.filterName } : {}),
      ...(updates.digicamProfile !== undefined ? { digicamProfile: updates.digicamProfile } : {}),
      ...(updates.filmProfileId !== undefined ? { filmProfileId: updates.filmProfileId } : {}),
      ...(updates.photoMode !== undefined ? { photoMode: updates.photoMode } : {}),
      ...(updates.adjustments ? { adjustments: updates.adjustments } : {}),
      ...(updates.aspectRatio !== undefined ? { aspectRatio: updates.aspectRatio } : {}),
      ...(updates.aspectRatioLabel !== undefined ? { aspectRatioLabel: updates.aspectRatioLabel } : {}),
      ...(updates.frameStyle !== undefined ? { frameStyle: updates.frameStyle } : {}),
      ...(updates.grainPreset !== undefined ? { grainPreset: updates.grainPreset } : {}),
      ...(updates.grainDensity !== undefined ? { grainDensity: updates.grainDensity } : {}),
      ...(updates.width !== undefined ? { width: updates.width } : {}),
      ...(updates.height !== undefined ? { height: updates.height } : {}),
      ...(updates.colorTreatmentType !== undefined
        ? {
            colorTreatmentType: updates.colorTreatmentType,
            monochromeColor: updates.monochromeColor,
            monochromeStrength: updates.monochromeStrength,
            duotoneShadowColor: updates.duotoneShadowColor,
            duotoneHighlightColor: updates.duotoneHighlightColor,
            duotoneStrength: updates.duotoneStrength,
            duotoneMidpoint: updates.duotoneMidpoint,
          }
        : {}),
      version: (existing.version ?? 1) + 1,
    };

    await db.put('photos', updated);
    if (updates.editRecipe) {
      await db.put('editRecipes', {
        photoId: id,
        editRecipe: updates.editRecipe,
        updatedAt: Date.now(),
      });
    }
    return updated;
  },

  /**
   * Retrieves all active photos sorted in reverse chronological order (newest first).
   * Excludes photos in DELETING or DELETED state.
   */
  async getAllPhotos(): Promise<StoredPhotoRecord[]> {
    const db = await getDB();
    const photos = await db.getAllFromIndex('photos', 'by-timestamp');
    return photos
      .reverse()
      .filter((p) => p.syncStatus !== 'DELETING' && p.syncStatus !== 'DELETED');
  },

  /**
   * Retrieves all active photo metadata with thumbnails only.
   * Excludes photos in DELETING or DELETED state.
   */
  async getAllPhotoMetadata(): Promise<Omit<StoredPhotoRecord, 'blob'>[]> {
    const db = await getDB();
    const photos = await db.getAllFromIndex('photos', 'by-timestamp');
    return photos
      .reverse()
      .filter((p) => p.syncStatus !== 'DELETING' && p.syncStatus !== 'DELETED')
      .map(({ blob: _blob, ...metadata }) => metadata);
  },

  /**
   * Deletes or schedules deletion of a photo record.
   * If photo has a serverId, marks as DELETING and queues remote delete;
   * If local only, deletes from IndexedDB immediately.
   */
  async deletePhoto(id: string): Promise<void> {
    const db = await getDB();
    const photo = await db.get('photos', id);

    if (photo && photo.serverId) {
      // Mark as DELETING locally so it hides from gallery, and queue server deletion
      await this.updatePhotoSyncStatus(id, { syncStatus: 'DELETING' });
      await syncQueueRepository.enqueue({
        localId: id,
        serverId: photo.serverId,
        operation: 'delete',
        retryCount: 0,
        nextRetryAt: Date.now(),
      });
    } else {
      // Local only photo: delete immediately from store and queue
      await db.delete('photos', id);
      await db.delete('editRecipes', id).catch(() => {});
      await syncQueueRepository.removeItemsForPhoto(id);
    }
  },

  /**
   * Hard removes a photo record from IndexedDB (after confirmed server deletion).
   */
  async purgePhoto(id: string): Promise<void> {
    const db = await getDB();
    await db.delete('photos', id);
    await db.delete('editRecipes', id).catch(() => {});
    await syncQueueRepository.removeItemsForPhoto(id);
  },

  /**
   * Clears all photos from the store and sync queue.
   */
  async clearAllPhotos(): Promise<void> {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('editRecipes');
    await syncQueueRepository.clearQueue();
  },
};
