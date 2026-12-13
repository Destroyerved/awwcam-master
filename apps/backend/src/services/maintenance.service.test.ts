import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { initDatabase, closeDatabase } from '../repositories/db.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { storageService } from './storage.service.js';
import { maintenanceService } from './maintenance.service.js';
import { LocalStorageProvider } from '../storage/LocalStorageProvider.js';
import { EditRecipeSchema } from '@awwcam/shared-types';
import fs from 'node:fs/promises';
import path from 'node:path';

describe('Maintenance Service (Orphan Auditing & Cleanup)', () => {
  const testStorageDir = './data/test_maintenance_storage';

  beforeEach(async () => {
    initDatabase('sqlite://:memory:');
    try {
      await fs.rm(path.resolve(process.cwd(), testStorageDir), { recursive: true, force: true });
    } catch {
      // Ignore
    }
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

  it('detects and cleans up orphaned storage files that have no database record', async () => {
    const now = Date.now();
    const userId = 'c4d5e6f7-1111-4222-a333-555555555555';
    userRepository.createUser({
      id: userId,
      email: 'maint@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      displayName: 'Maint User',
      storageQuotaBytes: 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });

    const legitimateKey = await storageService.savePhoto(
      userId,
      'photo-valid-1',
      Buffer.from('valid photo data'),
      'image/jpeg'
    );
    const legitimateThumbKey = await storageService.saveThumbnail(
      userId,
      'photo-valid-1',
      Buffer.from('valid thumb data'),
      'image/jpeg'
    );

    await photoRepository.createPhoto({
      id: 'photo-valid-1',
      userId,
      deviceId: null,
      uploadId: null,
      originalStorageKey: legitimateKey,
      processedStorageKey: legitimateKey,
      thumbnailKey: legitimateThumbKey,
      mimeType: 'image/jpeg',
      fileSize: 100,
      originalFileSize: 100,
      width: 800,
      height: 600,
      aspectRatio: '4:3',
      filmProfileId: 'ccd-03',
      editRecipeJson: JSON.stringify(EditRecipeSchema.parse({})),
      exifJson: null,
      isFavorite: false,
      captureTimestamp: now,
      platform: 'desktop-pwa',
      version: 1,
      checksumSha256: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const orphanKey = await storageService.savePhoto(
      userId,
      'photo-orphan-999',
      Buffer.from('orphan image data'),
      'image/jpeg'
    );

    const audit = await maintenanceService.auditOrphans();
    expect(audit.totalStorageFiles).toBe(3);
    expect(audit.unreferencedFiles).toContain(orphanKey);
    expect(audit.unreferencedFiles).not.toContain(legitimateKey);

    const cleanup = await maintenanceService.cleanupOrphans({ deleteUnreferenced: true });
    expect(cleanup.deletedStorageFiles).toContain(orphanKey);

    expect(await storageService.exists(orphanKey)).toBe(false);
    expect(await storageService.exists(legitimateKey)).toBe(true);
  });
});
