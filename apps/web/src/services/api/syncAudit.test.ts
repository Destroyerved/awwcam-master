import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { syncEngine } from './syncEngine';
import { photoRepository } from '../../storage/photoRepository';
import { syncQueueRepository } from '../../storage/syncQueueRepository';
import { apiClient } from './apiClient';
import { getDB, closeDB } from '../../storage/db';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { useGalleryStore } from '../../stores/galleryStore';

describe('Frontend Client Sync Audit & Integration Test Suite', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('syncQueue');
    useGalleryStore.getState().clearGallery();
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await closeDB();
  });

  describe('1. Offline Capture & Non-blocking Readiness', () => {
    it('captures photo offline and retains it in IndexedDB without blocking the user', async () => {
      // Mock network completely offline
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 0,
        error: { code: 'NETWORK_ERROR', message: 'Backend is unreachable' },
      });

      const photoBlob = new Blob(['offline-photo-data'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'monochrome',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '16:9',
        width: 1920,
        height: 1080,
      });

      expect(saved.syncStatus).toBe('LOCAL');
      expect(saved.id).toBeDefined();

      // Trigger sync queue processing while offline
      await syncEngine.processQueue();

      // Photo remains intact locally with syncStatus LOCAL and retry scheduled
      const stored = await photoRepository.getPhoto(saved.id);
      expect(stored).toBeDefined();
      expect(stored?.syncStatus).toBe('LOCAL');
      expect(stored?.retryCount).toBe(1);

      // Verify gallery store has the photo accessible
      const allPhotos = await photoRepository.getAllPhotos();
      expect(allPhotos).toHaveLength(1);
      expect(allPhotos[0].id).toBe(saved.id);
    });
  });

  describe('2. Transient Server Errors & Exponential Backoff', () => {
    it('handles HTTP 503 Service Unavailable with exponential backoff retry scheduling', async () => {
      const photoBlob = new Blob(['503-retry-test'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      // 1st attempt: 503
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Server is overloaded' },
      });

      await syncEngine.processQueue();

      const queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems).toHaveLength(1);
      expect(queueItems[0].retryCount).toBe(1);

      // 2nd attempt: Success upon server recovery
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 201,
        data: { id: 'server-recovered-uuid', status: 'synced' },
      });

      // Simulate backoff timer elapsed
      queueItems[0].nextRetryAt = Date.now() - 1000;
      await syncQueueRepository.updateItem(queueItems[0]);

      await syncEngine.processQueue();

      const syncedPhoto = await photoRepository.getPhoto(saved.id);
      expect(syncedPhoto?.syncStatus).toBe('SYNCED');
      expect(syncedPhoto?.serverId).toBe('server-recovered-uuid');

      // Queue item removed after success
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });
  });

  describe('3. Offline Deletion Workflow', () => {
    it('marks synced photo as DELETING and queues remote delete when offline', async () => {
      const photoBlob = new Blob(['synced-photo-bytes'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '1:1',
        width: 600,
        height: 600,
        syncStatus: 'SYNCED',
      });

      // Assign serverId
      await photoRepository.updatePhotoSyncStatus(saved.id, {
        serverId: 'srv-delete-test-123',
      });

      // 1. Delete while offline (queues operation and marks DELETING)
      await photoRepository.deletePhoto(saved.id);

      // Gallery query excludes DELETING photos immediately
      const visiblePhotos = await photoRepository.getAllPhotos();
      expect(visiblePhotos.find((p) => p.id === saved.id)).toBeUndefined();

      // Delete queue item is present
      let queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems.some((q) => q.operation === 'delete' && q.serverId === 'srv-delete-test-123')).toBe(true);

      // Offline attempt: network fails
      vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({
        ok: false,
        status: 0,
        error: { code: 'NETWORK_ERROR', message: 'Network offline' },
      });

      await syncEngine.processQueue();

      // Item is still in queue with retry scheduled
      queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems).toHaveLength(1);
      expect(queueItems[0].retryCount).toBe(1);

      // 2. Network restored: simulate backoff timer elapsed and retry delete
      queueItems[0].nextRetryAt = Date.now() - 1000;
      await syncQueueRepository.updateItem(queueItems[0]);

      vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { success: true },
      });

      await syncEngine.processQueue();

      // Photo record is purged completely from IndexedDB after remote deletion
      const purged = await photoRepository.getPhoto(saved.id);
      expect(purged).toBeUndefined();
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });
  });

  describe('4. Multi-Photo Batch Queue Processing', () => {
    it('processes multiple queued photos in sequence without state conflicts', async () => {
      const uploadSpy = vi.spyOn(apiClient, 'uploadPhoto').mockImplementation(async (_formData, uploadId) => {
        return {
          ok: true,
          status: 201,
          data: { id: `srv_${uploadId}`, status: 'synced' },
        };
      });

      // Enqueue 3 photos
      const p1 = await photoRepository.savePhoto({
        blob: new Blob(['photo-1'], { type: 'image/jpeg' }),
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      const p2 = await photoRepository.savePhoto({
        blob: new Blob(['photo-2'], { type: 'image/jpeg' }),
        filterId: 'nightVision',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '16:9',
        width: 1280,
        height: 720,
      });

      const p3 = await photoRepository.savePhoto({
        blob: new Blob(['photo-3'], { type: 'image/jpeg' }),
        filterId: 'crt',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '1:1',
        width: 500,
        height: 500,
      });

      expect(await syncQueueRepository.getAllItems()).toHaveLength(3);

      await syncEngine.processQueue();

      expect(uploadSpy).toHaveBeenCalledTimes(3);

      const r1 = await photoRepository.getPhoto(p1.id);
      const r2 = await photoRepository.getPhoto(p2.id);
      const r3 = await photoRepository.getPhoto(p3.id);

      expect(r1?.syncStatus).toBe('SYNCED');
      expect(r2?.syncStatus).toBe('SYNCED');
      expect(r3?.syncStatus).toBe('SYNCED');

      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });
  });
});
