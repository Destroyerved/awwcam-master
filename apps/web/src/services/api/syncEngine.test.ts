import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { syncEngine, calculateBackoffMs, isTransientError } from './syncEngine';
import { photoRepository } from '../../storage/photoRepository';
import { syncQueueRepository } from '../../storage/syncQueueRepository';
import { apiClient, sharedApiClient } from './apiClient';
import { getDB, closeDB } from '../../storage/db';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('SyncEngine (Local-First Synchronization Architecture)', () => {
  beforeEach(async () => {
    const db = await getDB();
    await db.clear('photos');
    await db.clear('syncQueue');
    sharedApiClient.getTokenStorage().setTokens({
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
    });
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    sharedApiClient.getTokenStorage().clearTokens();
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

  describe('Unauthenticated Local-Only Isolation', () => {
    it('stays cleanly idle without firing HTTP requests when unauthenticated', async () => {
      sharedApiClient.getTokenStorage().clearTokens();

      const photoBlob = new Blob(['local-only-bytes'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: photoBlob,
        filterId: 'classic',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 1280,
        height: 960,
      });

      const sharedUploadSpy = vi.spyOn(sharedApiClient, 'uploadPhoto');
      const legacyUploadSpy = vi.spyOn(apiClient, 'uploadPhoto');

      await syncEngine.processQueue();
      const status = await syncEngine.syncNow();

      expect(sharedUploadSpy).not.toHaveBeenCalled();
      expect(legacyUploadSpy).not.toHaveBeenCalled();
      expect(status.isAuthenticated).toBe(false);
      expect(status.failedUploads).toBe(0);

      const stored = await photoRepository.getPhoto(saved.id);
      expect(stored?.syncStatus).toBe('LOCAL');
    });
  });

  describe('End-to-End Authenticated Sync Workflows', () => {
    it('captures photo offline, saves locally, then syncs via sharedApiClient when authenticated', async () => {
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

      const queued = await syncQueueRepository.getAllItems();
      expect(queued).toHaveLength(1);
      expect(queued[0].localId).toBe(saved.id);
      expect(queued[0].operation).toBe('upload');

      const uploadSpy = vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValue({
        ok: true,
        status: 201,
        data: {
          id: 'server-photo-uuid-12345',
          uploadId: saved.uploadId,
        } as any,
      });

      await syncEngine.processQueue();

      expect(uploadSpy).toHaveBeenCalledWith(expect.any(FormData), saved.uploadId);

      const updated = await photoRepository.getPhoto(saved.id);
      expect(updated?.syncStatus).toBe('SYNCED');
      expect(updated?.serverId).toBe('server-photo-uuid-12345');
      expect(updated?.retryCount).toBe(0);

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

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: 'SERVER_UNAVAILABLE', message: 'Backend is restarting' },
      });

      await syncEngine.processQueue();

      const photoAfterFail = await photoRepository.getPhoto(saved.id);
      expect(photoAfterFail?.syncStatus).toBe('LOCAL');
      expect(photoAfterFail?.retryCount).toBe(1);

      const queueAfterFail = await syncQueueRepository.getAllItems();
      expect(queueAfterFail).toHaveLength(1);
      expect(queueAfterFail[0].retryCount).toBe(1);
      expect(queueAfterFail[0].nextRetryAt).toBeGreaterThan(Date.now());

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { id: 'server-photo-recovered' } as any,
      });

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

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: false,
        status: 413,
        error: { code: 'PHOTO_TOO_LARGE', message: 'Image exceeds maximum 15MB limit' },
      });

      await syncEngine.processQueue();

      const photo = await photoRepository.getPhoto(saved.id);
      expect(photo?.syncStatus).toBe('FAILED');
      expect(photo?.syncError).toContain('15MB limit');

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

      await photoRepository.updatePhotoSyncStatus(saved.id, {
        syncStatus: 'SYNCED',
        serverId: 'remote-server-id-999',
      });
      await syncQueueRepository.clearQueue();

      await photoRepository.deletePhoto(saved.id);

      const activePhotos = await photoRepository.getAllPhotos();
      expect(activePhotos.find((p) => p.id === saved.id)).toBeUndefined();

      const rawRecord = await photoRepository.getPhoto(saved.id);
      expect(rawRecord?.syncStatus).toBe('DELETING');

      const queue = await syncQueueRepository.getAllItems();
      expect(queue).toHaveLength(1);
      expect(queue[0].operation).toBe('delete');
      expect(queue[0].serverId).toBe('remote-server-id-999');

      const deleteSpy = vi.spyOn(sharedApiClient, 'deletePhoto').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { deleted: true },
      });

      await syncEngine.processQueue();

      expect(deleteSpy).toHaveBeenCalledWith('remote-server-id-999');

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

      await syncQueueRepository.enqueue({
        localId: saved.id,
        operation: 'upload',
        retryCount: 2,
        nextRetryAt: Date.now() + 600_000,
      });

      vi.spyOn(sharedApiClient, 'uploadPhoto').mockResolvedValueOnce({
        ok: true,
        status: 201,
        data: { id: 'synced-via-manual-now' } as any,
      });
      vi.spyOn(sharedApiClient, 'syncDelta').mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          nextCursor: 1,
          photos: [],
          deletedPhotoIds: [],
          albums: [],
          deletedAlbumIds: [],
          appliedMutations: [],
          conflicts: [],
        },
      });

      const status = await syncEngine.syncNow();

      expect(status.pendingUploads).toBe(0);
      const photo = await photoRepository.getPhoto(saved.id);
      expect(photo?.syncStatus).toBe('SYNCED');
      expect(photo?.serverId).toBe('synced-via-manual-now');
    });
  });
});
