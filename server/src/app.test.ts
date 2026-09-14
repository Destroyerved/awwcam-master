import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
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
      expect(res.body.error).toEqual({
        code: 'UNAUTHORIZED',
        message: expect.stringContaining('X-Client-ID header is required'),
      });
    });

    it('rejects invalid UUID formats in X-Client-ID header with 401 UNAUTHORIZED', async () => {
      const res = await request(app).get('/api/photos').set('X-Client-ID', 'not-a-valid-uuid');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('strictly isolates photos between two different client identities', async () => {
      const clientA = randomUUID();
      const clientB = randomUUID();

      // 1. Client A uploads a photo
      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientA)
        .attach('image', Buffer.from('fake-client-a-jpeg'), 'photo.jpg')
        .field('width', '1920')
        .field('height', '1080')
        .field('aspectRatio', '16:9')
        .field('look', 'classic');

      expect(uploadRes.status).toBe(201);
      const photoA = uploadRes.body.data;
      expect(photoA.id).toBeDefined();
      expect(photoA.clientId).toBe(clientA);

      // 2. Client A can retrieve their photo metadata
      const getA = await request(app)
        .get(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientA);
      expect(getA.status).toBe(200);
      expect(getA.body.data.id).toBe(photoA.id);

      // 3. Client B CANNOT retrieve Client A's photo (even though ID is known!)
      const getB = await request(app)
        .get(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(getB.status).toBe(404);
      expect(getB.body.error.code).toBe('PHOTO_NOT_FOUND');

      // 4. Client B CANNOT download Client A's photo binary image
      const getImageB = await request(app)
        .get(`/api/photos/${photoA.id}/image`)
        .set('X-Client-ID', clientB);
      expect(getImageB.status).toBe(404);

      // 5. Client B CANNOT delete Client A's photo
      const deleteB = await request(app)
        .delete(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(deleteB.status).toBe(404);

      // 6. Client A lists photos -> shows 1 photo
      const listA = await request(app).get('/api/photos').set('X-Client-ID', clientA);
      expect(listA.status).toBe(200);
      expect(listA.body.data.length).toBe(1);

      // 7. Client B lists photos -> shows 0 photos (complete isolation)
      const listB = await request(app).get('/api/photos').set('X-Client-ID', clientB);
      expect(listB.status).toBe(200);
      expect(listB.body.data.length).toBe(0);

      // 8. Client A deletes photo successfully
      const deleteA = await request(app)
        .delete(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientA);
      expect(deleteA.status).toBe(200);
      expect(deleteA.body.data.success).toBe(true);
    });
  });

  describe('Sync Manifest Reconciliation', () => {
    it('returns missing diffs between client and server photos', async () => {
      const client = randomUUID();

      // Upload one photo to server
      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('image', Buffer.from('photo-sync-data'), 'sync.jpg')
        .field('width', '1080')
        .field('height', '1080')
        .field('aspectRatio', '1:1');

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
