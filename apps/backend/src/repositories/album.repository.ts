import type { AlbumRecord } from '@awwcam/shared-types';
import { getDatabase, runInTransaction } from './db.js';

export type AlbumOptimisticUpdateOutcome =
  | { status: 'NOT_FOUND' }
  | { status: 'CONFLICT'; serverRecord: AlbumRecord }
  | { status: 'UPDATED'; record: AlbumRecord };

export class AlbumRepository {
  private mapRow(row: any): AlbumRecord {
    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      description: row.description ?? null,
      coverPhotoId: row.cover_photo_id ?? null,
      photoCount: Number(row.photo_count ?? 0),
      version: Number(row.version),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      deletedAt: row.deleted_at !== null && row.deleted_at !== undefined ? Number(row.deleted_at) : null,
    };
  }

  private selectWithCountSql(whereClause: string): string {
    return `
      SELECT
        a.*,
        (
          SELECT COUNT(*)
          FROM album_photos ap
          INNER JOIN photos p ON p.id = ap.photo_id
          WHERE ap.album_id = a.id AND p.deleted_at IS NULL
        ) as photo_count
      FROM albums a
      WHERE ${whereClause}
    `;
  }

  public createAlbum(album: {
    id: string;
    userId: string;
    name: string;
    description?: string | null;
    coverPhotoId?: string | null;
    createdAt: number;
  }): AlbumRecord {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO albums (
        id, user_id, name, description, cover_photo_id, version, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)
    `).run(
      album.id,
      album.userId,
      album.name,
      album.description ?? null,
      album.coverPhotoId ?? null,
      album.createdAt,
      album.createdAt
    );

    return {
      id: album.id,
      userId: album.userId,
      name: album.name,
      description: album.description ?? null,
      coverPhotoId: album.coverPhotoId ?? null,
      photoCount: 0,
      version: 1,
      createdAt: album.createdAt,
      updatedAt: album.createdAt,
      deletedAt: null,
    };
  }

  public listByUser(userId: string): AlbumRecord[] {
    const db = getDatabase();
    const rows = db
      .prepare(`${this.selectWithCountSql('a.user_id = ? AND a.deleted_at IS NULL')} ORDER BY a.created_at DESC`)
      .all(userId);
    return rows.map((r) => this.mapRow(r));
  }

  public findById(id: string, userId: string, includeDeleted = false): AlbumRecord | null {
    const db = getDatabase();
    const deletedClause = includeDeleted ? '' : ' AND a.deleted_at IS NULL';
    const row = db
      .prepare(this.selectWithCountSql(`a.id = ? AND a.user_id = ?${deletedClause}`))
      .get(id, userId);
    return row ? this.mapRow(row) : null;
  }

  public updateAlbumOptimistic(params: {
    id: string;
    userId: string;
    baseVersion?: number;
    name?: string;
    description?: string | null;
    coverPhotoId?: string | null;
    updatedAt: number;
  }): AlbumOptimisticUpdateOutcome {
    return runInTransaction((db) => {
      const existingRow = db
        .prepare(this.selectWithCountSql('a.id = ? AND a.user_id = ? AND a.deleted_at IS NULL'))
        .get(params.id, params.userId);
      if (!existingRow) {
        return { status: 'NOT_FOUND' };
      }

      const current = this.mapRow(existingRow);
      if (params.baseVersion !== undefined && current.version !== params.baseVersion) {
        return { status: 'CONFLICT', serverRecord: current };
      }

      const nextName = params.name ?? current.name;
      const nextDescription =
        params.description !== undefined ? params.description : current.description ?? null;
      const nextCoverPhotoId =
        params.coverPhotoId !== undefined ? params.coverPhotoId : current.coverPhotoId ?? null;

      db.prepare(`
        UPDATE albums
        SET name = ?, description = ?, cover_photo_id = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL
      `).run(nextName, nextDescription, nextCoverPhotoId, params.updatedAt, params.id, params.userId);

      const updatedRow = db
        .prepare(this.selectWithCountSql('a.id = ? AND a.user_id = ?'))
        .get(params.id, params.userId);
      return { status: 'UPDATED', record: this.mapRow(updatedRow) };
    });
  }

  public softDeleteAlbum(id: string, userId: string, deletedAt: number): boolean {
    return runInTransaction((db) => {
      const existing = db
        .prepare('SELECT id FROM albums WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, userId);
      if (!existing) return false;

      db.prepare(`
        UPDATE albums
        SET deleted_at = ?, updated_at = ?, version = version + 1
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL
      `).run(deletedAt, deletedAt, id, userId);

      db.prepare('DELETE FROM album_photos WHERE album_id = ?').run(id);
      return true;
    });
  }

  public addPhotoToAlbum(albumId: string, photoId: string, userId: string, now: number): 'ADDED' | 'NOT_FOUND' {
    return runInTransaction((db) => {
      const album = db
        .prepare('SELECT id FROM albums WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(albumId, userId);
      const photo = db
        .prepare('SELECT id FROM photos WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(photoId, userId);

      if (!album || !photo) {
        return 'NOT_FOUND';
      }

      const res = db
        .prepare('INSERT OR IGNORE INTO album_photos (album_id, photo_id, added_at) VALUES (?, ?, ?)')
        .run(albumId, photoId, now);

      if (Number(res.changes) > 0) {
        db.prepare('UPDATE albums SET version = version + 1, updated_at = ? WHERE id = ?').run(
          now,
          albumId
        );
      }

      return 'ADDED';
    });
  }

  public removePhotoFromAlbum(albumId: string, photoId: string, userId: string, now: number): 'REMOVED' | 'NOT_FOUND' {
    return runInTransaction((db) => {
      const album = db
        .prepare('SELECT id FROM albums WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(albumId, userId);
      if (!album) {
        return 'NOT_FOUND';
      }

      const res = db
        .prepare('DELETE FROM album_photos WHERE album_id = ? AND photo_id = ?')
        .run(albumId, photoId);

      if (Number(res.changes) > 0) {
        db.prepare('UPDATE albums SET version = version + 1, updated_at = ? WHERE id = ?').run(
          now,
          albumId
        );
      }

      return 'REMOVED';
    });
  }

  public getDeltaSince(
    userId: string,
    sinceCursor: number
  ): { updated: AlbumRecord[]; deletedIds: string[]; maxUpdatedAt: number } {
    const db = getDatabase();
    const rows = db
      .prepare(
        `${this.selectWithCountSql('a.user_id = ? AND a.updated_at > ?')} ORDER BY a.updated_at ASC`
      )
      .all(userId, sinceCursor);

    const updated: AlbumRecord[] = [];
    const deletedIds: string[] = [];
    let maxUpdatedAt = sinceCursor;

    for (const row of rows) {
      const mapped = this.mapRow(row);
      if (mapped.updatedAt > maxUpdatedAt) {
        maxUpdatedAt = mapped.updatedAt;
      }
      if (mapped.deletedAt !== null) {
        deletedIds.push(mapped.id);
      } else {
        updated.push(mapped);
      }
    }

    return { updated, deletedIds, maxUpdatedAt };
  }
}

export const albumRepository = new AlbumRepository();
