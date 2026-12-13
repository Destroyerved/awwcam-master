import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { storageService } from './services/storage.service.js';
import { randomUUID } from 'node:crypto';

describe('Awwcam Server - Comprehensive Production Architecture Audit', () => {
  const app = createApp();

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
  });

  afterAll(() => {
    closeDatabase();
  });

  describe('1. Duplicate Upload & Idempotency Audit', () => {
    it('returns exact same photo without creating duplicates when retrying upload with same uploadId', async () => {
      const clientId = randomUUID();
      const uploadId = `up_${randomUUID()}`;

      const validJpeg = await sharp({
        create: { width: 800, height: 600, channels: 3, background: { r: 50, g: 100, b: 200 } },
      })
        .jpeg()
        .toBuffer();

      // First upload attempt
      const res1 = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientId)
        .set('Idempotency-Key', uploadId)
        .attach('file', validJpeg, 'photo.jpg')
        .field('uploadId', uploadId)
        .field('look', 'vibrant');

      expect(res1.status).toBe(201);
      expect(res1.body.data.id).toBeDefined();
      const photoId = res1.body.data.id;

      // Second retry attempt with identical uploadId
      const res2 = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientId)
        .set('Idempotency-Key', uploadId)
        .attach('file', validJpeg, 'photo.jpg')
        .field('uploadId', uploadId)
        .field('look', 'vibrant');

      expect([200, 201]).toContain(res2.status);
      expect(res2.body.data.id).toBe(photoId);

      // Verify database contains EXACTLY 1 photo for this client
      const db = getDatabase();
      const countRow = db.prepare('SELECT COUNT(*) as count FROM photos WHERE client_id = ?').get(clientId) as { count: number };
      expect(Number(countRow.count)).toBe(1);
    });
  });

  describe('2. Data Consistency & Missing File Fallback Audit', () => {
    it('returns graceful 404 PHOTO_NOT_FOUND when database record exists but storage file is missing', async () => {
      const clientId = randomUUID();
      const validJpeg = await sharp({
        create: { width: 400, height: 400, channels: 3, background: { r: 120, g: 20, b: 80 } },
      })
        .jpeg()
        .toBuffer();

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientId)
        .attach('file', validJpeg, 'photo.jpg');

      expect(uploadRes.status).toBe(201);
      const photoId = uploadRes.body.data.id;

      // Manually delete original file from storage provider to simulate missing file
      const photoKey = storageService.generatePhotoKey(clientId, photoId, 'jpg');
      await storageService.deleteObject(photoKey);

      // Requesting the missing file should yield 404 without crashing the server
      const fileRes = await request(app)
        .get(`/api/photos/${photoId}/file`)
        .set('X-Client-ID', clientId);

      expect(fileRes.status).toBe(404);
      expect(fileRes.body.error.code).toBe('PHOTO_NOT_FOUND');
    });

    it('falls back to full-resolution image when thumbnail file is missing', async () => {
      const clientId = randomUUID();
      const validJpeg = await sharp({
        create: { width: 640, height: 480, channels: 3, background: { r: 200, g: 120, b: 30 } },
      })
        .jpeg()
        .toBuffer();

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientId)
        .attach('file', validJpeg, 'photo.jpg');

      expect(uploadRes.status).toBe(201);
      const photoId = uploadRes.body.data.id;

      // Delete thumbnail file from storage
      const thumbKey = storageService.generateThumbnailKey(clientId, photoId, 'jpg');
      await storageService.deleteObject(thumbKey);

      // Requesting thumbnail should gracefully stream original image
      const thumbRes = await request(app)
        .get(`/api/photos/${photoId}/thumbnail`)
        .set('X-Client-ID', clientId);

      expect(thumbRes.status).toBe(200);
      expect(thumbRes.headers['content-type']).toContain('image/jpeg');
      expect(thumbRes.body.length).toBeGreaterThan(0);
    });
  });

  describe('3. Multi-Tenant Cross-Client Isolation Audit', () => {
    it('strictly isolates photo access, image streaming, and deletion between clients', async () => {
      const clientOwner = randomUUID();
      const clientAttacker = randomUUID();

      const validJpeg = await sharp({
        create: { width: 500, height: 500, channels: 3, background: { r: 80, g: 180, b: 80 } },
      })
        .jpeg()
        .toBuffer();

      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientOwner)
        .attach('file', validJpeg, 'photo.jpg');

      expect(uploadRes.status).toBe(201);
      const photoId = uploadRes.body.data.id;

      // Attacker attempts to fetch metadata
      const metaRes = await request(app)
        .get(`/api/photos/${photoId}`)
        .set('X-Client-ID', clientAttacker);
      expect(metaRes.status).toBe(404);

      // Attacker attempts to fetch file
      const fileRes = await request(app)
        .get(`/api/photos/${photoId}/file`)
        .set('X-Client-ID', clientAttacker);
      expect(fileRes.status).toBe(404);

      // Attacker attempts to delete
      const delRes = await request(app)
        .delete(`/api/photos/${photoId}`)
        .set('X-Client-ID', clientAttacker);
      expect(delRes.status).toBe(404);

      // Verify owner can still fetch photo
      const ownerRes = await request(app)
        .get(`/api/photos/${photoId}`)
        .set('X-Client-ID', clientOwner);
      expect(ownerRes.status).toBe(200);
      expect(ownerRes.body.data.id).toBe(photoId);
    });
  });

  describe('4. Decompression Bomb & Size Bounds Defense', () => {
    it('rejects image with dimensions exceeding MAX_IMAGE_DIMENSION (12000px)', async () => {
      const clientId = randomUUID();

      const hugeDimensionJpeg = await sharp({
        create: { width: 12001, height: 10, channels: 3, background: { r: 0, g: 0, b: 0 } },
      })
        .jpeg()
        .toBuffer();

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientId)
        .attach('file', hugeDimensionJpeg, 'huge.jpg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
      expect(res.body.error.message).toContain('exceeds maximum allowed dimension');
    });
  });

  describe('5. Health Endpoint Verification', () => {
    it('responds with 200 OK and valid database & storage checks', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        service: 'awwcam-backend',
        checks: {
          database: 'ok',
          storage: 'ok',
        },
      });
      expect(typeof res.body.timestamp).toBe('number');
    });
  });

  describe('6. High-Stress Concurrency & Race-Condition Quota Audit', () => {
    it('handles multiple concurrent uploads from same client atomically without quota corruption', async () => {
      const clientId = randomUUID();
      const validJpeg = await sharp({
        create: { width: 320, height: 240, channels: 3, background: { r: 30, g: 60, b: 90 } },
      })
        .jpeg()
        .toBuffer();

      // Launch 5 simultaneous uploads
      const uploads = Array.from({ length: 5 }).map((_, i) =>
        request(app)
          .post('/api/photos')
          .set('X-Client-ID', clientId)
          .attach('file', validJpeg, `photo_${i}.jpg`)
          .field('look', 'classic')
      );

      const results = await Promise.all(uploads);
      results.forEach((res) => {
        expect(res.status).toBe(201);
        expect(res.body.data.id).toBeDefined();
      });

      // Verify client gallery lists all 5 items
      const listRes = await request(app)
        .get('/api/photos')
        .set('X-Client-ID', clientId);

      expect(listRes.status).toBe(200);
      expect(listRes.body.total).toBe(5);
      expect(listRes.body.items).toHaveLength(5);
    });
  });
});
