import { getDatabase } from './db.js';
import { PhotoRecord } from '../types/photo.js';
import { AppError } from '../utils/errors.js';

export class PhotoRepository {
  private mapRow(row: any): PhotoRecord {
    return {
      id: row.id,
      clientId: row.client_id,
      uploadId: row.upload_id || undefined,
      storageKey: row.storage_key,
      thumbnailKey: row.thumbnail_key,
      mimeType: row.mime_type,
      fileSize: Number(row.file_size),
      width: Number(row.width),
      height: Number(row.height),
      aspectRatio: row.aspect_ratio,
      mode: row.mode,
      look: row.look,
      palette: row.palette,
      mirrorSelfie: Boolean(row.mirror_selfie),
      adjustments: row.adjustments || undefined,
      captureTimestamp: row.capture_timestamp ? Number(row.capture_timestamp) : undefined,
      deviceType: row.device_type || undefined,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      syncStatus: row.sync_status || 'synced',
    };
  }

  public async createPhoto(photo: PhotoRecord): Promise<PhotoRecord> {
    const db = getDatabase();
    try {
      const stmt = db.prepare(`
        INSERT INTO photos (
          id, client_id, upload_id, storage_key, thumbnail_key, mime_type, file_size,
          width, height, aspect_ratio, mode, look, palette,
          mirror_selfie, adjustments, capture_timestamp, device_type, created_at, updated_at, sync_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        photo.id,
        photo.clientId,
        photo.uploadId ?? null,
        photo.storageKey,
        photo.thumbnailKey,
        photo.mimeType,
        photo.fileSize,
        photo.width,
        photo.height,
        photo.aspectRatio,
        photo.mode,
        photo.look,
        photo.palette,
        photo.mirrorSelfie ? 1 : 0,
        photo.adjustments ?? null,
        photo.captureTimestamp ?? null,
        photo.deviceType ?? null,
        photo.createdAt,
        photo.updatedAt,
        photo.syncStatus
      );

      return photo;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw AppError.databaseError(`Failed to save photo record: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Atomic check-and-insert using SQLite transaction locking (BEGIN IMMEDIATE)
   * to guarantee race-condition-proof quota enforcement under concurrent uploads.
   */
  public async createPhotoWithQuotaCheck(
    photo: PhotoRecord,
    maxPhotos: number,
    maxStorageBytes: number
  ): Promise<PhotoRecord> {
    const db = getDatabase();
    try {
      db.exec('BEGIN IMMEDIATE;');

      const statsStmt = db.prepare(`
        SELECT COUNT(*) as photo_count, COALESCE(SUM(file_size), 0) as total_size
        FROM photos
        WHERE client_id = ?
      `);
      const row = statsStmt.get(photo.clientId) as { photo_count: number | bigint; total_size: number | bigint } | undefined;
      const currentCount = Number(row?.photo_count ?? 0);
      const currentBytes = Number(row?.total_size ?? 0);

      if (currentCount >= maxPhotos) {
        db.exec('ROLLBACK;');
        throw AppError.quotaExceeded(`Client has reached maximum photo limit (${maxPhotos} photos).`);
      }

      if (currentBytes + photo.fileSize > maxStorageBytes) {
        db.exec('ROLLBACK;');
        const maxMb = Math.round(maxStorageBytes / (1024 * 1024));
        throw AppError.quotaExceeded(`Client storage quota exceeded (${maxMb} MB maximum).`);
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
      throw AppError.databaseError(`Failed to save photo record: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Retrieves a photo by ID. If clientId is provided, strictly enforces ownership.
   */
  public async getPhotoById(id: string, clientId?: string): Promise<PhotoRecord | null> {
    const db = getDatabase();
    try {
      if (clientId) {
        const stmt = db.prepare('SELECT * FROM photos WHERE id = ? AND client_id = ?');
        const row = stmt.get(id, clientId);
        if (!row) return null;
        return this.mapRow(row);
      } else {
        const stmt = db.prepare('SELECT * FROM photos WHERE id = ?');
        const row = stmt.get(id);
        if (!row) return null;
        return this.mapRow(row);
      }
    } catch (err) {
      throw AppError.databaseError(`Failed to get photo: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Retrieves a photo by client-generated uploadId for idempotency protection.
   */
  public async getPhotoByUploadId(clientId: string, uploadId: string): Promise<PhotoRecord | null> {
    const db = getDatabase();
    try {
      const stmt = db.prepare('SELECT * FROM photos WHERE client_id = ? AND upload_id = ?');
      const row = stmt.get(clientId, uploadId);
      if (!row) return null;
      return this.mapRow(row);
    } catch (err) {
      throw AppError.databaseError(`Failed to get photo by uploadId: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Lists photos belonging to a client in reverse chronological order with pagination.
   */
  public async listPhotosByClient(
    clientId: string,
    limit = 20,
    offset = 0
  ): Promise<{ items: PhotoRecord[]; total: number }> {
    const db = getDatabase();
    try {
      const countStmt = db.prepare('SELECT COUNT(*) as total FROM photos WHERE client_id = ?');
      const countRow = countStmt.get(clientId) as { total: number | bigint } | undefined;
      const total = Number(countRow?.total ?? 0);

      const queryStmt = db.prepare(`
        SELECT * FROM photos
        WHERE client_id = ?
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `);
      const rows = queryStmt.all(clientId, limit, offset);
      const items = rows.map((r) => this.mapRow(r));

      return { items, total };
    } catch (err) {
      throw AppError.databaseError(`Failed to list client photos: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Deletes a photo record strictly checking ownership.
   */
  public async deletePhoto(id: string, clientId: string): Promise<boolean> {
    const db = getDatabase();
    try {
      const stmt = db.prepare('DELETE FROM photos WHERE id = ? AND client_id = ?');
      const res = stmt.run(id, clientId);
      return Number(res.changes) > 0;
    } catch (err) {
      throw AppError.databaseError(`Failed to delete photo record: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Gets all photo IDs for a client to compute sync differences.
   */
  public async getAllClientPhotoIds(clientId: string): Promise<string[]> {
    const db = getDatabase();
    try {
      const stmt = db.prepare('SELECT id FROM photos WHERE client_id = ?');
      const rows = stmt.all(clientId) as { id: string }[];
      return rows.map((r) => r.id);
    } catch (err) {
      throw AppError.databaseError(`Failed to get client photo IDs: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Returns all storage keys (photos + thumbnails) recorded in the database (for orphan audits).
   */
  public async getAllRecordedStorageKeys(): Promise<{ storageKey: string; thumbnailKey: string; id: string }[]> {
    const db = getDatabase();
    try {
      const stmt = db.prepare('SELECT id, storage_key, thumbnail_key FROM photos');
      const rows = stmt.all() as { id: string; storage_key: string; thumbnail_key: string }[];
      return rows.map((r) => ({
        id: r.id,
        storageKey: r.storage_key,
        thumbnailKey: r.thumbnail_key,
      }));
    } catch (err) {
      throw AppError.databaseError(`Failed to retrieve storage keys: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

export const photoRepository = new PhotoRepository();
