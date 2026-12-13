import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { quotaService } from './services/quota.service.js';
import { LocalStorageProvider } from './storage/LocalStorageProvider.js';
import { storageService } from './services/storage.service.js';
import { registerTestUser, createJpegBuffer } from './testHelpers.js';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Awwcam Backend - Comprehensive Security, IDOR, Quota & Hardening Test Suite', () => {
  const app = createApp();
  const testStorageDir = './data/test_security_uploads';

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
    db.exec('DELETE FROM custom_film_profiles;');
    db.exec('DELETE FROM album_photos;');
    db.exec('DELETE FROM albums;');
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM refresh_tokens;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  describe('1. Request Identification & Tracking (X-Request-ID)', () => {
    it('generates an X-Request-ID when none is provided and propagates valid custom IDs', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.header['x-request-id']).toBeDefined();
      expect(res.header['x-request-id'].length).toBeGreaterThanOrEqual(8);

      const customRequestId = randomUUID();
      const res2 = await request(app).get('/api/health').set('X-Request-ID', customRequestId);
      expect(res2.header['x-request-id']).toBe(customRequestId);
    });

    it('includes requestId inside error responses', async () => {
      const res = await request(app).get('/api/photos');
      expect(res.status).toBe(401);
      expect(res.body.error.requestId).toBeDefined();
    });
  });

  describe('2. HTTP Security Headers & Cache Policy', () => {
    it('sets strict security headers and no-store cache headers on API JSON responses', async () => {
      const user = await registerTestUser(app);

      const healthRes = await request(app).get('/api/health');
      expect(healthRes.header['x-content-type-options']).toBe('nosniff');
      expect(healthRes.header['x-frame-options']).toBe('DENY');
      expect(healthRes.header['referrer-policy']).toBe('strict-origin-when-cross-origin');
      expect(healthRes.header['content-security-policy']).toBeDefined();
      expect(healthRes.header['cross-origin-opener-policy']).toBe('same-origin');
      expect(healthRes.header['cross-origin-resource-policy']).toBe('same-origin');

      const photosRes = await request(app)
        .get('/api/photos')
        .set('Authorization', `Bearer ${user.tokens.accessToken}`);
      expect(photosRes.header['cache-control']).toContain('no-store');
      expect(photosRes.header['cache-control']).toContain('private');
    });
  });

  describe('3. Cross-User IDOR Isolation Across All Resources', () => {
    it('isolates photos, storage keys, devices, albums, film profiles, uploads, and audit logs', async () => {
      const userA = await registerTestUser(app);
      const userB = await registerTestUser(app);
      const tokenA = userA.tokens.accessToken;
      const tokenB = userB.tokens.accessToken;

      const validJpeg = await createJpegBuffer(300, 300);
      const photoA = (
        await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${tokenA}`)
          .attach('file', validJpeg, 'a.jpg')
      ).body.data;

      const albumA = (
        await request(app)
          .post('/api/albums')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ name: 'Private Album' })
      ).body.data;

      const profileA = (
        await request(app)
          .post('/api/film-profiles')
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ name: 'Private Stock', category: 'experimental', definition: {} })
      ).body.data;

      const uploadIdA = `upload-${randomUUID()}`;
      await request(app)
        .post('/api/uploads/init')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          uploadId: uploadIdA,
          filename: 'p.jpg',
          mimeType: 'image/jpeg',
          totalBytes: validJpeg.length,
          chunkSizeBytes: validJpeg.length,
          totalChunks: 1,
        });

      // User B cannot access User A's photo, storage key, device, album, profile, or upload
      expect((await request(app).get(`/api/photos/${photoA.id}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);
      expect((await request(app).patch(`/api/photos/${photoA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ baseVersion: 1, isFavorite: true })).status).toBe(404);
      expect((await request(app).delete(`/api/photos/${photoA.id}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);

      const storageKeyA = `users/${userA.user.id}/photos/${photoA.id}.jpg`;
      const storageB = await request(app)
        .get(`/api/storage/${storageKeyA}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(storageB.status).toBe(403);
      expect(storageB.body.error.code).toBe('FORBIDDEN');

      expect((await request(app).patch(`/api/devices/${userA.device.id}`).set('Authorization', `Bearer ${tokenB}`).send({ deviceName: 'Hijack' })).status).toBe(404);
      expect((await request(app).delete(`/api/devices/${userA.device.id}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);

      expect((await request(app).patch(`/api/albums/${albumA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hijack' })).status).toBe(404);
      expect((await request(app).delete(`/api/albums/${albumA.id}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);

      expect((await request(app).patch(`/api/film-profiles/${profileA.id}`).set('Authorization', `Bearer ${tokenB}`).send({ name: 'Hijack' })).status).toBe(404);
      expect((await request(app).delete(`/api/film-profiles/${profileA.id}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);

      expect((await request(app).post(`/api/uploads/${uploadIdA}/complete`).set('Authorization', `Bearer ${tokenB}`).send({})).status).toBe(404);

      // Audit logs only contain User B's own events
      const auditB = await request(app).get('/api/audit').set('Authorization', `Bearer ${tokenB}`);
      expect(auditB.status).toBe(200);
      expect(auditB.body.data.every((e: any) => e.userId === userB.user.id)).toBe(true);
    });
  });

  describe('4. Photo Upload Security, MIME & Decompression Bomb Protection', () => {
    it('rejects SVG, HTML, and PDF payloads with 400 INVALID_IMAGE', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const html = Buffer.from('<!DOCTYPE html><html><body>Hello</body></html>');
      const pdf = Buffer.from('%PDF-1.4 ...');

      for (const [buf, name] of [
        [svg, 'xss.svg'],
        [html, 'fake.jpg'],
        [pdf, 'doc.pdf'],
      ] as const) {
        const res = await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${token}`)
          .attach('file', buf, name);
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('INVALID_IMAGE');
      }
    });

    it('rejects images exceeding pixel budget (decompression bomb protection)', async () => {
      const user = await registerTestUser(app);
      const oversizedJpeg = await sharp({
        create: { width: 9000, height: 9000, channels: 3, background: { r: 0, g: 0, b: 0 } },
      })
        .jpeg()
        .toBuffer();

      const res = await request(app)
        .post('/api/photos')
        .set('Authorization', `Bearer ${user.tokens.accessToken}`)
        .attach('file', oversizedJpeg, 'huge.jpg');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_IMAGE');
      expect(res.body.error.message).toMatch(/pixel limit|pixel budget/i);
    });
  });

  describe('5. Storage Path Traversal Security', () => {
    it('prohibits directory traversal and encoded traversal in storage endpoints', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const r1 = await request(app)
        .get(`/api/storage/users/${user.user.id}/../../../etc/passwd`)
        .set('Authorization', `Bearer ${token}`);
      expect([400, 403, 404]).toContain(r1.status);

      const r2 = await request(app)
        .get(`/api/storage/users/${user.user.id}/%2e%2e%2f%2e%2e%2fetc/passwd`)
        .set('Authorization', `Bearer ${token}`);
      expect([400, 403, 404]).toContain(r2.status);
    });
  });

  describe('6. Rate Limiting & Retry-After Header', () => {
    it('enforces rate limiting on rapid delete calls and returns 429 with Retry-After', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const responses = await Promise.all(
        Array.from({ length: 35 }).map(() =>
          request(app)
            .delete(`/api/photos/${randomUUID()}`)
            .set('Authorization', `Bearer ${token}`)
        )
      );

      const rateLimitedRes = responses.find((r) => r.status === 429);
      expect(rateLimitedRes).toBeDefined();
      expect(rateLimitedRes!.body.error.code).toBe('RATE_LIMITED');
      expect(Number(rateLimitedRes!.header['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('7. Quota Enforcement & Atomic Accounting', () => {
    it('enforces photo count limit and returns 429 QUOTA_EXCEEDED', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;
      quotaService.setLimits(2, 50);

      try {
        const img = await createJpegBuffer(100, 100);
        expect(
          (await request(app).post('/api/photos').set('Authorization', `Bearer ${token}`).attach('file', img, '1.jpg')).status
        ).toBe(201);
        expect(
          (await request(app).post('/api/photos').set('Authorization', `Bearer ${token}`).attach('file', img, '2.jpg')).status
        ).toBe(201);

        const res3 = await request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${token}`)
          .attach('file', img, '3.jpg');
        expect(res3.status).toBe(429);
        expect(res3.body.error.code).toBe('QUOTA_EXCEEDED');
      } finally {
        quotaService.resetLimits();
      }
    });
  });

  describe('8. Admin & Maintenance Protection (X-Admin-Key)', () => {
    it('rejects maintenance and admin audit endpoints without valid X-Admin-Key', async () => {
      const r1 = await request(app).get('/api/photos/maintenance/audit');
      expect([401, 403]).toContain(r1.status);

      const r2 = await request(app)
        .get('/api/audit/admin')
        .set('X-Admin-Key', 'wrong-secret-key-12345');
      expect([401, 403]).toContain(r2.status);

      const { env } = await import('./config/env.js');
      const prevKey = env.ADMIN_API_KEY;
      (env as any).ADMIN_API_KEY = 'super-admin-key-for-test-only-987654321';
      try {
        await registerTestUser(app);
        const okAdminAudit = await request(app)
          .get('/api/audit/admin?limit=10')
          .set('X-Admin-Key', 'super-admin-key-for-test-only-987654321');
        expect(okAdminAudit.status).toBe(200);
        expect(Array.isArray(okAdminAudit.body.data)).toBe(true);
        expect(okAdminAudit.body.data.length).toBeGreaterThanOrEqual(1);

        const okMaint = await request(app)
          .get('/api/photos/maintenance/audit')
          .set('X-Admin-Key', 'super-admin-key-for-test-only-987654321');
        expect(okMaint.status).toBe(200);
        expect(okMaint.body.data).toHaveProperty('totalStorageFiles');
      } finally {
        (env as any).ADMIN_API_KEY = prevKey;
      }
    });
  });

  describe('9. Request Validation & Pagination Constraints', () => {
    it('validates pagination bounds and malformed photo IDs', async () => {
      const user = await registerTestUser(app);
      const token = user.tokens.accessToken;

      const res1 = await request(app)
        .get('/api/photos?page=-5')
        .set('Authorization', `Bearer ${token}`);
      expect(res1.status).toBe(400);
      expect(res1.body.error.code).toBe('INVALID_REQUEST');

      const res2 = await request(app)
        .get('/api/photos?limit=999')
        .set('Authorization', `Bearer ${token}`);
      expect(res2.status).toBe(400);
      expect(res2.body.error.code).toBe('INVALID_REQUEST');

      const res3 = await request(app)
        .get('/api/photos/invalid%20id!@%23')
        .set('Authorization', `Bearer ${token}`);
      expect(res3.status).toBe(400);
      expect(res3.body.error.code).toBe('INVALID_REQUEST');
    });
  });
});
