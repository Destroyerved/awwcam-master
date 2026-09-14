import { describe, it, expect, beforeEach } from 'vitest';
import { initDatabase } from '../repositories/db.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { clientRepository } from '../repositories/client.repository.js';
import { storageService } from './storage.service.js';
import { maintenanceService } from './maintenance.service.js';
import { LocalStorageProvider } from '../storage/LocalStorageProvider.js';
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

  it('detects and cleans up orphaned storage files that have no database record', async () => {
    const clientId = 'c4d5e6f7-1111-4222-a333-555555555555';
    await clientRepository.getOrCreateClient(clientId);

    // 1. Create a legitimate photo
    const legitimateKey = await storageService.savePhoto(
      clientId,
      'photo-valid-1',
      Buffer.from('valid photo data'),
      'image/jpeg'
    );
    const legitimateThumbKey = await storageService.saveThumbnail(
      clientId,
      'photo-valid-1',
      Buffer.from('valid thumb data'),
      'image/jpeg'
    );

    await photoRepository.createPhoto({
      id: 'photo-valid-1',
      clientId,
      storageKey: legitimateKey,
      thumbnailKey: legitimateThumbKey,
      mimeType: 'image/jpeg',
      fileSize: 100,
      width: 800,
      height: 600,
      aspectRatio: '4:3',
      mode: 'none',
      look: 'classic',
      palette: 'none',
      mirrorSelfie: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'synced',
    });

    // 2. Create an orphaned file (present in storage, but no DB record)
    const orphanKey = await storageService.savePhoto(
      clientId,
      'photo-orphan-999',
      Buffer.from('orphan image data'),
      'image/jpeg'
    );

    // 3. Run audit
    const audit = await maintenanceService.auditOrphans();
    expect(audit.totalStorageFiles).toBe(3); // legitimate original + legitimate thumb + orphan
    expect(audit.unreferencedFiles).toContain(orphanKey);
    expect(audit.unreferencedFiles).not.toContain(legitimateKey);

    // 4. Run cleanup
    const cleanup = await maintenanceService.cleanupOrphans({ deleteUnreferenced: true });
    expect(cleanup.deletedStorageFiles).toContain(orphanKey);

    // 5. Verify orphan is deleted and legitimate file remains
    expect(await storageService.exists(orphanKey)).toBe(false);
    expect(await storageService.exists(legitimateKey)).toBe(true);
  });
});
