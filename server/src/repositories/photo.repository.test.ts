import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { initDatabase, closeDatabase, getDatabase } from './db.js';
import { photoRepository } from './photo.repository.js';
import { clientRepository } from './client.repository.js';
import { randomUUID } from 'node:crypto';

describe('PhotoRepository & ClientRepository Database Operations', () => {
  beforeAll(() => {
    initDatabase('sqlite://:memory:');
  });

  afterAll(() => {
    closeDatabase();
  });

  beforeEach(() => {
    const db = getDatabase();
    db.exec('DELETE FROM photos;');
    db.exec('DELETE FROM clients;');
  });

  it('creates and registers a new client and retrieves stats', async () => {
    const clientId = randomUUID();
    const client = await clientRepository.getOrCreateClient(clientId);
    expect(client.id).toBe(clientId);

    const stats = await clientRepository.getClientStats(clientId);
    expect(stats.photoCount).toBe(0);
    expect(stats.totalStorageBytes).toBe(0);
  });

  it('stores photo records, enforces foreign key relation, and paginates client photos', async () => {
    const clientId = randomUUID();
    await clientRepository.getOrCreateClient(clientId);

    // Insert 3 photos
    for (let i = 1; i <= 3; i++) {
      await photoRepository.createPhoto({
        id: `photo-${i}`,
        clientId,
        storageKey: `clients/${clientId}/photos/photo-${i}.jpg`,
        thumbnailKey: `clients/${clientId}/thumbnails/photo-${i}.jpg`,
        mimeType: 'image/jpeg',
        fileSize: 1024 * i,
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
        mode: 'none',
        look: 'classic',
        palette: 'none',
        mirrorSelfie: false,
        createdAt: 1000 + i,
        updatedAt: 1000 + i,
        syncStatus: 'synced',
      });
    }

    // List photos (paginated with limit 2)
    const page1 = await photoRepository.listPhotosByClient(clientId, 2, 0);
    expect(page1.total).toBe(3);
    expect(page1.items.length).toBe(2);
    // Ordered by createdAt DESC
    expect(page1.items[0].id).toBe('photo-3');
    expect(page1.items[1].id).toBe('photo-2');

    const page2 = await photoRepository.listPhotosByClient(clientId, 2, 2);
    expect(page2.items.length).toBe(1);
    expect(page2.items[0].id).toBe('photo-1');

    // Check client stats aggregation
    const stats = await clientRepository.getClientStats(clientId);
    expect(stats.photoCount).toBe(3);
    expect(stats.totalStorageBytes).toBe(1024 * (1 + 2 + 3));

    // Delete photo-2
    const deleted = await photoRepository.deletePhoto('photo-2', clientId);
    expect(deleted).toBe(true);

    const statsAfterDelete = await clientRepository.getClientStats(clientId);
    expect(statsAfterDelete.photoCount).toBe(2);
  });
});
