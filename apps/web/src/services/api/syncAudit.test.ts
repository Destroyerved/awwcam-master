import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { syncEngine } from './syncEngine';
import { photoRepository } from '../../storage/photoRepository';
import { syncQueueRepository } from '../../storage/syncQueueRepository';
import { sharedApiClient } from './apiClient';
import { getDB, closeDB } from '../../storage/db';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { useGalleryStore } from '../../stores/galleryStore';

describe('Frontend Client Sync Audit & Integration Test Suite', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('syncQueue');
    useGalleryStore.getState().clearGallery();
    sharedApiClient.getTokenStorage().setTokens({
      accessToken: 'audit-access-jwt',
      refreshToken: 'audit-refresh-jwt',
    });
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    sharedApiClient.getTokenStorage().clearTokens();
    await closeDB();
  });

  describe('1. Offline Capture & Non-blocking Readiness', () => {
    it('captures photo offline and retains it in IndexedDB without blocking the user', async () => {
      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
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

      await syncEngine.processQueue();

      const stored = await photoRepository.getPhoto(saved.id);
      expect(stored).toBeDefined();
      expect(stored?.syncStatus).toBe('LOCAL');
      expect(stored?.retryCount).toBe(1);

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

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Server is overloaded' },
      });

      await syncEngine.processQueue();

      const queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems).toHaveLength(1);
      expect(queueItems[0].retryCount).toBe(1);

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 201,
        data: { id: 'server-recovered-uuid' } as any,
      });

      queueItems[0].nextRetryAt = Date.now() - 1000;
      await syncQueueRepository.updateItem(queueItems[0]);

      await syncEngine.processQueue();

      const syncedPhoto = await photoRepository.getPhoto(saved.id);
      expect(syncedPhoto?.syncStatus).toBe('SYNCED');
      expect(syncedPhoto?.serverId).toBe('server-recovered-uuid');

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

      await photoRepository.updatePhotoSyncStatus(saved.id, {
        serverId: 'srv-delete-test-123',
      });

      await photoRepository.deletePhoto(saved.id);

      const visiblePhotos = await photoRepository.getAllPhotos();
      expect(visiblePhotos.find((p) => p.id === saved.id)).toBeUndefined();

      let queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems.some((q) => q.operation === 'delete' && q.serverId === 'srv-delete-test-123')).toBe(true);

      vi.spyOn(sharedApiClient, 'deletePhoto').mockResolvedValueOnce({
        ok: false,
        status: 0,
        error: { code: 'NETWORK_ERROR', message: 'Network offline' },
      });

      await syncEngine.processQueue();

      queueItems = await syncQueueRepository.getAllItems();
      expect(queueItems).toHaveLength(1);
      expect(queueItems[0].retryCount).toBe(1);

      queueItems[0].nextRetryAt = Date.now() - 1000;
      await syncQueueRepository.updateItem(queueItems[0]);

      vi.spyOn(sharedApiClient, 'deletePhoto').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { deleted: true },
      });

      await syncEngine.processQueue();

      const purged = await photoRepository.getPhoto(saved.id);
      expect(purged).toBeUndefined();
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });
  });

  describe('4. Multi-Photo Batch Queue Processing', () => {
    it('processes multiple queued photos in sequence without state conflicts', async () => {
      const uploadSpy = vi.spyOn(sharedApiClient, 'uploadPhoto').mockImplementation(async (_formData, uploadId) => {
        return {
          ok: true,
          status: 201,
          data: { id: `srv_${uploadId}` } as any,
        };
      });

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
        filterId: 'vintage_warm',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '1:1',
        width: 1080,
        height: 1080,
      });

      expect(await syncQueueRepository.getAllItems()).toHaveLength(3);

      await syncEngine.processQueue();

      expect(uploadSpy).toHaveBeenCalledTimes(3);
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);

      for (const id of [p1.id, p2.id, p3.id]) {
        const synced = await photoRepository.getPhoto(id);
        expect(synced?.syncStatus).toBe('SYNCED');
        expect(synced?.serverId).toMatch(/^srv_/);
      }
    });
  });
});
