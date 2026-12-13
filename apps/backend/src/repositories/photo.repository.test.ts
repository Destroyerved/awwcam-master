import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initDatabase, closeDatabase, getDatabase } from './db.js';
import { photoRepository } from './photo.repository.js';
import { userRepository } from './user.repository.js';
import { randomUUID } from 'node:crypto';
import { EditRecipeSchema } from '@awwcam/shared-types';

describe('PhotoRepository & UserRepository Database Operations', () => {
  beforeAll(() => {
    initDatabase('sqlite://:memory:');
  });

  afterAll(() => {
    closeDatabase();
  });

  beforeEach(() => {
    const db = getDatabase();
    db.exec('DELETE FROM album_photos;');
    db.exec('DELETE FROM albums;');
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM users;');
  });

  function createTestUser() {
    const now = Date.now();
    return userRepository.createUser({
      id: randomUUID(),
      email: `user-${randomUUID()}@example.com`,
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      displayName: 'Test User',
      storageQuotaBytes: 100 * 1024 * 1024,
      createdAt: now,
      updatedAt: now,
    });
  }

  it('stores photo records, paginates, computes quota, and handles optimistic updates + soft deletes', async () => {
    const user = createTestUser();
    const defaultRecipe = JSON.stringify(EditRecipeSchema.parse({ filmProfileId: 'ccd-03' }));

    for (let i = 1; i <= 3; i++) {
      await photoRepository.createPhoto({
        id: `photo-${i}`,
        userId: user.id,
        deviceId: null,
        uploadId: null,
        originalStorageKey: `users/${user.id}/photos/photo-${i}.jpg`,
        processedStorageKey: `users/${user.id}/photos/photo-${i}.jpg`,
        thumbnailKey: `users/${user.id}/thumbnails/photo-${i}.jpg`,
        mimeType: 'image/jpeg',
        fileSize: 1024 * i,
        originalFileSize: 1024 * i,
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
        filmProfileId: i === 2 ? 'film-07' : 'ccd-03',
        editRecipeJson: defaultRecipe,
        exifJson: null,
        isFavorite: i === 3,
        captureTimestamp: 1000 + i,
        platform: 'desktop-pwa',
        version: 1,
        checksumSha256: null,
        createdAt: 1000 + i,
        updatedAt: 1000 + i,
        deletedAt: null,
      });
    }

    const page1 = await photoRepository.listPhotosByUser(user.id, {
      page: 1,
      limit: 2,
      sort: 'newest',
    });
    expect(page1.total).toBe(3);
    expect(page1.items.length).toBe(2);
    expect(page1.items[0].id).toBe('photo-3');
    expect(page1.items[1].id).toBe('photo-2');

    const favOnly = await photoRepository.listPhotosByUser(user.id, {
      page: 1,
      limit: 10,
      favorite: true,
    });
    expect(favOnly.total).toBe(1);
    expect(favOnly.items[0].id).toBe('photo-3');

    const profileOnly = await photoRepository.listPhotosByUser(user.id, {
      page: 1,
      limit: 10,
      filmProfileId: 'film-07',
    });
    expect(profileOnly.total).toBe(1);
    expect(profileOnly.items[0].id).toBe('photo-2');

    const usage = photoRepository.getQuotaUsage(user.id);
    expect(usage.photoCount).toBe(3);
    expect(usage.usedBytes).toBe(1024 * (1 + 2 + 3));

    // Optimistic update success & conflict
    const updated = photoRepository.updatePhotoOptimistic({
      id: 'photo-1',
      userId: user.id,
      baseVersion: 1,
      isFavorite: true,
      updatedAt: 5000,
    });
    expect(updated.status).toBe('UPDATED');
    if (updated.status === 'UPDATED') {
      expect(updated.record.version).toBe(2);
      expect(updated.record.isFavorite).toBe(true);
    }

    const conflict = photoRepository.updatePhotoOptimistic({
      id: 'photo-1',
      userId: user.id,
      baseVersion: 1,
      isFavorite: false,
      updatedAt: 6000,
    });
    expect(conflict.status).toBe('CONFLICT');

    // Soft-delete photo-2
    const deleted = photoRepository.softDeletePhoto('photo-2', user.id, 7000);
    expect(deleted).not.toBeNull();

    const usageAfterDelete = photoRepository.getQuotaUsage(user.id);
    expect(usageAfterDelete.photoCount).toBe(2);
  });
});
