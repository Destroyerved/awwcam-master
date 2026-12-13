import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { initDatabase, closeDatabase, getDatabase } from './repositories/db.js';
import { LocalStorageProvider } from './storage/LocalStorageProvider.js';
import { storageService } from './services/storage.service.js';
import { registerTestUser, createJpegBuffer } from './testHelpers.js';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Awwcam Server - Production Architecture & Consistency Audit', () => {
  const app = createApp();
  const testStorageDir = './data/test_audit_uploads';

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
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM refresh_tokens;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  it('returns exact same photo idempotently when retrying upload with identical uploadId', async () => {
    const user = await registerTestUser(app);
    const token = user.tokens.accessToken;
    const uploadId = `up_${randomUUID()}`;
    const validJpeg = await createJpegBuffer(800, 600);

    const res1 = await request(app)
      .post('/api/photos')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', uploadId)
      .attach('file', validJpeg, 'photo.jpg')
      .field('uploadId', uploadId);

    expect(res1.status).toBe(201);
    const photoId = res1.body.data.id;

    const res2 = await request(app)
      .post('/api/photos')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', uploadId)
      .attach('file', validJpeg, 'photo.jpg')
      .field('uploadId', uploadId);

    expect([200, 201]).toContain(res2.status);
    expect(res2.body.data.id).toBe(photoId);

    const db = getDatabase();
    const countRow = db
      .prepare('SELECT COUNT(*) as count FROM photos WHERE user_id = ?')
      .get(user.user.id) as { count: number };
    expect(Number(countRow.count)).toBe(1);
  });

  it('returns 404 when storage file is missing and falls back to processed image if thumbnail is missing', async () => {
    const user = await registerTestUser(app);
    const token = user.tokens.accessToken;
    const validJpeg = await createJpegBuffer(640, 480);

    const uploadRes = await request(app)
      .post('/api/photos')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', validJpeg, 'photo.jpg');

    const photoId = uploadRes.body.data.id;

    // Delete thumbnail -> should fallback to processed image
    await storageService.deleteObject(storageService.generateThumbnailKey(user.user.id, photoId, 'jpg'));
    const thumbRes = await request(app)
      .get(`/api/photos/${photoId}/thumbnail`)
      .set('Authorization', `Bearer ${token}`);
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.body.length).toBeGreaterThan(0);

    // Delete processed photo -> should return 404 gracefully
    await storageService.deleteObject(storageService.generatePhotoKey(user.user.id, photoId, 'jpg'));
    const fileRes = await request(app)
      .get(`/api/photos/${photoId}/file`)
      .set('Authorization', `Bearer ${token}`);
    expect(fileRes.status).toBe(404);
    expect(fileRes.body.error.code).toBe('PHOTO_NOT_FOUND');
  });

  it('rejects images exceeding MAX_IMAGE_DIMENSION (12000px)', async () => {
    const user = await registerTestUser(app);
    const hugeDimensionJpeg = await sharp({
      create: { width: 12001, height: 10, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .jpeg()
      .toBuffer();

    const res = await request(app)
      .post('/api/photos')
      .set('Authorization', `Bearer ${user.tokens.accessToken}`)
      .attach('file', hugeDimensionJpeg, 'huge.jpg');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_IMAGE');
    expect(res.body.error.message).toContain('exceeds maximum allowed dimension');
  });

  it('handles concurrent uploads atomically and records structured audit events', async () => {
    const user = await registerTestUser(app);
    const token = user.tokens.accessToken;
    const validJpeg = await createJpegBuffer(320, 240);

    const results = await Promise.all(
      Array.from({ length: 5 }).map((_, i) =>
        request(app)
          .post('/api/photos')
          .set('Authorization', `Bearer ${token}`)
          .attach('file', validJpeg, `photo_${i}.jpg`)
      )
    );

    for (const r of results) {
      expect(r.status).toBe(201);
    }

    const listRes = await request(app)
      .get('/api/photos')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(5);

    const auditRes = await request(app)
      .get('/api/audit')
      .set('Authorization', `Bearer ${token}`);
    expect(auditRes.status).toBe(200);
    const uploadEvents = auditRes.body.data.filter((e: any) => e.action === 'PHOTO_UPLOADED');
    expect(uploadEvents).toHaveLength(5);
  });
});
