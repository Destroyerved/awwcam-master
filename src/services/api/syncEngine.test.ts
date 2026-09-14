import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { syncEngine, calculateBackoffMs, isTransientError } from './syncEngine';
import { photoRepository } from '../../storage/photoRepository';
import { syncQueueRepository } from '../../storage/syncQueueRepository';
import { apiClient } from './apiClient';
import { getDB, closeDB } from '../../storage/db';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('SyncEngine (Local-First Synchronization Architecture)', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('syncQueue');
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await closeDB();
  });

  describe('Helper & Backoff Strategy', () => {
    it('calculates exponential backoff schedule correctly', () => {
      expect(calculateBackoffMs(0)).toBe(5000);
      expect(calculateBackoffMs(1)).toBe(15000);
      expect(calculateBackoffMs(2)).toBe(60000);
      expect(calculateBackoffMs(3)).toBe(300000);
      expect(calculateBackoffMs(4)).toBe(1800000);
      expect(calculateBackoffMs(10)).toBe(1800000); // Capped at max tier
    });

    it('identifies transient vs permanent errors correctly', () => {
      // Transient
      expect(isTransientError(0)).toBe(true);
      expect(isTransientError(500)).toBe(true);
      expect(isTransientError(502)).toBe(true);
      expect(isTransientError(503)).toBe(true);
      expect(isTransientError(429)).toBe(true);
      expect(isTransientError(200, 'TIMEOUT')).toBe(true);
      expect(isTransientError(200, 'NETWORK_ERROR')).toBe(true);

      // Permanent
      expect(isTransientError(400)).toBe(false);
      expect(isTransientError(401)).toBe(false);
      expect(isTransientError(403)).toBe(false);
      expect(isTransientError(404)).toBe(false);
      expect(isTransientError(413)).toBe(false);
    });
  });

  describe('End-to-End Sync Workflows', () => {
    it('captures photo offline, saves locally, then syncs to server when connection is available', async () => {
      // 1. Capture and save locally (simulating offline capture)
      const photoBlob = new Blob(['test-photo-bytes'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 1280,
        height: 960,
      });

      expect(saved.syncStatus).toBe('LOCAL');
      expect(saved.uploadId).toBeDefined();

      // Verify item was queued in syncQueue
      const queued = await syncQueueRepository.getAllItems();
      expect(queued).toHaveLength(1);
      expect(queued[0].localId).toBe(saved.id);
      expect(queued[0].operation).toBe('upload');

      // 2. Mock server upload succeeding
      const uploadSpy = vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValue({
        ok: true,
        status: 201,
        data: {
          id: 'server-photo-uuid-12345',
          uploadId: saved.uploadId,
          clientId: 'test-client',
        },
      });

      // 3. Process synchronization queue
      await syncEngine.processQueue();

      // Verify uploadPhoto was called with idempotency key
      expect(uploadSpy).toHaveBeenCalledWith(expect.any(FormData), saved.uploadId);

      // Verify local record updated to SYNCED and serverId persisted
      const updated = await photoRepository.getPhoto(saved.id);
      expect(updated?.syncStatus).toBe('SYNCED');
      expect(updated?.serverId).toBe('server-photo-uuid-12345');
      expect(updated?.retryCount).toBe(0);

      // Verify queue item removed
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });

    it('handles transient upload failures with exponential backoff retry', async () => {
      const photoBlob = new Blob(['test-bytes'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      // 1. Mock transient server error (503 Service Unavailable)
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: 'SERVER_UNAVAILABLE', message: 'Backend is restarting' },
      });

      await syncEngine.processQueue();

      // Verify retry was scheduled and status stayed LOCAL
      const photoAfterFail = await photoRepository.getPhoto(saved.id);
      expect(photoAfterFail?.syncStatus).toBe('LOCAL');
      expect(photoAfterFail?.retryCount).toBe(1);

      const queueAfterFail = await syncQueueRepository.getAllItems();
      expect(queueAfterFail).toHaveLength(1);
      expect(queueAfterFail[0].retryCount).toBe(1);
      expect(queueAfterFail[0].nextRetryAt).toBeGreaterThan(Date.now());

      // 2. Mock next retry succeeding
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'server-photo-recovered' },
      });

      // Advance retry timer to now and process
      queueAfterFail[0].nextRetryAt = Date.now();
      await syncQueueRepository.updateItem(queueAfterFail[0]);

      await syncEngine.processQueue();

      const photoAfterSuccess = await photoRepository.getPhoto(saved.id);
      expect(photoAfterSuccess?.syncStatus).toBe('SYNCED');
      expect(photoAfterSuccess?.serverId).toBe('server-photo-recovered');
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });

    it('marks photo as FAILED on permanent errors without auto-retrying', async () => {
      const photoBlob = new Blob(['corrupted-or-oversized'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      // Mock permanent error (413 Payload Too Large)
      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 413,
        error: { code: 'PHOTO_TOO_LARGE', message: 'Image exceeds maximum 15MB limit' },
      });

      await syncEngine.processQueue();

      const photo = await photoRepository.getPhoto(saved.id);
      expect(photo?.syncStatus).toBe('FAILED');
      expect(photo?.syncError).toContain('15MB limit');

      // Permanent error is removed from queue to prevent infinite retries
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });

    it('handles offline deletion by marking DELETING and executing remote deletion when online', async () => {
      const photoBlob = new Blob(['photo-to-delete'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      // Simulate synced state with a serverId
      await photoRepository.updatePhotoSyncStatus(saved.id, {
        syncStatus: 'SYNCED',
        serverId: 'remote-server-id-999',
      });
      await syncQueueRepository.clearQueue();

      // User deletes photo while offline
      await photoRepository.deletePhoto(saved.id);

      // 1. Photo is hidden from normal gallery query immediately
      const activePhotos = await photoRepository.getAllPhotos();
      expect(activePhotos.find((p) => p.id === saved.id)).toBeUndefined();

      // 2. Photo record in IDB is marked DELETING
      const rawRecord = await photoRepository.getPhoto(saved.id);
      expect(rawRecord?.syncStatus).toBe('DELETING');

      // 3. Delete operation queued in syncQueue
      const queue = await syncQueueRepository.getAllItems();
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('delete');
      expect(queue[0].serverId).toBe('remote-server-id-999');

      // 4. Connection returns: processQueue calls apiClient.delete
      const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({
        ok: true,
        status: 200,
      });

      await syncEngine.processQueue();

      expect(deleteSpy).toHaveBeenCalledWith('/api/photos/remote-server-id-999');

      // 5. Local record is permanently purged after server deletion
      expect(await photoRepository.getPhoto(saved.id)).toBeUndefined();
      expect(await syncQueueRepository.getAllItems()).toHaveLength(0);
    });

    it('syncNow() resets pending retry timers and processes queue immediately', async () => {
      const photoBlob = new Blob(['test-photo'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 800,
        height: 600,
      });

      // Put item in backoff state with future retry timer
      await syncQueueRepository.enqueue({
        localId: saved.id,
        operation: 'upload',
        retryCount: 2,
        nextRetryAt: Date.now() + 600_000, // 10 minutes in future
      });

      vi.spyOn(apiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 201,
        data: { id: 'synced-via-manual-now' },
      });

      // User clicks "SYNC NOW"
      const status = await syncEngine.syncNow();

      expect(status.pendingUploads).toBe(0);
      const photo = await photoRepository.getPhoto(saved.id);
      expect(photo?.syncStatus).toBe('SYNCED');
      expect(photo?.serverId).toBe('synced-via-manual-now');
    });
  });
});
