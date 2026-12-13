import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from './app.js';
import { initDatabase, closeDatabase } from './repositories/db.js';
import { randomUUID } from 'node:crypto';

describe('Awwcam Backend API - End to End Integration Tests', () => {
  const app = createApp();

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
  });

  afterAll(() => {
    closeDatabase();
  });

  describe('Health System (GET /api/health)', () => {
    it('returns status ok with 200 code', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'ok');
      expect(res.body).toHaveProperty('service', 'awwcam-backend');
    });
  });

  describe('Security & Ownership Model', () => {
    it('rejects photo operations without X-Client-ID header with 401 UNAUTHORIZED', async () => {
      const res = await request(app).get('/api/photos');
      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'UNAUTHORIZED',
        message: expect.stringContaining('X-Client-ID header is required'),
      });
    });

    it('rejects invalid UUID formats in X-Client-ID header with 401 UNAUTHORIZED', async () => {
      const res = await request(app).get('/api/photos').set('X-Client-ID', 'not-a-valid-uuid');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('strictly isolates photos between two different client identities and enforces correct responses', async () => {
      const clientA = randomUUID();
      const clientB = randomUUID();

      const validJpeg = await sharp({
        create: { width: 1280, height: 720, channels: 3, background: { r: 10, g: 150, b: 250 } },
      })
        .jpeg()
        .toBuffer();

      // 1. Client A uploads a photo via multipart/form-data 'file' field
      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientA)
        .attach('file', validJpeg, 'photo.jpg')
        .field('look', 'classic')
        .field('palette', 'teal')
        .field('mirrorSelfie', 'true');

      expect(uploadRes.status).toBe(201);
      const photoA = uploadRes.body.data;
      expect(photoA.id).toBeDefined();
      expect(photoA.clientId).toBe(clientA);
      expect(photoA.width).toBe(1280);
      expect(photoA.height).toBe(720);
      expect(photoA.aspectRatio).toBe('16:9');
      expect(photoA.mirrorSelfie).toBe(true);

      // 2. Client A can retrieve their photo metadata
      const getA = await request(app)
        .get(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientA);
      expect(getA.status).toBe(200);
      expect(getA.body.data.id).toBe(photoA.id);

      // 3. Client A streams their full resolution image file via /file and /image
      const fileRes = await request(app)
        .get(`/api/photos/${photoA.id}/file`)
        .set('X-Client-ID', clientA);
      expect(fileRes.status).toBe(200);
      expect(fileRes.header['content-type']).toBe('image/jpeg');
      expect(fileRes.header['cache-control']).toContain('private');
      expect(fileRes.body.length).toBe(validJpeg.length);

      // 4. Client A streams their generated thumbnail
      const thumbRes = await request(app)
        .get(`/api/photos/${photoA.id}/thumbnail`)
        .set('X-Client-ID', clientA);
      expect(thumbRes.status).toBe(200);
      expect(thumbRes.header['content-type']).toBe('image/jpeg');

      // 5. Client B CANNOT retrieve Client A's photo (even though ID is known)
      const getB = await request(app)
        .get(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(getB.status).toBe(404);
      expect(getB.body.error.code).toBe('PHOTO_NOT_FOUND');

      // 6. Client B CANNOT download Client A's binary image
      const getImageB = await request(app)
        .get(`/api/photos/${photoA.id}/file`)
        .set('X-Client-ID', clientB);
      expect(getImageB.status).toBe(404);

      // 7. Client B CANNOT delete Client A's photo
      const deleteB = await request(app)
        .delete(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(deleteB.status).toBe(404);

      // 8. Client A lists photos -> shows pagination structure
      const listA = await request(app).get('/api/photos?page=1&limit=20').set('X-Client-ID', clientA);
      expect(listA.status).toBe(200);
      expect(listA.body.items.length).toBe(1);
      expect(listA.body.total).toBe(1);
      expect(listA.body.page).toBe(1);
      expect(listA.body.limit).toBe(20);

      // 9. Client B lists photos -> 0 items
      const listB = await request(app).get('/api/photos').set('X-Client-ID', clientB);
      expect(listB.status).toBe(200);
      expect(listB.body.items.length).toBe(0);
      expect(listB.body.total).toBe(0);

      // 10. Client A deletes photo
      const deleteA = await request(app)
        .delete(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientA);
      expect(deleteA.status).toBe(200);
      expect(deleteA.body.data.success).toBe(true);
    });

    it('rejects uploads with invalid magic bytes / non-image formats', async () => {
      const client = randomUUID();
      const fakeText = Buffer.from('this is plain text pretending to be a photo');

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', fakeText, 'fake.jpg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
    });
  });

  describe('Sync Manifest Reconciliation', () => {
    it('returns missing diffs between client and server photos', async () => {
      const client = randomUUID();

      const validWebp = await sharp({
        create: { width: 500, height: 500, channels: 3, background: { r: 50, g: 50, b: 50 } },
      })
        .webp()
        .toBuffer();

      // Upload one photo to server
      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('image', validWebp, 'sync.webp');

      const serverPhoto = uploadRes.body.data;

      // Client sends sync manifest with local IDs: [serverPhoto.id, 'local-only-photo-123']
      const syncRes = await request(app)
        .post('/api/photos/sync')
        .set('X-Client-ID', client)
        .send({
          clientPhotoIds: [serverPhoto.id, 'local-only-photo-123'],
        });

      expect(syncRes.status).toBe(200);
      expect(syncRes.body.data.serverPhotoIds).toContain(serverPhoto.id);
      expect(syncRes.body.data.missingOnServer).toEqual(['local-only-photo-123']);
    });
  });
});
