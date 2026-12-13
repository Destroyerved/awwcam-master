import { getDB, type StoredAlbumRecord } from './db';

export const albumRepository = {
  async listAlbums(): Promise<StoredAlbumRecord[]> {
    const db = await getDB();
    const all = await db.getAllFromIndex('albums', 'by-updatedAt');
    return all.reverse();
  },

  async getAlbum(id: string): Promise<StoredAlbumRecord | undefined> {
    const db = await getDB();
    return db.get('albums', id);
  },

  async createAlbum(input: {
    name: string;
    description?: string;
    coverPhotoId?: string;
    photoIds?: string[];
  }): Promise<StoredAlbumRecord> {
    const db = await getDB();
    const now = Date.now();
    const record: StoredAlbumRecord = {
      id: `album_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: input.name.trim() || 'Untitled Album',
      description: input.description?.trim(),
      coverPhotoId: input.coverPhotoId ?? input.photoIds?.[0],
      photoIds: [...new Set(input.photoIds ?? [])],
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    await db.put('albums', record);
    return record;
  },

  async updateAlbum(
    id: string,
    updates: Partial<Pick<StoredAlbumRecord, 'name' | 'description' | 'coverPhotoId' | 'serverId'>>
  ): Promise<StoredAlbumRecord | undefined> {
    const db = await getDB();
    const existing = await db.get('albums', id);
    if (!existing) return undefined;
    const updated: StoredAlbumRecord = {
      ...existing,
      ...updates,
      name: updates.name !== undefined ? updates.name.trim() || existing.name : existing.name,
      updatedAt: Date.now(),
      version: existing.version + 1,
    };
    await db.put('albums', updated);
    return updated;
  },

  async addPhotosToAlbum(albumId: string, photoIds: string[]): Promise<StoredAlbumRecord | undefined> {
    const db = await getDB();
    const album = await db.get('albums', albumId);
    if (!album) return undefined;

    const mergedIds = [...new Set([...album.photoIds, ...photoIds])];
    const updated: StoredAlbumRecord = {
      ...album,
      photoIds: mergedIds,
      coverPhotoId: album.coverPhotoId ?? mergedIds[0],
      updatedAt: Date.now(),
      version: album.version + 1,
    };
    await db.put('albums', updated);

    // Mirror albumId onto photo records
    for (const pid of photoIds) {
      const photo = await db.get('photos', pid);
      if (photo) {
        const nextAlbumIds = [...new Set([...(photo.albumIds ?? []), albumId])];
        await db.put('photos', { ...photo, albumIds: nextAlbumIds });
      }
    }

    return updated;
  },

  async removePhotoFromAlbum(albumId: string, photoId: string): Promise<StoredAlbumRecord | undefined> {
    const db = await getDB();
    const album = await db.get('albums', albumId);
    if (!album) return undefined;

    const nextIds = album.photoIds.filter((id) => id !== photoId);
    const updated: StoredAlbumRecord = {
      ...album,
      photoIds: nextIds,
      coverPhotoId: album.coverPhotoId === photoId ? nextIds[0] : album.coverPhotoId,
      updatedAt: Date.now(),
      version: album.version + 1,
    };
    await db.put('albums', updated);

    const photo = await db.get('photos', photoId);
    if (photo && photo.albumIds) {
      await db.put('photos', {
        ...photo,
        albumIds: photo.albumIds.filter((id) => id !== albumId),
      });
    }

    return updated;
  },

  async deleteAlbum(albumId: string): Promise<void> {
    const db = await getDB();
    const album = await db.get('albums', albumId);
    if (album) {
      for (const pid of album.photoIds) {
        const photo = await db.get('photos', pid);
        if (photo && photo.albumIds) {
          await db.put('photos', {
            ...photo,
            albumIds: photo.albumIds.filter((id) => id !== albumId),
          });
        }
      }
    }
    await db.delete('albums', albumId);
  },
};
