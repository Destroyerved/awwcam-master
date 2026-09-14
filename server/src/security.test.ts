import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { initDatabase, closeDatabase } from './repositories/db.js';
import { quotaService } from './services/quota.service.js';

describe('Awwcam Backend - Comprehensive Security, Quota & Production Hardening Test Suite', () => {
  const app = createApp();

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
  });

  afterAll(() => {
    closeDatabase();
  });

  describe('1. Request Identification & Tracking (X-Request-ID)', () => {
    it('generates an X-Request-ID when none is provided by the client', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.header['x-request-id']).toBeDefined();
      expect(typeof res.header['x-request-id']).toBe('string');
      expect(res.header['x-request-id'].length).toBeGreaterThanOrEqual(8);
    });

    it('propagates client-supplied X-Request-ID if valid format', async () => {
      const customRequestId = randomUUID();
      const res = await request(app)
        .get('/api/health')
        .set('X-Request-ID', customRequestId);
      expect(res.status).toBe(200);
      expect(res.header['x-request-id']).toBe(customRequestId);
    });

    it('includes requestId inside error responses', async () => {
      const res = await request(app).get('/api/photos');
      expect(res.status).toBe(401);
      expect(res.body.error).toHaveProperty('requestId');
      expect(res.body.error.requestId).toBeDefined();
    });
  });

  describe('2. HTTP Security Headers & Production CORS', () => {
    it('sets strict security headers on all responses', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.header['x-content-type-options']).toBe('nosniff');
      expect(res.header['x-frame-options']).toBe('DENY');
      expect(res.header['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(res.header['content-security-policy']).toBeDefined();
      expect(res.header['cross-origin-opener-policy']).toBe('same-origin');
      expect(res.header['cross-origin-resource-policy']).toBe('same-origin');
    });

    it('sets private no-cache headers on API metadata responses', async () => {
      const client = randomUUID();
      const res = await request(app)
        .get('/api/photos')
        .set('X-Client-ID', client);
      expect(res.header['cache-control']).toContain('no-store');
      expect(res.header['cache-control']).toContain('private');
    });
  });

  describe('3. Client ID & Multi-Tenant Isolation', () => {
    it('rejects requests with missing X-Client-ID header with 401 UNAUTHORIZED', async () => {
      const res = await request(app).get('/api/photos');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects malformed and injection strings in X-Client-ID header with 401 UNAUTHORIZED', async () => {
      const malformedIds = [
        'not-a-uuid',
        '12345',
        "' OR '1'='1",
        '../etc/passwd',
        '"><script>alert(1)</script>',
      ];

      for (const id of malformedIds) {
        const res = await request(app).get('/api/photos').set('X-Client-ID', id);
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
      }
    });

    it('enforces multi-tenant ownership: Client B cannot get, stream, or delete Client A photos', async () => {
      const clientA = randomUUID();
      const clientB = randomUUID();

      const validJpeg = await sharp({
        create: { width: 400, height: 400, channels: 3, background: { r: 100, g: 150, b: 200 } },
      })
        .jpeg()
        .toBuffer();

      // Upload as Client A
      const uploadRes = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', clientA)
        .attach('file', validJpeg, 'photo.jpg');

      expect(uploadRes.status).toBe(201);
      const photoA = uploadRes.body.data;

      // Client B cannot view metadata
      const getB = await request(app)
        .get(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(getB.status).toBe(404);
      expect(getB.body.error.code).toBe('PHOTO_NOT_FOUND');

      // Client B cannot stream image file
      const getImageB = await request(app)
        .get(`/api/photos/${photoA.id}/file`)
        .set('X-Client-ID', clientB);
      expect(getImageB.status).toBe(404);

      // Client B cannot delete photo
      const deleteB = await request(app)
        .delete(`/api/photos/${photoA.id}`)
        .set('X-Client-ID', clientB);
      expect(deleteB.status).toBe(404);

      // Client B cannot access storage path of Client A directly
      const storageB = await request(app)
        .get(`/api/storage/${photoA.storageKey}`)
        .set('X-Client-ID', clientB);
      expect(storageB.status).toBe(403);
      expect(storageB.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('4. Photo Upload Security, MIME & Decompression Bomb Protection', () => {
    it('rejects SVG files containing XML / script payload with 400 INVALID_IMAGE', async () => {
      const client = randomUUID();
      const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")</script></svg>');

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', svgPayload, 'malicious.svg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
    });

    it('rejects HTML files pretending to be images with 400 INVALID_IMAGE', async () => {
      const client = randomUUID();
      const htmlPayload = Buffer.from('<!DOCTYPE html><html><body><h1>Hello</h1></body></html>');

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', htmlPayload, 'fake.jpg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
    });

    it('rejects arbitrary binary and PDF files with 400 INVALID_IMAGE', async () => {
      const client = randomUUID();
      const pdfPayload = Buffer.from('%PDF-1.4 ... binary data ...');

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', pdfPayload, 'doc.pdf');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
    });

    it('rejects images exceeding pixel budget (decompression bomb protection)', async () => {
      const client = randomUUID();
      // An image with dimensions 9000x9000 = 81,000,000 pixels exceeds MAX_IMAGE_PIXELS (50,000,000)
      const oversizedJpeg = await sharp({
        create: { width: 9000, height: 9000, channels: 3, background: { r: 0, g: 0, b: 0 } },
      })
        .jpeg()
        .toBuffer();

      const res = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', oversizedJpeg, 'huge.jpg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
      expect(res.body.error.message).toMatch(/pixel limit|pixel budget/i);
    });
  });

  describe('5. Storage Path Traversal & Filename Security', () => {
    it('prohibits directory traversal in storage endpoints (../)', async () => {
      const client = randomUUID();
      const traversalKey = `clients/${client}/../../../etc/passwd`;

      const res = await request(app)
        .get(`/api/storage/${traversalKey}`)
        .set('X-Client-ID', client);

      // Traversal is blocked with either 400 INVALID_REQUEST, 403 FORBIDDEN, or 404
      expect([400, 403, 404]).toContain(res.status);
    });

    it('prohibits encoded directory traversal (%2e%2e%2f)', async () => {
      const client = randomUUID();
      const encodedTraversal = `clients/${client}/%2e%2e%2f%2e%2e%2fetc/passwd`;

      const res = await request(app)
        .get(`/api/storage/${encodedTraversal}`)
        .set('X-Client-ID', client);

      expect([400, 403, 404]).toContain(res.status);
    });
  });

  describe('6. Rate Limiting & Retry-After Header', () => {
    it('enforces rate limiting on rapid delete calls and returns 429 with Retry-After header', async () => {
      const client = randomUUID();

      // Trigger 35 rapid requests to photo delete endpoint (limit is 30/min)
      const responses = await Promise.all(
        Array.from({ length: 35 }).map(() =>
          request(app)
            .delete(`/api/photos/${randomUUID()}`)
            .set('X-Client-ID', client)
        )
      );

      const rateLimitedRes = responses.find((r) => r.status === 429);
      expect(rateLimitedRes).toBeDefined();
      expect(rateLimitedRes!.body.error.code).toBe('RATE_LIMITED');
      expect(rateLimitedRes!.header['retry-after']).toBeDefined();
      expect(Number(rateLimitedRes!.header['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('7. Quota Enforcement & Atomic Accounting', () => {
    it('enforces photo count limit and returns 429 QUOTA_EXCEEDED', async () => {
      const client = randomUUID();
      quotaService.setLimits(2, 50); // Limit to 2 photos for this test

      const validJpeg = await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 10, g: 20, b: 30 } },
      })
        .jpeg()
        .toBuffer();

      // 1. Upload photo 1
      const res1 = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', validJpeg, 'p1.jpg');
      expect(res1.status).toBe(201);

      // 2. Upload photo 2
      const res2 = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', validJpeg, 'p2.jpg');
      expect(res2.status).toBe(201);

      // 3. Upload photo 3 (should be blocked by server quota)
      const res3 = await request(app)
        .post('/api/photos')
        .set('X-Client-ID', client)
        .attach('file', validJpeg, 'p3.jpg');
      expect(res3.status).toBe(429);
      expect(res3.body.error.code).toBe('QUOTA_EXCEEDED');

      quotaService.resetLimits();
    });
  });

  describe('8. Admin & Maintenance Protection (X-Admin-Key)', () => {
    it('rejects access to maintenance endpoints without X-Admin-Key', async () => {
      const client = randomUUID();
      const res = await request(app)
        .get('/api/photos/maintenance/audit')
        .set('X-Client-ID', client);

      // Either 401 (missing admin key) or 403 (unconfigured admin key)
      expect([401, 403]).toContain(res.status);
    });

    it('rejects access with invalid X-Admin-Key', async () => {
      const client = randomUUID();
      const res = await request(app)
        .get('/api/photos/maintenance/audit')
        .set('X-Client-ID', client)
        .set('X-Admin-Key', 'wrong-secret-key-12345');

      expect([401, 403]).toContain(res.status);
    });
  });

  describe('9. Request Validation & Pagination Constraints', () => {
    it('validates pagination bounds (?page=-1 or ?limit=1000)', async () => {
      const client = randomUUID();

      // Negative page
      const res1 = await request(app)
        .get('/api/photos?page=-5')
        .set('X-Client-ID', client);
      expect(res1.status).toBe(400);
      expect(res1.body.error.code).toBe('INVALID_REQUEST');

      // Excessive limit (> 50)
      const res2 = await request(app)
        .get('/api/photos?limit=999')
        .set('X-Client-ID', client);
      expect(res2.status).toBe(400);
      expect(res2.body.error.code).toBe('INVALID_REQUEST');
    });

    it('rejects malformed photo IDs in path params', async () => {
      const client = randomUUID();
      const res = await request(app)
        .get('/api/photos/invalid%20id%20with%20spaces%20and%20symbols!@#$%')
        .set('X-Client-ID', client);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_REQUEST');
    });
  });
});
