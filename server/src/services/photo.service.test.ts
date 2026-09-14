import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initDatabase, closeDatabase, getDatabase } from '../repositories/db.js';
import { photoService } from './photo.service.js';
import { LocalStorageProvider } from '../storage/LocalStorageProvider.js';
import { storageService } from './storage.service.js';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('PhotoService Business Logic', () => {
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

  it('creates photo with full image and thumbnail buffers, retrieves them, and deletes cleanly', async () => {
    const clientId = randomUUID();
    const imageBuffer = Buffer.from('high-resolution-image-data-bytes');
    const thumbBuffer = Buffer.from('thumbnail-image-data-bytes');

    const created = await photoService.createPhoto(
      clientId,
      {
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
        mode: 'crt',
        look: 'classic',
        palette: 'amber',
        mirrorSelfie: true,
        adjustments: { exposure: 0.5, contrast: 1.2 },
      },
      imageBuffer,
      thumbBuffer,
      'image/jpeg'
    );

    expect(created.id).toBeDefined();
    expect(created.clientId).toBe(clientId);
    expect(created.mode).toBe('crt');
    expect(created.adjustments?.exposure).toBe(0.5);

    // Retrieve photo metadata
    const fetched = await photoService.getPhoto(clientId, created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.aspectRatio).toBe('16:9');

    // Retrieve image binary
    const imgObj = await photoService.getPhotoImage(clientId, created.id);
    expect(imgObj.data.toString()).toBe('high-resolution-image-data-bytes');
    expect(imgObj.mimeType).toBe('image/jpeg');

    // Retrieve thumbnail binary
    const thumbObj = await photoService.getPhotoThumbnail(clientId, created.id);
    expect(thumbObj.data.toString()).toBe('thumbnail-image-data-bytes');

    // Delete photo
    const deleted = await photoService.deletePhoto(clientId, created.id);
    expect(deleted).toBe(true);

    // Subsequent retrieval throws 404
    await expect(photoService.getPhoto(clientId, created.id)).rejects.toThrow();
  });
});
