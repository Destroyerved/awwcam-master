import {
  EditRecipeSchema,
  ExifMetadataSchema,
  type EditRecipe,
  type ExifMetadata,
  type PlatformKind,
  type SharedPhotoMetadata,
} from '@awwcam/shared-types';
import { getDatabase, runInTransaction } from './db.js';
import type { PhotoDbRecord, PhotoFilterOptions } from '../types/photo.js';
import { AppError } from '../utils/errors.js';

export type PhotoOptimisticUpdateOutcome =
  | { status: 'NOT_FOUND' }
  | { status: 'CONFLICT'; serverRecord: PhotoDbRecord }
  | { status: 'UPDATED'; record: PhotoDbRecord };

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

export class PhotoRepository {
  public mapRow(row: any): PhotoDbRecord {
    return {
      id: row.id,
      userId: row.user_id,
      deviceId: row.device_id ?? null,
      uploadId: row.upload_id ?? null,
      originalStorageKey: row.original_storage_key,
      processedStorageKey: row.processed_storage_key,
      thumbnailKey: row.thumbnail_key,
      mimeType: row.mime_type,
      fileSize: Number(row.file_size),
      originalFileSize: Number(row.original_file_size),
      width: Number(row.width),
      height: Number(row.height),
      aspectRatio: row.aspect_ratio,
      filmProfileId: row.film_profile_id,
      editRecipeJson: row.edit_recipe_json,
      exifJson: row.exif_json ?? null,
      isFavorite: Boolean(row.is_favorite),
      captureTimestamp:
        row.capture_timestamp !== null && row.capture_timestamp !== undefined
          ? Number(row.capture_timestamp)
          : null,
      platform: (row.platform as PlatformKind) ?? null,
      version: Number(row.version),
      checksumSha256: row.checksum_sha256 ?? null,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      deletedAt: row.deleted_at !== null && row.deleted_at !== undefined ? Number(row.deleted_at) : null,
    };
  }

  public toSharedMetadata(record: PhotoDbRecord): SharedPhotoMetadata {
    let editRecipe: EditRecipe;
    try {
      editRecipe = EditRecipeSchema.parse(JSON.parse(record.editRecipeJson));
    } catch {
      editRecipe = EditRecipeSchema.parse({ filmProfileId: record.filmProfileId, aspectRatio: record.aspectRatio });
    }

    let exif: ExifMetadata | undefined;
    if (record.exifJson) {
      try {
        exif = ExifMetadataSchema.parse(JSON.parse(record.exifJson));
      } catch {
        exif = undefined;
      }
    }

    return {
      id: record.id,
      userId: record.userId,
      deviceId: record.deviceId,
      uploadId: record.uploadId,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      originalFileSize: record.originalFileSize,
      width: record.width,
      height: record.height,
      aspectRatio: record.aspectRatio,
      filmProfileId: record.filmProfileId,
      editRecipe,
      exif,
      isFavorite: record.isFavorite,
      captureTimestamp: record.captureTimestamp,
      platform: record.platform,
      version: record.version,
      checksumSha256: record.checksumSha256,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      deletedAt: record.deletedAt,
      imageUrl: `/api/photos/${record.id}/file`,
      originalUrl: `/api/photos/${record.id}/original`,
      thumbnailUrl: `/api/photos/${record.id}/thumbnail`,
    };
  }

