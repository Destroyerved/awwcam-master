import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import sharp from 'sharp';
import { initDatabase, closeDatabase, getDatabase } from '../repositories/db.js';
import { photoService } from './photo.service.js';
import { LocalStorageProvider } from '../storage/LocalStorageProvider.js';
import { storageService } from './storage.service.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { quotaService } from './quota.service.js';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../utils/errors.js';

describe('PhotoService Business Logic & Storage System', () => {
  const testStorageDir = './data/test_service_uploads';

  beforeAll(() => {
    initDatabase('sqlite://:memory:');
    storageService.setProvider(new LocalStorageProvider(testStorageDir));
  });

  afterAll(async () => {
    closeDatabase();
    try {
      await fs.rm(path.resolve(process.cwd(), testStorageDir), { recursive: true, force: true });
    } catch {
      // Ignore
    }
  });

  beforeEach(() => {
    const db = getDatabase();
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM clients;');
  });

  it('creates photo with real JPEG buffer, extracts dimensions, generates thumbnail, and allows retrieval & deletion', async () => {
    const clientId = randomUUID();
    const imageBuffer = await sharp({
      create: { width: 1920, height: 1080, channels: 3, background: { r: 255, g: 100, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    const created = await photoService.createPhoto(
      clientId,
      {
        mode: 'crt',
        look: 'classic',
        palette: 'amber',
        mirrorSelfie: true,
        adjustments: { exposure: 0.5, contrast: 1.2 },
      },
      imageBuffer
    );

    expect(created.id).toBeDefined();
    expect(created.clientId).toBe(clientId);
    expect(created.width).toBe(1920);
    expect(created.height).toBe(1080);
    expect(created.aspectRatio).toBe('16:9');
    expect(created.mode).toBe('crt');
    expect(created.adjustments?.exposure).toBe(0.5);

    // Retrieve photo metadata
    const fetched = await photoService.getPhoto(clientId, created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.aspectRatio).toBe('16:9');

    // Retrieve original image binary
    const imgObj = await photoService.getPhotoImage(clientId, created.id);
    expect(imgObj.data.length).toBe(imageBuffer.length);
    expect(imgObj.mimeType).toBe('image/jpeg');

    // Retrieve generated thumbnail
    const thumbObj = await photoService.getPhotoThumbnail(clientId, created.id);
    expect(thumbObj.data).toBeDefined();
    const thumbMeta = await sharp(thumbObj.data).metadata();
    expect(thumbMeta.width).toBe(800);
    expect(thumbMeta.height).toBe(450);

    // Delete photo
    const deleted = await photoService.deletePhoto(clientId, created.id);
    expect(deleted).toBe(true);

    // Subsequent retrieval throws photo not found error
    await expect(photoService.getPhoto(clientId, created.id)).rejects.toThrow();
  });

  it('creates photo with PNG and WebP images successfully', async () => {
    const clientId = randomUUID();

    const pngBuffer = await sharp({
      create: { width: 640, height: 480, channels: 4, background: { r: 0, g: 200, b: 100, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const webpBuffer = await sharp({
      create: { width: 800, height: 800, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .webp()
      .toBuffer();

    const pngPhoto = await photoService.createPhoto(clientId, {}, pngBuffer);
    expect(pngPhoto.mimeType).toBe('image/png');
    expect(pngPhoto.width).toBe(640);
    expect(pngPhoto.height).toBe(480);

    const webpPhoto = await photoService.createPhoto(clientId, {}, webpBuffer);
    expect(webpPhoto.mimeType).toBe('image/webp');
    expect(webpPhoto.width).toBe(800);
    expect(webpPhoto.height).toBe(800);
  });

  it('handles duplicate uploadId idempotently returning existing photo without duplicate storage', async () => {
    const clientId = randomUUID();
    const otherClientId = randomUUID();
    const uploadId = 'idemp-upload-xyz-999';

    const imgBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 70, g: 80, b: 90 } },
    })
      .jpeg()
      .toBuffer();

    // 1. Initial upload
    const initial = await photoService.createPhoto(
      clientId,
      { uploadId, mode: 'crt', look: 'classic' },
      imgBuffer
    );
    expect(initial.id).toBeDefined();
    expect(initial.uploadId).toBe(uploadId);

    // 2. Retry upload with exact same uploadId (e.g. network dropped response)
    const retry = await photoService.createPhoto(
      clientId,
      { uploadId, mode: 'crt', look: 'classic' },
      imgBuffer
    );
    expect(retry.id).toBe(initial.id);
    expect(retry.createdAt).toBe(initial.createdAt);

    // 3. Verify total photos for client is 1
    const list = await photoService.listPhotos(clientId);
    expect(list.total).toBe(1);

    // 4. Different client using same uploadId creates their own isolated photo
    const other = await photoService.createPhoto(
      otherClientId,
      { uploadId, mode: 'crt' },
      imgBuffer
    );
    expect(other.id).not.toBe(initial.id);
    expect(other.clientId).toBe(otherClientId);
  });

  it('paginates photos in reverse chronological order (newest first)', async () => {
    const clientId = randomUUID();
    const imgBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 50, g: 50, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    // Create 5 photos with sequential createdAt timestamps
    for (let i = 1; i <= 5; i++) {
      await photoService.createPhoto(
        clientId,
        { id: `photo-${i}`, createdAt: 1000 + i * 1000 },
        imgBuffer
      );
    }

    // Page 1, limit 2 -> should return photo-5 and photo-4
    const page1 = await photoService.listPhotos(clientId, 1, 2);
    expect(page1.total).toBe(5);
    expect(page1.items.length).toBe(2);
    expect(page1.items[0].id).toBe('photo-5');
    expect(page1.items[1].id).toBe('photo-4');

    // Page 2, limit 2 -> should return photo-3 and photo-2
    const page2 = await photoService.listPhotos(clientId, 2, 2);
    expect(page2.items.length).toBe(2);
    expect(page2.items[0].id).toBe('photo-3');
    expect(page2.items[1].id).toBe('photo-2');

    // Page 3, limit 2 -> should return photo-1
    const page3 = await photoService.listPhotos(clientId, 3, 2);
    expect(page3.items.length).toBe(1);
    expect(page3.items[0].id).toBe('photo-1');
  });

  it('enforces client photo quota and rejects uploads when limit is exceeded', async () => {
    const clientId = randomUUID();
    const imgBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 100, g: 100, b: 100 } },
    })
      .jpeg()
      .toBuffer();

    quotaService.setLimits(2);

    try {
      await photoService.createPhoto(clientId, { id: 'p1' }, imgBuffer);
      await photoService.createPhoto(clientId, { id: 'p2' }, imgBuffer);

      // Third photo should throw 409 / 413 QUOTA_EXCEEDED
      await expect(
        photoService.createPhoto(clientId, { id: 'p3' }, imgBuffer)
      ).rejects.toThrow('maximum photo limit');
    } finally {
      quotaService.resetLimits();
    }
  });

  it('rolls back and deletes stored files if database creation fails', async () => {
    const clientId = randomUUID();
    const imageBuffer = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 50, g: 50, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    // Mock photoRepository.createPhoto to simulate a database failure
    const originalCreate = photoRepository.createPhoto;
    photoRepository.createPhoto = async () => {
      throw AppError.databaseError('Simulated database crash');
    };

    const targetPhotoId = randomUUID();

    await expect(
      photoService.createPhoto(clientId, { id: targetPhotoId }, imageBuffer)
    ).rejects.toThrow('Simulated database crash');

    // Verify rollback: storage key should not exist
    const photoKey = storageService.generatePhotoKey(clientId, targetPhotoId, 'jpg');
    const thumbKey = storageService.generateThumbnailKey(clientId, targetPhotoId, 'jpg');

    expect(await storageService.exists(photoKey)).toBe(false);
    expect(await storageService.exists(thumbKey)).toBe(false);

    // Restore original method
    photoRepository.createPhoto = originalCreate;
  });

  it('safely handles deleting a photo when storage files were already deleted or missing', async () => {
    const clientId = randomUUID();
    const imageBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 10, g: 10, b: 10 } },
    })
      .jpeg()
      .toBuffer();

    const created = await photoService.createPhoto(clientId, {}, imageBuffer);

    // Manually delete storage files behind the scenes
    const record = await photoRepository.getPhotoById(created.id, clientId);
    if (record) {
      await storageService.deleteObject(record.storageKey);
      await storageService.deleteObject(record.thumbnailKey);
    }

    // Deleting through service should still cleanly purge the DB record without crashing
    const res = await photoService.deletePhoto(clientId, created.id);
    expect(res).toBe(true);
    expect(await photoRepository.getPhotoById(created.id, clientId)).toBeNull();
  });
});
