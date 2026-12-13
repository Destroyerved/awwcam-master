import type { SyncDeltaResponse } from '@awwcam/shared-types';
import { sharedApiClient } from './apiClient';
import { getClientId } from './clientIdentity';
import { photoRepository } from '../../storage/photoRepository';
import { preferencesRepository } from '../../storage/preferencesRepository';
import { syncQueueRepository } from '../../storage/syncQueueRepository';
import { SyncQueueItem } from '../../storage/db';
import { useGalleryStore } from '../../stores/galleryStore';
import { getFriendlyErrorMessage } from '../../utils/errorMessages';
import { isCloudSyncEnabled } from './syncConfig';

export const MAX_SYNC_RETRIES = 5;

// Exponential backoff tiers in milliseconds: 5s, 15s, 60s, 5m, 30m
export const BACKOFF_SCHEDULE_MS = [5_000, 15_000, 60_000, 300_000, 1_800_000];

export function calculateBackoffMs(retryCount: number): number {
  const index = Math.min(retryCount, BACKOFF_SCHEDULE_MS.length - 1);
  return BACKOFF_SCHEDULE_MS[Math.max(0, index)];
}

export function isTransientError(status: number, code?: string): boolean {
  if (status === 0 || status === 408 || status === 429 || status >= 500) {
    return true;
  }
  if (code === 'TIMEOUT' || code === 'NETWORK_ERROR') {
    return true;
  }
  return false;
}

export interface SyncEngineStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingUploads: number;
  pendingDeletes: number;
  failedUploads: number;
  lastSyncTime?: number;
  lastError?: string;
  isAuthenticated?: boolean;
}

