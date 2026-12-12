import { apiClient } from './apiClient';
import { photoRepository } from '../../storage/photoRepository';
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
    // 1. Reset retry timers for all pending queue items
    const queue = await syncQueueRepository.getAllItems();
    for (const item of queue) {
      item.nextRetryAt = Date.now();
      await syncQueueRepository.updateItem(item);
    }

    // 2. Process queue
    await this.processQueue();

    // 3. Emit and return final status
    const finalQueue = await syncQueueRepository.getAllItems();
    const pendingUploads = finalQueue.filter((q) => q.operation === 'upload').length;
    const pendingDeletes = finalQueue.filter((q) => q.operation === 'delete').length;
    const failedUploads = finalQueue.filter((q) => (q.retryCount || 0) >= MAX_SYNC_RETRIES).length;

    const status: SyncEngineStatus = {
      isOnline: this.isOnline,
      isSyncing: this.isProcessing,
      pendingUploads,
      pendingDeletes,
      failedUploads,
      lastSyncTime: this.lastSyncTime,
      lastError: this.lastError,
    };

    return status;
  }

  /**
   * Processes ready items from the persistent IndexedDB queue.
   */
  public async processQueue(): Promise<void> {
    if (this.isProcessing || !isCloudSyncEnabled()) return;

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

    // If already synced with a serverId, remove from queue
    if (photo.syncStatus === 'SYNCED' && photo.serverId) {
      await syncQueueRepository.removeItem(item.id);
      return;
    }

    // 1. Mark as UPLOADING in IndexedDB and update gallery store
    await photoRepository.updatePhotoSyncStatus(photo.id, {
      syncStatus: 'UPLOADING',
      lastSyncAttempt: Date.now(),
    });
    useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'UPLOADING');

    // 2. Prepare multipart upload payload with idempotency key
    const uploadId = photo.uploadId || `up_${photo.id}`;
    const formData = new FormData();
    formData.append('id', uploadId);
    formData.append('uploadId', uploadId);
    formData.append('width', String(photo.width));
    formData.append('height', String(photo.height));
    formData.append('aspectRatio', photo.aspectRatio);
    formData.append('look', photo.filterId || 'classic');
    formData.append('adjustments', JSON.stringify(photo.adjustments || {}));
    formData.append('createdAt', String(photo.timestamp));
    // Ensure blob is an instance of window.Blob for jsdom / browser FormData compatibility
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

    const res = await apiClient.uploadPhoto(formData, uploadId);

    if (res.ok && res.data?.id) {
      // SUCCESS: record serverId and mark as SYNCED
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
        // Transient network / server failure: increment retry count and schedule backoff
        const nextRetryCount = (item.retryCount || 0) + 1;
        if (nextRetryCount >= MAX_SYNC_RETRIES) {
          // Reached max retries -> Mark FAILED
          await photoRepository.updatePhotoSyncStatus(photo.id, {
            syncStatus: 'FAILED',
            retryCount: nextRetryCount,
            syncError: effectiveErrorMsg,
          });
          useGalleryStore.getState().updatePhotoSyncStatus?.(photo.id, 'FAILED');
          item.retryCount = nextRetryCount;
          item.error = effectiveErrorMsg;
          item.nextRetryAt = Date.now() + 86_400_000; // Hold retry until manual trigger
          await syncQueueRepository.updateItem(item);
        } else {
          // Schedule exponential backoff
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
        // Permanent failure (400, 403, 413, invalid format) -> Mark FAILED and do not retry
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
      // No server ID needed to delete, hard remove local record
      await photoRepository.purgePhoto(item.localId);
      await syncQueueRepository.removeItem(item.id);
      return;
    }

    const res = await apiClient.delete(`/api/photos/${encodeURIComponent(item.serverId)}`);

    if (res.ok || res.status === 404) {
      // Success or already deleted on server -> hard purge local record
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
        // Permanent error -> purge anyway to prevent stale state
        await photoRepository.purgePhoto(item.localId);
        await syncQueueRepository.removeItem(item.id);
        useGalleryStore.getState().removePhoto(item.localId);
      }
    }
  }
}

export const syncEngine = new SyncEngine();
