import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import sharp from 'sharp';
import { initDatabase, closeDatabase, getDatabase } from '../repositories/db.js';
import { userRepository } from '../repositories/user.repository.js';
import { deviceRepository } from '../repositories/device.repository.js';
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
    db.exec('DELETE FROM album_photos;');
    db.exec('DELETE FROM albums;');
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM devices;');
    db.exec('DELETE FROM users;');
  });

  function createUserAndDevice() {
    const now = Date.now();
    const user = userRepository.createUser({
      id: randomUUID(),
      email: `svc-${randomUUID()}@example.com`,
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      displayName: 'Svc User',
      storageQuotaBytes: 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });
    const device = deviceRepository.createDevice({
      id: randomUUID(),
      userId: user.id,
      deviceName: 'Test Phone',
      platform: 'android-native',
      model: null,
      osVersion: null,
      appVersion: null,
      capabilitiesJson: null,
      lastSeenAt: now,
      revokedAt: null,
      createdAt: now,
    });
    return { userId: user.id, deviceId: device.id };
  }

  it('creates photo with original + processed + thumbnail, extracts dimensions, and supports retrieval & soft deletion', async () => {
    const { userId, deviceId } = createUserAndDevice();
    const processedBuffer = await sharp({
      create: { width: 1920, height: 1080, channels: 3, background: { r: 255, g: 100, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    const originalBuffer = await sharp({
      create: { width: 1920, height: 1080, channels: 3, background: { r: 200, g: 200, b: 200 } },
    })
      .jpeg()
      .toBuffer();

    const created = await photoService.createPhoto(
      userId,
      deviceId,
      {
        filmProfileId: 'film-07',
        stripGps: false,
        editRecipe: {
          schemaVersion: 1,
          filmProfileId: 'film-07',
          filmStrength: 0.9,
          filterId: 'none',
          photoMode: 'none',
          paletteId: 'none',
          aspectRatio: '16:9',
          frameStyle: 'none',
          mirrorSelfie: true,
          adjustments: { exposure: 0.5 },
        },
      },
      processedBuffer,
      { originalBuffer }
    );

    expect(created.id).toBeDefined();
    expect(created.userId).toBe(userId);
    expect(created.deviceId).toBe(deviceId);
    expect(created.width).toBe(1920);
    expect(created.height).toBe(1080);
    expect(created.aspectRatio).toBe('16:9');
    expect(created.filmProfileId).toBe('film-07');
    expect(created.editRecipe.mirrorSelfie).toBe(true);
    expect(created.version).toBe(1);

    const imgObj = await photoService.getPhotoImage(userId, created.id);
    expect(imgObj.data.length).toBe(processedBuffer.length);

    const origObj = await photoService.getPhotoOriginal(userId, created.id);
    expect(origObj.data.length).toBe(originalBuffer.length);

    const thumbObj = await photoService.getPhotoThumbnail(userId, created.id);
    const thumbMeta = await sharp(thumbObj.data).metadata();
    expect(thumbMeta.width).toBe(800);
    expect(thumbMeta.height).toBe(450);

    const del = await photoService.deletePhoto(userId, deviceId, created.id);
    expect(del.deleted).toBe(true);

    await expect(photoService.getPhoto(userId, created.id)).rejects.toThrow();
  });

  it('strips EXIF/GPS metadata when stripGps is true', async () => {
    const { userId, deviceId } = createUserAndDevice();
    const withExif = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 20, g: 40, b: 60 } },
    })
      .jpeg()
      .withExif({
        IFD0: { Make: 'AwwcamPhone', Model: 'ProCamera' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 46/1 30/1' },
      })
      .toBuffer();

    const preMeta = await sharp(withExif).metadata();
    expect(preMeta.exif).toBeDefined();

    const created = await photoService.createPhoto(
      userId,
      deviceId,
      { stripGps: true, exif: { make: 'AwwcamPhone', hasGpsData: true } },
      withExif
    );

    expect(created.exif?.gpsStripped).toBe(true);
    expect(created.exif?.hasGpsData).toBe(false);

    const storedObj = await photoService.getPhotoImage(userId, created.id);
    const postMeta = await sharp(storedObj.data).metadata();
    expect(postMeta.exif).toBeUndefined();
  });

  it('handles duplicate uploadId idempotently per user', async () => {
    const u1 = createUserAndDevice();
    const u2 = createUserAndDevice();
    const uploadId = 'idemp-upload-xyz-999';

    const imgBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 70, g: 80, b: 90 } },
    })
      .jpeg()
      .toBuffer();

    const initial = await photoService.createPhoto(
      u1.userId,
      u1.deviceId,
      { uploadId },
      imgBuffer
    );
    const retry = await photoService.createPhoto(
      u1.userId,
      u1.deviceId,
      { uploadId },
      imgBuffer
    );
    expect(retry.id).toBe(initial.id);

    const list = await photoService.listPhotos(u1.userId, { page: 1, limit: 20 });
    expect(list.total).toBe(1);

    const other = await photoService.createPhoto(
      u2.userId,
      u2.deviceId,
      { uploadId },
      imgBuffer
    );
    expect(other.id).not.toBe(initial.id);
    expect(other.userId).toBe(u2.userId);
  });

  it('enforces user photo quota and rejects uploads when limit is exceeded', async () => {
    const { userId, deviceId } = createUserAndDevice();
    const imgBuffer = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 100, g: 100, b: 100 } },
    })
      .jpeg()
      .toBuffer();

    quotaService.setLimits(2);
    try {
      await photoService.createPhoto(userId, deviceId, { id: 'p1' }, imgBuffer);
      await photoService.createPhoto(userId, deviceId, { id: 'p2' }, imgBuffer);
      await expect(
        photoService.createPhoto(userId, deviceId, { id: 'p3' }, imgBuffer)
      ).rejects.toThrow('maximum photo limit');
    } finally {
      quotaService.resetLimits();
    }
  });

  it('rolls back and deletes stored files if database creation fails', async () => {
    const { userId, deviceId } = createUserAndDevice();
    const imageBuffer = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 50, g: 50, b: 50 } },
    })
      .jpeg()
      .toBuffer();

    const originalCreate = photoRepository.createPhoto;
    photoRepository.createPhoto = async () => {
      throw AppError.databaseError('Simulated database crash');
    };

    const targetPhotoId = randomUUID();

    try {
      await expect(
        photoService.createPhoto(userId, deviceId, { id: targetPhotoId }, imageBuffer)
      ).rejects.toThrow('Simulated database crash');

      const photoKey = storageService.generatePhotoKey(userId, targetPhotoId, 'jpg');
      const thumbKey = storageService.generateThumbnailKey(userId, targetPhotoId, 'jpg');

      expect(await storageService.exists(photoKey)).toBe(false);
      expect(await storageService.exists(thumbKey)).toBe(false);
    } finally {
      photoRepository.createPhoto = originalCreate;
    }
  });
});
