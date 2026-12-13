import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { LocalStorageProvider } from './storage/LocalStorageProvider.js';
import { storageService } from './services/storage.service.js';
import { sha256Hex } from './utils/crypto.js';
import { registerTestUser, createJpegBuffer } from './testHelpers.js';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Resumable Uploads, Albums, Film Profiles, Settings, Delta Sync & Quotas', () => {
  const app = createApp();
  const testStorageDir = './data/test_sync_uploads';

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
    storageService.setProvider(new LocalStorageProvider(testStorageDir));
  });

  afterAll(async () => {
    closeDatabase();
    await fs.rm(path.resolve(process.cwd(), testStorageDir), { recursive: true, force: true }).catch(() => {});
  });

  beforeEach(() => {
    const db = getDatabase();
    db.exec('DELETE FROM audit_logs;');
    db.exec('DELETE FROM resumable_uploads;');
    db.exec('DELETE FROM user_settings;');
    db.exec('DELETE FROM custom_film_profiles;');
    db.exec('DELETE FROM album_photos;');
    db.exec('DELETE FROM albums;');
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM refresh_tokens;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  describe('Resumable Chunked Uploads (/api/uploads)', () => {
    it('completes a multi-chunk resumable upload with SHA-256 verification and cleans up chunks', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      const imgBuffer = await createJpegBuffer(800, 600);
      const chunkSize = Math.ceil(imgBuffer.length / 2);
      const chunk0 = imgBuffer.subarray(0, chunkSize);
      const chunk1 = imgBuffer.subarray(chunkSize);
      const expectedSha = sha256Hex(imgBuffer);
      const uploadId = `resumable-${randomUUID()}`;

      // 1. Init
      const initRes = await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId,
          filename: 'capture.jpg',
          mimeType: 'image/jpeg',
          totalBytes: imgBuffer.length,
          chunkSizeBytes: chunkSize,
          totalChunks: 2,
          sha256: expectedSha,
          filmProfileId: 'ccd-03',
        });
      expect(initRes.status).toBe(201);
      expect(initRes.body.data.receivedChunks).toEqual([]);

      // 2. Upload chunk 1 out-of-order, then chunk 0
      const put1 = await request(app)
        .put(`/api/uploads/${uploadId}/chunks/1`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(chunk1);
      expect(put1.status).toBe(200);
      expect(put1.body.data.received).toBe(true);

      // Re-init returns resume progress
      const resumeCheck = await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId,
          filename: 'capture.jpg',
          mimeType: 'image/jpeg',
          totalBytes: imgBuffer.length,
          chunkSizeBytes: chunkSize,
          totalChunks: 2,
        });
      expect(resumeCheck.body.data.receivedChunks).toEqual([1]);

      const put0 = await request(app)
        .put(`/api/uploads/${uploadId}/chunks/0`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(chunk0);
      expect(put0.status).toBe(200);

      // 3. Complete
      const completeRes = await request(app)
        .post(`/api/uploads/${uploadId}/complete`)
        .set('Authorization', `Bearer ${token}`)
        .send({ sha256: expectedSha, stripGps: true });
      expect(completeRes.status).toBe(201);
      expect(completeRes.body.data.uploadId).toBe(uploadId);
      expect(completeRes.body.data.width).toBe(800);
      expect(completeRes.body.data.height).toBe(600);

      // Chunks were cleaned up
      expect(await storageService.exists(storageService.generateChunkKey(user.user.id, uploadId, 0))).toBe(false);
      expect(await storageService.exists(storageService.generateChunkKey(user.user.id, uploadId, 1))).toBe(false);
    });

    it('rejects resumable upload completion on SHA-256 mismatch or SVG disguise', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      const imgBuffer = await createJpegBuffer(200, 200);
      const uploadIdBadSha = `badsha-${randomUUID()}`;

      await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId: uploadIdBadSha,
          filename: 'photo.jpg',
          mimeType: 'image/jpeg',
          totalBytes: imgBuffer.length,
          chunkSizeBytes: imgBuffer.length,
          totalChunks: 1,
          sha256: '0'.repeat(64),
        });

      await request(app)
        .put(`/api/uploads/${uploadIdBadSha}/chunks/0`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(imgBuffer);

      const badComplete = await request(app)
        .post(`/api/uploads/${uploadIdBadSha}/complete`)
        .set('Authorization', `Bearer ${token}`)
        .send({ stripGps: true });
      expect(badComplete.status).toBe(400);
      expect(badComplete.body.error.message).toMatch(/SHA-256/i);

      // Malicious SVG disguised in resumable upload
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const uploadIdSvg = `svg-${randomUUID()}`;
      await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId: uploadIdSvg,
          filename: 'fake.jpg',
          mimeType: 'image/jpeg',
          totalBytes: svg.length,
          chunkSizeBytes: svg.length,
          totalChunks: 1,
        });
      await request(app)
        .put(`/api/uploads/${uploadIdSvg}/chunks/0`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(svg);
      const svgComplete = await request(app)
        .post(`/api/uploads/${uploadIdSvg}/complete`)
        .set('Authorization', `Bearer ${token}`)
        .send({});
      expect(svgComplete.status).toBe(400);
      expect(svgComplete.body.error.code).toBe('INVALID_IMAGE');
    });

    it('enforces quota, decompression bomb protection, and expiration on resumable uploads', async () => {
      const sharp = (await import('sharp')).default;
      const { quotaService } = await import('./services/quota.service.js');

      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      // 1. Decompression bomb (9000x9000 = 81MP > 50MP) via resumable upload
      const bombJpeg = await sharp({
        create: { width: 9000, height: 9000, channels: 3, background: { r: 0, g: 0, b: 0 } },
      })
        .jpeg()
        .toBuffer();

      const bombUploadId = `bomb-${randomUUID()}`;
      await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId: bombUploadId,
          filename: 'bomb.jpg',
          mimeType: 'image/jpeg',
          totalBytes: bombJpeg.length,
          chunkSizeBytes: bombJpeg.length,
          totalChunks: 1,
        });
      await request(app)
        .put(`/api/uploads/${bombUploadId}/chunks/0`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(bombJpeg);
      const bombRes = await request(app)
        .post(`/api/uploads/${bombUploadId}/complete`)
        .set('Authorization', `Bearer ${token}`)
        .send({});
      expect(bombRes.status).toBe(400);
      expect(bombRes.body.error.code).toBe('INVALID_IMAGE');

      // 2. Quota enforcement at init
      const small = await createJpegBuffer(100, 100);
      quotaService.setLimits(0, 50);
      try {
        const quotaInit = await request(app)
          .post('/api/uploads/init')
          .set('Authorization', `Bearer ${token}`)
          .send({
            uploadId: `quota-${randomUUID()}`,
            filename: 'q.jpg',
            mimeType: 'image/jpeg',
            totalBytes: small.length,
            chunkSizeBytes: small.length,
            totalChunks: 1,
          });
        expect(quotaInit.status).toBe(429);
        expect(quotaInit.body.error.code).toBe('QUOTA_EXCEEDED');
      } finally {
        quotaService.resetLimits();
      }

      // 3. Expired upload session returns 410 UPLOAD_EXPIRED
      const expUploadId = `exp-${randomUUID()}`;
      await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${token}`)
        .send({
          uploadId: expUploadId,
          filename: 'exp.jpg',
          mimeType: 'image/jpeg',
          totalBytes: small.length,
          chunkSizeBytes: small.length,
          totalChunks: 1,
        });
      const db = getDatabase();
      db.prepare('UPDATE resumable_uploads SET expires_at = ? WHERE upload_id = ?').run(
        Date.now() - 1000,
        expUploadId
      );
      const expChunkRes = await request(app)
        .put(`/api/uploads/${expUploadId}/chunks/0`)
        .set('Authorization', `Bearer ${token}`)
        .set('Content-Type', 'application/octet-stream')
        .send(small);
      expect(expChunkRes.status).toBe(410);
      expect(expChunkRes.body.error.code).toBe('UPLOAD_EXPIRED');
    });
  });

  describe('Albums, Film Profiles & Settings Merge', () => {
    it('manages albums with ownership isolation and optimistic conflicts', async () => {
      const userA = await registerTestUser(app);
      const userB = await registerTestUser(app);
      const img = await createJpegBuffer(200, 200);

      const photoA = (
        await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
          .attach('file', img, 'a.jpg')
      ).body.data;

      const photoB = (
        await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${userB.tokens.accessToken}`)
          .attach('file', img, 'b.jpg')
      ).body.data;

      const createAlbum = await request(app)
        .post('/api/albums')
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .send({ name: 'Tokyo Night', description: 'CineStill shots' });
      expect(createAlbum.status).toBe(201);
      const album = createAlbum.body.data;

      // Cross-user photo linking blocked
      const crossAdd = await request(app)
        .post(`/api/albums/${album.id}/photos`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .send({ photoId: photoB.id });
      expect(crossAdd.status).toBe(404);

      // Valid photo linking
      const addRes = await request(app)
        .post(`/api/albums/${album.id}/photos`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .send({ photoId: photoA.id });
      expect(addRes.status).toBe(200);
      expect(addRes.body.data.added).toBe(true);

      // Update album with optimistic conflict check
      const patchOk = await request(app)
        .patch(`/api/albums/${album.id}`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .send({ name: 'Tokyo Updated', coverPhotoId: photoA.id, baseVersion: 2 });
      expect(patchOk.status).toBe(200);
      expect(patchOk.body.data.version).toBe(3);

      const patchConflict = await request(app)
        .patch(`/api/albums/${album.id}`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .send({ name: 'Stale Name', baseVersion: 2 });
      expect(patchConflict.status).toBe(409);
      expect(patchConflict.body.error.code).toBe('CONFLICT');

      // Remove photo & delete album
      const remRes = await request(app)
        .delete(`/api/albums/${album.id}/photos/${photoA.id}`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
      expect(remRes.status).toBe(200);

      const delRes = await request(app)
        .delete(`/api/albums/${album.id}`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.deleted).toBe(true);
    });

    it('serves system film profiles from @awwcam/film-profiles and manages user custom profiles', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const list1 = await request(app)
        .get('/api/film-profiles')
        .set('Authorization', `Bearer ${token}`);
      expect(list1.status).toBe(200);
      expect(list1.body.data.systemProfiles).toHaveLength(18);
      expect(list1.body.data.customProfiles).toEqual([]);

      const createCustom = await request(app)
        .post('/api/film-profiles')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'My Warm Portra',
          category: 'analog',
          definition: { contrast: 1.08, saturation: 1.15 },
        });
      expect(createCustom.status).toBe(201);
      const customId = createCustom.body.data.id;

      const updateCustom = await request(app)
        .patch(`/api/film-profiles/${customId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'My Warm Portra v2', baseVersion: 1 });
      expect(updateCustom.status).toBe(200);
      expect(updateCustom.body.data.version).toBe(2);

      // Cannot modify system profile
      const sysModify = await request(app)
        .patch('/api/film-profiles/ccd-03')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Hacked' });
      expect(sysModify.status).toBe(403);

      const delCustom = await request(app)
        .delete(`/api/film-profiles/${customId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delCustom.status).toBe(200);
      expect(delCustom.body.data.deleted).toBe(true);
    });

    it('merges per-device control layouts and custom presets with optimistic version checks on /api/settings', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const getInitial = await request(app)
        .get('/api/settings')
        .set('Authorization', `Bearer ${token}`);
      expect(getInitial.status).toBe(200);
      expect(getInitial.body.data.version).toBe(1);

      // Android device saves its layout
      const put1 = await request(app)
        .put('/api/settings')
        .set('Authorization', `Bearer ${token}`)
        .send({
          baseVersion: 1,
          defaultFilmProfileId: 'film-07',
          perDeviceControlLayouts: {
            'android-pixel': {
              presetId: 'street',
              presetName: 'Street',
              enabledControls: ['iso', 'ev'],
              orderedControls: ['ev', 'iso'],
              quickAccessControls: ['ev'],
              hideAdvancedControls: false,
            },
          },
          customControlPresets: {
            'night-preset': {
              presetId: 'custom',
              presetName: 'Astro Night',
              enabledControls: ['iso', 'shutter'],
              orderedControls: ['iso', 'shutter'],
              quickAccessControls: ['iso'],
              hideAdvancedControls: false,
            },
          },
        });
      expect(put1.status).toBe(200);
      expect(put1.body.data.version).toBe(2);

      // Desktop device saves its layout without wiping Android layout
      const put2 = await request(app)
        .put('/api/settings')
        .set('Authorization', `Bearer ${token}`)
        .send({
          baseVersion: 2,
          perDeviceControlLayouts: {
            'desktop-mac': {
              presetId: 'professional',
              presetName: 'Professional',
              enabledControls: ['histogram', 'zebras'],
              orderedControls: ['histogram', 'zebras'],
              quickAccessControls: ['histogram'],
              hideAdvancedControls: false,
            },
          },
        });
      expect(put2.status).toBe(200);
      expect(put2.body.data.version).toBe(3);
      expect(put2.body.data.perDeviceControlLayouts['android-pixel']).toBeDefined();
      expect(put2.body.data.perDeviceControlLayouts['desktop-mac']).toBeDefined();
      expect(put2.body.data.customControlPresets['night-preset']).toBeDefined();

      // Stale version returns 409 CONFLICT
      const conflictPut = await request(app)
        .put('/api/settings')
        .set('Authorization', `Bearer ${token}`)
        .send({ baseVersion: 1, stripGpsOnUpload: false });
      expect(conflictPut.status).toBe(409);
      expect(conflictPut.body.error.code).toBe('CONFLICT');
      expect(conflictPut.body.serverRecord.version).toBe(3);
    });
  });

  describe('Cursor-Based Delta Sync (/api/sync/delta) & Storage Quota (/api/storage/quota)', () => {
    it('performs incremental delta sync, applies valid mutations, surfaces conflicts, and reports quota', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      const img = await createJpegBuffer(300, 200);

      // Upload 1 photo
      const photoRes = await request(app)
        .post('/api/photos')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', img, 'delta.jpg');
      const photo = photoRes.body.data;

      // Initial delta sync from cursor 0
      const delta0 = await request(app)
        .post('/api/sync/delta')
        .set('Authorization', `Bearer ${token}`)
        .send({ sinceCursor: 0, mutations: [] });
      expect(delta0.status).toBe(200);
      expect(delta0.body.data.photos).toHaveLength(1);
      const cursor1 = delta0.body.data.nextCursor;
      expect(cursor1).toBeGreaterThan(0);

      // Subsequent delta sync with no changes returns empty deltas
      const deltaIdle = await request(app)
        .post('/api/sync/delta')
        .set('Authorization', `Bearer ${token}`)
        .send({ sinceCursor: cursor1, mutations: [] });
      expect(deltaIdle.status).toBe(200);
      expect(deltaIdle.body.data.photos).toHaveLength(0);

      // Batch mutations: update photo (v1 -> v2) + create album (baseVersion 0) + stale conflict (photo v1 again)
      const deltaMut = await request(app)
        .post('/api/sync/delta')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sinceCursor: cursor1,
          deviceId: user.device.id,
          mutations: [
            {
              entityType: 'photo',
              entityId: photo.id,
              operation: 'upsert',
              baseVersion: 1,
              payload: { isFavorite: true },
            },
            {
              entityType: 'album',
              entityId: 'album-sync-1',
              operation: 'upsert',
              baseVersion: 0,
              payload: { name: 'Synced Roll' },
            },
            {
              entityType: 'photo',
              entityId: photo.id,
              operation: 'upsert',
              baseVersion: 1, // Now stale because previous mutation bumped to v2!
              payload: { isFavorite: false },
            },
          ],
        });

      expect(deltaMut.status).toBe(200);
      expect(deltaMut.body.data.appliedMutations).toEqual([photo.id, 'album-sync-1']);
      expect(deltaMut.body.data.conflicts).toHaveLength(1);
      expect(deltaMut.body.data.conflicts[0]).toMatchObject({
        entityType: 'photo',
        entityId: photo.id,
        clientBaseVersion: 1,
        serverVersion: 2,
      });
      expect(deltaMut.body.data.conflicts[0].serverRecord.isFavorite).toBe(true);
      expect(deltaMut.body.data.albums).toHaveLength(1);
      const cursor2 = deltaMut.body.data.nextCursor;

      // Soft-delete photo via delta sync -> surfaces in deletedPhotoIds
      const deltaDel = await request(app)
        .post('/api/sync/delta')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sinceCursor: cursor2,
          mutations: [
            {
              entityType: 'photo',
              entityId: photo.id,
              operation: 'delete',
              baseVersion: 2,
            },
          ],
        });
      expect(deltaDel.status).toBe(200);
      expect(deltaDel.body.data.deletedPhotoIds).toContain(photo.id);

      // Quota reflects deletion
      const quotaRes = await request(app)
        .get('/api/storage/quota')
        .set('Authorization', `Bearer ${token}`);
      expect(quotaRes.status).toBe(200);
      expect(quotaRes.body.data.photoCount).toBe(0);
      expect(quotaRes.body.data.usedBytes).toBe(0);
      expect(quotaRes.body.data.remainingBytes).toBe(quotaRes.body.data.maxStorageBytes);
    });
  });
});
