import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { LocalStorageProvider } from './storage/LocalStorageProvider.js';
import { storageService } from './services/storage.service.js';
import { registerTestUser, createJpegBuffer, createWebpBuffer } from './testHelpers.js';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Awwcam Backend API - End to End Photo & Health Integration Tests', () => {
  const app = createApp();
  const testStorageDir = './data/test_app_uploads';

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
    db.exec('DELETE FROM album_photos;');
    db.exec('DELETE FROM albums;');
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM refresh_tokens;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  describe('Health System (GET /api/health)', () => {
    it('returns status ok with 200 code publicly without auth', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        service: 'awwcam-backend',
        checks: { database: 'ok', storage: 'ok' },
      });
    });
  });

  describe('Photos Multipart Upload, Streaming, Filtering & Optimistic Concurrency', () => {
    it('supports original + processed + thumbnail + editRecipe + exif + stripGps and isolates users', async () => {
      const userA = await registerTestUser(app);
      const userB = await registerTestUser(app);

      const processedJpeg = await createJpegBuffer(1280, 720, { r: 10, g: 150, b: 250 });
      const originalJpeg = await sharp({
        create: { width: 1280, height: 720, channels: 3, background: { r: 100, g: 100, b: 100 } },
      })
        .jpeg()
        .withMetadata({ exif: { IFD0: { Make: 'TestCam' } } })
        .toBuffer();

      const recipe = {
        schemaVersion: 1,
        filmProfileId: 'film-07',
        filmStrength: 0.85,
        filterId: 'none',
        photoMode: 'none',
        paletteId: 'none',
        aspectRatio: '16:9',
        frameStyle: 'none',
        mirrorSelfie: true,
        adjustments: { exposure: 0.5 },
      };

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`)
        .attach('processed', processedJpeg, 'processed.jpg')
        .attach('original', originalJpeg, 'original.jpg')
        .field('filmProfileId', 'film-07')
        .field('isFavorite', 'true')
        .field('stripGps', 'true')
        .field('editRecipe', JSON.stringify(recipe))
        .field('exif', JSON.stringify({ make: 'TestCam', title: 'Golden Hour', hasGpsData: true }));

      expect(uploadRes.status).toBe(201);
      const photoA = uploadRes.body.data;
      expect(photoA.userId).toBe(userA.user.id);
      expect(photoA.width).toBe(1280);
      expect(photoA.height).toBe(720);
      expect(photoA.aspectRatio).toBe('16:9');
      expect(photoA.filmProfileId).toBe('film-07');
      expect(photoA.isFavorite).toBe(true);
      expect(photoA.version).toBe(1);
      expect(photoA.exif?.gpsStripped).toBe(true);
      expect(photoA.exif?.hasGpsData).toBe(false);
      expect(photoA.originalUrl).toBe(`/api/photos/${photoA.id}/original`);

      // User A streams /file, /original, /thumbnail
      const fileRes = await request(app)
        .get(`/api/photos/${photoA.id}/file`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
      expect(fileRes.status).toBe(200);
      expect(fileRes.header['content-type']).toBe('image/jpeg');
      expect(fileRes.header['cache-control']).toContain('private');

      const origRes = await request(app)
        .get(`/api/photos/${photoA.id}/original`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
      expect(origRes.status).toBe(200);
      const origMeta = await sharp(origRes.body).metadata();
      expect(origMeta.exif).toBeUndefined(); // Sanitized by stripGps=true!

      const thumbRes = await request(app)
        .get(`/api/photos/${photoA.id}/thumbnail`)
        .set('Authorization', `Bearer ${userA.tokens.accessToken}`);
      expect(thumbRes.status).toBe(200);

      // User B cannot access User A's photo, original, file, or delete
      expect(
        (await request(app).get(`/api/photos/${photoA.id}`).set('Authorization', `Bearer ${userB.tokens.accessToken}`))
          .status
      ).toBe(404);
      expect(
        (await request(app).get(`/api/photos/${photoA.id}/original`).set('Authorization', `Bearer ${userB.tokens.accessToken}`))
          .status
      ).toBe(404);
      expect(
        (await request(app).delete(`/api/photos/${photoA.id}`).set('Authorization', `Bearer ${userB.tokens.accessToken}`))
          .status
      ).toBe(404);
    });

    it('enforces optimistic concurrency on PATCH /api/photos/:id returning 409 CONFLICT with serverRecord', async () => {
      const user = await registerTestUser(app);
      const img = await createJpegBuffer(400, 300);

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('Authorization', `Bearer ${user.tokens.accessToken}`)
        .attach('file', img, 'patch.jpg')
        .field('filmProfileId', 'ccd-03');
      expect(uploadRes.status).toBe(201);
      const photo = uploadRes.body.data;

      // Update with valid baseVersion: 1 -> succeeds and increments to version 2
      const patch1 = await request(app)
        .patch(`/api/photos/${photo.id}`)
        .set('Authorization', `Bearer ${user.tokens.accessToken}`)
        .send({
          baseVersion: 1,
          isFavorite: true,
          filmProfileId: 'film-10',
        });
      expect(patch1.status).toBe(200);
      expect(patch1.body.data.version).toBe(2);
      expect(patch1.body.data.isFavorite).toBe(true);
      expect(patch1.body.data.filmProfileId).toBe('film-10');

      // Stale update with baseVersion: 1 -> returns 409 CONFLICT with serverRecord
      const conflictRes = await request(app)
        .patch(`/api/photos/${photo.id}`)
        .set('Authorization', `Bearer ${user.tokens.accessToken}`)
        .send({
          baseVersion: 1,
          isFavorite: false,
        });
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.error.code).toBe('CONFLICT');
      expect(conflictRes.body.error.details.serverRecord.version).toBe(2);
      expect(conflictRes.body.serverRecord.version).toBe(2);
      expect(conflictRes.body.serverRecord.filmProfileId).toBe('film-10');
    });

    it('supports pagination, albumId, filmProfileId, favorite, search q, and sort filters', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      const webp = await createWebpBuffer(300, 300);

      const p1 = (
        await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${token}`)
          .attach('file', webp, 'p1.webp')
          .field('filmProfileId', 'ccd-03')
          .field('createdAt', '1000')
          .field('exif', JSON.stringify({ title: 'Neon Street' }))
      ).body.data;

      const p2 = (
        await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${token}`)
          .attach('file', webp, 'p2.webp')
          .field('filmProfileId', 'film-07')
          .field('isFavorite', 'true')
          .field('createdAt', '2000')
          .field('exif', JSON.stringify({ title: 'Sunset Beach' }))
      ).body.data;

      const album = (
        await request(app)
          .post('/api/albums')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'Summer Roll' })
      ).body.data;

      await request(app)
        .post(`/api/albums/${album.id}/photos`)
        .set('Authorization', `Bearer ${token}`)
        .send({ photoId: p1.id });

      // Sort oldest
      const oldestRes = await request(app)
        .get('/api/photos?sort=oldest')
        .set('Authorization', `Bearer ${token}`);
      expect(oldestRes.status).toBe(200);
      expect(oldestRes.body.items.map((x: any) => x.id)).toEqual([p1.id, p2.id]);
      expect(oldestRes.body.hasMore).toBe(false);

      // Filter by albumId
      const albumFilter = await request(app)
        .get(`/api/photos?albumId=${album.id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(albumFilter.body.total).toBe(1);
      expect(albumFilter.body.items[0].id).toBe(p1.id);

      // Filter by favorite
      const favFilter = await request(app)
        .get('/api/photos?favorite=true')
        .set('Authorization', `Bearer ${token}`);
      expect(favFilter.body.total).toBe(1);
      expect(favFilter.body.items[0].id).toBe(p2.id);

      // Filter by q search
      const searchFilter = await request(app)
        .get('/api/photos?q=sunset')
        .set('Authorization', `Bearer ${token}`);
      expect(searchFilter.body.total).toBe(1);
      expect(searchFilter.body.items[0].id).toBe(p2.id);

      // Delete photo p1 -> removed from listing and album count updates
      const delRes = await request(app)
        .delete(`/api/photos/${p1.id}`)
        .set('Authorization', `Bearer ${token}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.deleted).toBe(true);

      const albumsAfter = await request(app)
        .get('/api/albums')
        .set('Authorization', `Bearer ${token}`);
      expect(albumsAfter.body.data[0].photoCount).toBe(0);
    });

    it('preserves exact bytes and EXIF when stripGps=false is specified', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      const withExif = await sharp({
        create: { width: 240, height: 180, channels: 3, background: { r: 90, g: 50, b: 140 } },
      })
        .jpeg()
        .withExif({ IFD0: { Make: 'AwwcamPreserve' } })
        .toBuffer();

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', withExif, 'raw_preserved.jpg')
        .field('stripGps', 'false');

      expect(uploadRes.status).toBe(201);
      const photo = uploadRes.body.data;
      expect(photo.fileSize).toBe(withExif.length);

      const fileRes = await request(app)
        .get(`/api/photos/${photo.id}/file`)
        .set('Authorization', `Bearer ${token}`);
      expect(fileRes.status).toBe(200);
      expect(Buffer.compare(fileRes.body, withExif)).toBe(0);
    });
  });
});
