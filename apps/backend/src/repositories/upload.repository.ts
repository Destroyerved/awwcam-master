import { getDatabase, runInTransaction } from './db.js';

export type ResumableUploadStatus = 'pending' | 'uploading' | 'completed' | 'expired' | 'failed';

export interface ResumableUploadRecord {
  uploadId: string;
  userId: string;
  deviceId: string | null;
  filename: string;
  mimeType: string;
  totalBytes: number;
  chunkSizeBytes: number;
  totalChunks: number;
  receivedChunks: number[];
  sha256: string | null;
  metadata: Record<string, unknown> | null;
  status: ResumableUploadStatus;
  expiresAt: number;
  createdAt: number;
}

export class UploadRepository {
  private mapRow(row: any): ResumableUploadRecord {
    let receivedChunks: number[] = [];
    try {
      receivedChunks = JSON.parse(row.received_chunks_json);
    } catch {
      receivedChunks = [];
    }

    let metadata: Record<string, unknown> | null = null;
    if (row.metadata_json) {
      try {
        metadata = JSON.parse(row.metadata_json);
      } catch {
        metadata = null;
      }
    }

    return {
      uploadId: row.upload_id,
      userId: row.user_id,
      deviceId: row.device_id ?? null,
      filename: row.filename,
      mimeType: row.mime_type,
      totalBytes: Number(row.total_bytes),
      chunkSizeBytes: Number(row.chunk_size_bytes),
      totalChunks: Number(row.total_chunks),
      receivedChunks,
      sha256: row.sha256 ?? null,
      metadata,
      status: row.status as ResumableUploadStatus,
      expiresAt: Number(row.expires_at),
      createdAt: Number(row.created_at),
    };
  }

  public findByIdAnyOwner(uploadId: string): ResumableUploadRecord | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM resumable_uploads WHERE upload_id = ?').get(uploadId);
    return row ? this.mapRow(row) : null;
  }

  public findById(uploadId: string, userId: string): ResumableUploadRecord | null {
    const db = getDatabase();
    const row = db
      .prepare('SELECT * FROM resumable_uploads WHERE upload_id = ? AND user_id = ?')
      .get(uploadId, userId);
    return row ? this.mapRow(row) : null;
  }

  public create(record: ResumableUploadRecord): ResumableUploadRecord {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO resumable_uploads (
        upload_id, user_id, device_id, filename, mime_type, total_bytes, chunk_size_bytes,
        total_chunks, received_chunks_json, sha256, metadata_json, status, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.uploadId,
      record.userId,
      record.deviceId ?? null,
      record.filename,
      record.mimeType,
      record.totalBytes,
      record.chunkSizeBytes,
      record.totalChunks,
      JSON.stringify(record.receivedChunks),
      record.sha256 ?? null,
      record.metadata ? JSON.stringify(record.metadata) : null,
      record.status,
      record.expiresAt,
      record.createdAt
    );
    return record;
  }

  public recordReceivedChunk(uploadId: string, userId: string, chunkIndex: number): ResumableUploadRecord | null {
    return runInTransaction((db) => {
      const row = db
        .prepare('SELECT * FROM resumable_uploads WHERE upload_id = ? AND user_id = ?')
        .get(uploadId, userId);
      if (!row) return null;

      const current = this.mapRow(row);
      const chunkSet = new Set(current.receivedChunks);
      chunkSet.add(chunkIndex);
      const nextChunks = Array.from(chunkSet).sort((a, b) => a - b);

      db.prepare(`
        UPDATE resumable_uploads
        SET received_chunks_json = ?, status = 'uploading'
        WHERE upload_id = ? AND user_id = ?
      `).run(JSON.stringify(nextChunks), uploadId, userId);

      const updated = db
        .prepare('SELECT * FROM resumable_uploads WHERE upload_id = ? AND user_id = ?')
        .get(uploadId, userId);
      return updated ? this.mapRow(updated) : null;
    });
  }

  public updateStatus(uploadId: string, userId: string, status: ResumableUploadStatus): void {
    const db = getDatabase();
    db.prepare('UPDATE resumable_uploads SET status = ? WHERE upload_id = ? AND user_id = ?').run(
      status,
      uploadId,
      userId
    );
  }

  public listActiveChunkKeys(now = Date.now()): Set<string> {
    const db = getDatabase();
    const rows = db
      .prepare(
        "SELECT upload_id, user_id, received_chunks_json FROM resumable_uploads WHERE status IN ('pending', 'uploading') AND expires_at > ?"
      )
      .all(now) as Array<{ upload_id: string; user_id: string; received_chunks_json: string }>;

    const keys = new Set<string>();
    for (const row of rows) {
      try {
        const chunks = JSON.parse(row.received_chunks_json) as number[];
        for (const idx of chunks) {
          keys.add(`users/${row.user_id}/chunks/${row.upload_id}/${idx}.part`);
        }
      } catch {
        // Ignore malformed
      }
    }
    return keys;
  }
}

export const uploadRepository = new UploadRepository();