export class SyncEngine {
  private isProcessing = false;
  private timer: any = null;
  private isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private listeners: Set<(status: SyncEngineStatus) => void> = new Set();
  private lastSyncTime?: number;
  private lastError?: string;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
    }
  }

  public subscribe(listener: (status: SyncEngineStatus) => void): () => void {
    this.listeners.add(listener);
    this.emitStatus();
    return () => this.listeners.delete(listener);
  }

  private async emitStatus(): Promise<void> {
    const queue = await syncQueueRepository.getAllItems();
    const pendingUploads = queue.filter((q) => q.operation === 'upload').length;
    const pendingDeletes = queue.filter((q) => q.operation === 'delete').length;
    const failedUploads = queue.filter((q) => (q.retryCount || 0) >= MAX_SYNC_RETRIES).length;

    const status: SyncEngineStatus = {
      isOnline: this.isOnline,
      isSyncing: this.isProcessing,
      pendingUploads,
      pendingDeletes,
      failedUploads,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
      isAuthenticated: sharedApiClient.isAuthenticated(),
    };

    for (const listener of this.listeners) {
      listener(status);
    }
  }

  private handleNetworkChange(online: boolean): void {
    this.isOnline = online;
    this.emitStatus();
    if (online) {
      this.processQueue();
    }
  }

  public startPeriodicSync(intervalMs = 15_000): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.processQueue();
    }, intervalMs);

    // Initial check
    this.processQueue();
  }

  public stopPeriodicSync(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Triggers manual synchronization immediately.
   * Resets nextRetryAt for all queue items so pending items are retried right away.
   */
  public async syncNow(): Promise<SyncEngineStatus> {
    if (!isCloudSyncEnabled() || !sharedApiClient.isAuthenticated()) {
      const currentQueue = await syncQueueRepository.getAllItems();
      return {
        isOnline: this.isOnline,
        isSyncing: false,
        pendingUploads: currentQueue.filter((q) => q.operation === 'upload').length,
        pendingDeletes: currentQueue.filter((q) => q.operation === 'delete').length,
        failedUploads: currentQueue.filter((q) => (q.retryCount || 0) >= MAX_SYNC_RETRIES).length,
        lastSyncTime: this.lastSyncTime,
        lastError: this.lastError,
        isAuthenticated: sharedApiClient.isAuthenticated(),
      };
    }

    const queue = await syncQueueRepository.getAllItems();
    for (const item of queue) {
      item.nextRetryAt = Date.now();
      await syncQueueRepository.updateItem(item);
    }

    await this.processQueue();
    await this.pullDeltaSync();

    const finalQueue = await syncQueueRepository.getAllItems();
    const pendingUploads = finalQueue.filter((q) => q.operation === 'upload').length;
    const pendingDeletes = finalQueue.filter((q) => q.operation === 'delete').length;
    const failedUploads = finalQueue.filter((q) => (q.retryCount || 0) >= MAX_SYNC_RETRIES).length;

    return {
      isOnline: this.isOnline,
      isSyncing: this.isProcessing,
      pendingUploads,
      pendingDeletes,
      failedUploads,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
      isAuthenticated: sharedApiClient.isAuthenticated(),
    };
  }

  /**
   * Performs authenticated delta sync using @awwcam/api-client when signed in.
   */
  public async pullDeltaSync(): Promise<SyncDeltaResponse | null> {
    if (!sharedApiClient.isAuthenticated() || !isCloudSyncEnabled()) {
      return null;
    }

    try {
      const sinceCursor = await preferencesRepository.getSyncCursor();
      const res = await sharedApiClient.syncDelta({
        sinceCursor,
        deviceId: getClientId(),
        mutations: [],
      });

      if (!res.ok || !res.data) {
        return null;
      }

      if (typeof res.data.nextCursor === 'number') {
        await preferencesRepository.saveSyncCursor(res.data.nextCursor);
      }

      // Reconcile server photo updates onto matching local records
      for (const remote of res.data.photos) {
        if (remote.uploadId) {
          const allLocal = await photoRepository.getAllPhotos();
          const match = allLocal.find(
            (p) => p.serverId === remote.id || p.uploadId === remote.uploadId
          );
          if (match) {
            await photoRepository.updatePhotoSyncStatus(match.id, {
              syncStatus: 'SYNCED',
              serverId: remote.id,
            });
          }
        }
      }

      this.lastSyncTime = Date.now();
      this.emitStatus();
      return res.data;
    } catch {
      return null;
    }
  }

  /**
   * Processes ready items from the persistent IndexedDB queue.
   */
  public async processQueue(): Promise<void> {
    if (
      this.isProcessing ||
      !isCloudSyncEnabled() ||
      !sharedApiClient.isAuthenticated()
    ) {
      return;
    }

    this.isProcessing = true;
    this.emitStatus();

    try {
      const readyItems = await syncQueueRepository.peekReadyItems(Date.now());
      if (readyItems.length === 0) {
        return;
      }

      for (const item of readyItems) {
        if (item.operation === 'upload') {
          await this.processUploadItem(item);
        } else if (item.operation === 'delete') {
          await this.processDeleteItem(item);
        }
      }

      this.lastSyncTime = Date.now();
      this.lastError = undefined;
    } catch (err: any) {
      this.lastError = err.message || String(err);
    } finally {
      this.isProcessing = false;
      this.emitStatus();
    }
  }

  private async processUploadItem(item: SyncQueueItem): Promise<void> {
    const photo = await photoRepository.getPhoto(item.localId);
    if (!photo || photo.syncStatus === 'DELETING' || photo.syncStatus === 'DELETED') {
      await syncQueueRepository.removeItem(item.id);
      return;
    }

    if (photo.syncStatus === 'SYNCED' && photo.serverId) {
      await syncQueueRepository.removeItem(item.id);
      return;
    }

    await photoRepository.updatePhotoSyncStatus(photo.id, {
      syncStatus: 'UPLOADING',
      lastSyncAttempt: Date.now(),
    });
    useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'UPLOADING');

    const uploadId = photo.uploadId || `up_${photo.id}`;
    const formData = new FormData();
    formData.append('id', uploadId);
    formData.append('uploadId', uploadId);
    formData.append('width', String(photo.width));
    formData.append('height', String(photo.height));
    formData.append('aspectRatio', photo.aspectRatio);
    formData.append('look', photo.filterId || 'classic');
    formData.append('filmProfileId', photo.filmProfileId || 'ccd-03');
    formData.append('adjustments', JSON.stringify(photo.adjustments || {}));
    formData.append('createdAt', String(photo.timestamp));
    if (photo.editRecipe) {
      formData.append('editRecipe', JSON.stringify(photo.editRecipe));
    }
    if (photo.exifMetadata) {
      formData.append('exif', JSON.stringify(photo.exifMetadata));
    }
    if (typeof photo.isFavorite === 'boolean') {
      formData.append('isFavorite', String(photo.isFavorite));
    }

    const fileBlob =
      typeof window !== 'undefined' && window.Blob
        ? new window.Blob([photo.blob], { type: photo.blob.type || 'image/jpeg' })
        : photo.blob;

    formData.append('file', fileBlob, photo.filename || 'photo.jpg');

    if (photo.thumbnailBlob) {
      const thumbBlob =
        typeof window !== 'undefined' && window.Blob
          ? new window.Blob([photo.thumbnailBlob], { type: photo.thumbnailBlob.type || 'image/jpeg' })
          : photo.thumbnailBlob;
      formData.append('thumbnail', thumbBlob, 'thumbnail.jpg');
    }

    const res = await sharedApiClient.uploadPhoto(formData, uploadId);

    if (res.ok && res.data?.id) {
      const serverId = res.data.id;
      await photoRepository.updatePhotoSyncStatus(photo.id, {
        syncStatus: 'SYNCED',
        serverId,
        retryCount: 0,
        syncError: undefined,
      });
      useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'SYNCED', serverId);
      await syncQueueRepository.removeItem(item.id);
      this.isOnline = true;
    } else {
      const status = res.status;
      const code = res.error?.code;
      const rawErrorMsg = res.error?.message || `Upload failed with status ${status}`;
      const friendlyErrorMsg = getFriendlyErrorMessage(code || rawErrorMsg);
      const effectiveErrorMsg = res.error?.message || friendlyErrorMsg;

      if (isTransientError(status, code)) {
        const nextRetryCount = (item.retryCount || 0) + 1;
        if (nextRetryCount >= MAX_SYNC_RETRIES) {
          await photoRepository.updatePhotoSyncStatus(photo.id, {
            syncStatus: 'FAILED',
            retryCount: nextRetryCount,
            syncError: effectiveErrorMsg,
          });
          useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'FAILED');
          item.retryCount = nextRetryCount;
          item.error = effectiveErrorMsg;
          item.nextRetryAt = Date.now() + 86_400_000;
          await syncQueueRepository.updateItem(item);
        } else {
          const delay = calculateBackoffMs(nextRetryCount);
          await photoRepository.updatePhotoSyncStatus(photo.id, {
            syncStatus: 'LOCAL',
            retryCount: nextRetryCount,
            syncError: effectiveErrorMsg,
          });
          useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'LOCAL');
          item.retryCount = nextRetryCount;
          item.error = effectiveErrorMsg;
          item.nextRetryAt = Date.now() + delay;
          await syncQueueRepository.updateItem(item);
        }
      } else {
        await photoRepository.updatePhotoSyncStatus(photo.id, {
          syncStatus: 'FAILED',
          syncError: effectiveErrorMsg,
        });
        useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'FAILED');
        await syncQueueRepository.removeItem(item.id);
      }
    }
  }

  private async processDeleteItem(item: SyncQueueItem): Promise<void> {
    if (!item.serverId) {
      await photoRepository.purgePhoto(item.localId);
      await syncQueueRepository.removeItem(item.id);
      return;
    }

    const res = await sharedApiClient.deletePhoto(item.serverId);

    if (res.ok || res.status === 404) {
      await photoRepository.purgePhoto(item.localId);
      await syncQueueRepository.removeItem(item.id);
      useGalleryStore.getState().removePhoto(item.localId);
      this.isOnline = true;
    } else {
      const status = res.status;
      const code = res.error?.code;

      if (isTransientError(status, code)) {
        const nextRetryCount = (item.retryCount || 0) + 1;
        const delay = calculateBackoffMs(nextRetryCount);
        item.retryCount = nextRetryCount;
        item.nextRetryAt = Date.now() + delay;
        await syncQueueRepository.updateItem(item);
      } else {
        await photoRepository.purgePhoto(item.localId);
        await syncQueueRepository.removeItem(item.id);
        useGalleryStore.getState().removePhoto(item.localId);
      }
    }
  }
}

export const syncEngine = new SyncEngine();