  public async createPhoto(photo: PhotoDbRecord): Promise<PhotoDbRecord> {
    const db = getDatabase();
    try {
      db.prepare(`
        INSERT INTO photos (
          id, user_id, device_id, upload_id,
          original_storage_key, processed_storage_key, thumbnail_key,
          mime_type, file_size, original_file_size, width, height, aspect_ratio,
          film_profile_id, edit_recipe_json, exif_json, is_favorite,
          capture_timestamp, platform, version, checksum_sha256,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        photo.id,
        photo.userId,
        photo.deviceId ?? null,
        photo.uploadId ?? null,
        photo.originalStorageKey,
        photo.processedStorageKey,
        photo.thumbnailKey,
        photo.mimeType,
        photo.fileSize,
        photo.originalFileSize,
        photo.width,
        photo.height,
        photo.aspectRatio,
        photo.filmProfileId,
        photo.editRecipeJson,
        photo.exifJson ?? null,
        photo.isFavorite ? 1 : 0,
        photo.captureTimestamp ?? null,
        photo.platform ?? null,
        photo.version,
        photo.checksumSha256 ?? null,
        photo.createdAt,
        photo.updatedAt,
        photo.deletedAt ?? null
      );
      return photo;
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      throw AppError.databaseError(
        `Failed to save photo record: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  /**
   * Atomic check-and-insert using SQLite BEGIN IMMEDIATE transaction locking
   * to prevent quota bypass under concurrent uploads.
   */
  public async createPhotoWithQuotaCheck(
    photo: PhotoDbRecord,
    maxPhotos: number,
    maxStorageBytes: number
  ): Promise<PhotoDbRecord> {
    const db = getDatabase();
    try {
      db.exec('BEGIN IMMEDIATE;');

      const statsRow = db
        .prepare(`
          SELECT
            COUNT(*) as photo_count,
            COALESCE(SUM(
              file_size + CASE
                WHEN original_storage_key != processed_storage_key THEN original_file_size
                ELSE 0
              END
            ), 0) as total_size
          FROM photos
          WHERE user_id = ? AND deleted_at IS NULL
        `)
        .get(photo.userId) as { photo_count: number | bigint; total_size: number | bigint } | undefined;

      const currentCount = Number(statsRow?.photo_count ?? 0);
      const currentBytes = Number(statsRow?.total_size ?? 0);
      const incomingBytes =
        photo.fileSize +
        (photo.originalStorageKey !== photo.processedStorageKey ? photo.originalFileSize : 0);

      if (currentCount >= maxPhotos) {
        db.exec('ROLLBACK;');
        throw AppError.quotaExceeded(`User has reached maximum photo limit (${maxPhotos} photos).`);
      }

      if (currentBytes + incomingBytes > maxStorageBytes) {
        db.exec('ROLLBACK;');
        const maxMb = Math.round(maxStorageBytes / (1024 * 1024));
        throw AppError.quotaExceeded(`User storage quota exceeded (${maxMb} MB maximum).`);
      }

      await this.createPhoto(photo);

      db.exec('COMMIT;');
      return photo;
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Transaction may already be closed
      }
      if (err instanceof AppError) throw err;
      throw AppError.databaseError(
        `Failed to save photo record: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  public async getPhotoById(
    id: string,
    userId?: string,
    includeDeleted = false
  ): Promise<PhotoDbRecord | null> {
    const db = getDatabase();
    const deletedClause = includeDeleted ? '' : ' AND deleted_at IS NULL';
    const row = userId
      ? db.prepare(`SELECT * FROM photos WHERE id = ? AND user_id = ?${deletedClause}`).get(id, userId)
      : db.prepare(`SELECT * FROM photos WHERE id = ?${deletedClause}`).get(id);
    return row ? this.mapRow(row) : null;
  }

  public async getPhotoByUploadId(userId: string, uploadId: string): Promise<PhotoDbRecord | null> {
    const db = getDatabase();
    const row = db
      .prepare('SELECT * FROM photos WHERE user_id = ? AND upload_id = ? AND deleted_at IS NULL')
      .get(userId, uploadId);
    return row ? this.mapRow(row) : null;
  }

  public async listPhotosByUser(
    userId: string,
    filters: PhotoFilterOptions
  ): Promise<{ items: PhotoDbRecord[]; total: number }> {
    const db = getDatabase();
    const joins: string[] = [];
    const conditions: string[] = ['p.user_id = ?', 'p.deleted_at IS NULL'];
    const params: any[] = [userId];

    if (filters.albumId) {
      joins.push(
        'INNER JOIN album_photos ap ON ap.photo_id = p.id INNER JOIN albums a ON a.id = ap.album_id'
      );
      conditions.push('ap.album_id = ?', 'a.user_id = ?', 'a.deleted_at IS NULL');
      params.push(filters.albumId, userId);
    }

    if (filters.filmProfileId) {
      conditions.push('p.film_profile_id = ?');
      params.push(filters.filmProfileId);
    }

    if (typeof filters.favorite === 'boolean') {
      conditions.push('p.is_favorite = ?');
      params.push(filters.favorite ? 1 : 0);
    }

    if (filters.q && filters.q.trim().length > 0) {
      const pattern = `%${escapeLike(filters.q.trim().toLowerCase())}%`;
      conditions.push(
        "(LOWER(p.film_profile_id) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(p.exif_json, '')) LIKE ? ESCAPE '\\' OR LOWER(p.edit_recipe_json) LIKE ? ESCAPE '\\')"
      );
      params.push(pattern, pattern, pattern);
    }

    const joinSql = joins.join(' ');
    const whereSql = conditions.join(' AND ');
    const orderSql = filters.sort === 'oldest' ? 'p.created_at ASC, p.id ASC' : 'p.created_at DESC, p.id DESC';
    const offset = (filters.page - 1) * filters.limit;

    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM photos p ${joinSql} WHERE ${whereSql}`)
      .get(...params) as { total: number | bigint } | undefined;
    const total = Number(countRow?.total ?? 0);

    const rows = db
      .prepare(`SELECT p.* FROM photos p ${joinSql} WHERE ${whereSql} ORDER BY ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, filters.limit, offset);

    return {
      items: rows.map((r) => this.mapRow(r)),
      total,
    };
  }

  public updatePhotoOptimistic(params: {
    id: string;
    userId: string;
    baseVersion: number;
    editRecipeJson?: string;
    exifJson?: string | null;
    isFavorite?: boolean;
    filmProfileId?: string;
    updatedAt: number;
  }): PhotoOptimisticUpdateOutcome {
    return runInTransaction((db) => {
      const existing = db
        .prepare('SELECT * FROM photos WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(params.id, params.userId);
      if (!existing) {
        return { status: 'NOT_FOUND' };
      }

      const current = this.mapRow(existing);
      if (current.version !== params.baseVersion) {
        return { status: 'CONFLICT', serverRecord: current };
      }

      const nextRecipeJson = params.editRecipeJson ?? current.editRecipeJson;
      const nextExifJson = params.exifJson !== undefined ? params.exifJson : current.exifJson;
      const nextFavorite = params.isFavorite !== undefined ? params.isFavorite : current.isFavorite;
      const nextProfileId = params.filmProfileId ?? current.filmProfileId;
      const nextVersion = current.version + 1;

      db.prepare(`
        UPDATE photos
        SET edit_recipe_json = ?, exif_json = ?, is_favorite = ?, film_profile_id = ?,
            version = ?, updated_at = ?
        WHERE id = ? AND user_id = ? AND version = ? AND deleted_at IS NULL
      `).run(
        nextRecipeJson,
        nextExifJson ?? null,
        nextFavorite ? 1 : 0,
        nextProfileId,
        nextVersion,
        params.updatedAt,
        params.id,
        params.userId,
        params.baseVersion
      );

      const updatedRow = db
        .prepare('SELECT * FROM photos WHERE id = ? AND user_id = ?')
        .get(params.id, params.userId);

      return { status: 'UPDATED', record: this.mapRow(updatedRow) };
    });
  }

  public softDeletePhoto(id: string, userId: string, deletedAt: number): PhotoDbRecord | null {
    return runInTransaction((db) => {
      const existing = db
        .prepare('SELECT * FROM photos WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(id, userId);
      if (!existing) return null;

      const mapped = this.mapRow(existing);
      db.prepare(`
        UPDATE photos
        SET deleted_at = ?, updated_at = ?, version = version + 1
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL
      `).run(deletedAt, deletedAt, id, userId);

      db.prepare('DELETE FROM album_photos WHERE photo_id = ?').run(id);

      return mapped;
    });
  }

  public getQuotaUsage(userId: string): { photoCount: number; usedBytes: number } {
    const db = getDatabase();
    const row = db
      .prepare(`
        SELECT
          COUNT(*) as photo_count,
          COALESCE(SUM(
            file_size + CASE
              WHEN original_storage_key != processed_storage_key THEN original_file_size
              ELSE 0
            END
          ), 0) as total_size
        FROM photos
        WHERE user_id = ? AND deleted_at IS NULL
      `)
      .get(userId) as { photo_count: number | bigint; total_size: number | bigint } | undefined;

    return {
      photoCount: Number(row?.photo_count ?? 0),
      usedBytes: Number(row?.total_size ?? 0),
    };
  }

  public getDeltaSince(
    userId: string,
    sinceCursor: number
  ): { updated: PhotoDbRecord[]; deletedIds: string[]; maxUpdatedAt: number } {
    const db = getDatabase();
    const rows = db
      .prepare('SELECT * FROM photos WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC')
      .all(userId, sinceCursor);

    const updated: PhotoDbRecord[] = [];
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

  public async getAllClientPhotoIds(userId: string): Promise<string[]> {
    const db = getDatabase();
    const rows = db
      .prepare('SELECT id FROM photos WHERE user_id = ? AND deleted_at IS NULL')
      .all(userId) as { id: string }[];
    return rows.map((r) => r.id);
  }

  public async getAllRecordedStorageKeys(): Promise<
    {
      id: string;
      originalStorageKey: string;
      processedStorageKey: string;
      thumbnailKey: string;
    }[]
  > {
    const db = getDatabase();
    const rows = db
      .prepare(
        'SELECT id, original_storage_key, processed_storage_key, thumbnail_key FROM photos WHERE deleted_at IS NULL'
      )
      .all() as {
      id: string;
      original_storage_key: string;
      processed_storage_key: string;
      thumbnail_key: string;
    }[];

    return rows.map((r) => ({
      id: r.id,
      originalStorageKey: r.original_storage_key,
      processedStorageKey: r.processed_storage_key,
      thumbnailKey: r.thumbnail_key,
    }));
  }
}

export const photoRepository = new PhotoRepository();
