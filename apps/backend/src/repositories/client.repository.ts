import { getDatabase } from './db.js';
import { ClientRecord, ClientQuotaStats } from '../types/client.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export class ClientRepository {
  public async getClient(clientId: string): Promise<ClientRecord | null> {
    const db = getDatabase();
    try {
      const stmt = db.prepare('SELECT id, created_at, updated_at FROM clients WHERE id = ?');
      const row = stmt.get(clientId) as { id: string; created_at: number; updated_at: number } | undefined;
      if (!row) return null;

      return {
        id: row.id,
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
      };
    } catch (err) {
      throw AppError.databaseError(`Failed to fetch client: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async getOrCreateClient(clientId: string): Promise<ClientRecord> {
    const existing = await this.getClient(clientId);
    if (existing) return existing;

    const db = getDatabase();
    const now = Date.now();

    try {
      const stmt = db.prepare('INSERT OR IGNORE INTO clients (id, created_at, updated_at) VALUES (?, ?, ?)');
      stmt.run(clientId, now, now);

      return (await this.getClient(clientId)) ?? { id: clientId, createdAt: now, updatedAt: now };
    } catch (err) {
      throw AppError.databaseError(`Failed to create client: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public async getClientStats(clientId: string): Promise<ClientQuotaStats> {
    const db = getDatabase();
    try {
      const stmt = db.prepare(`
        SELECT COUNT(*) as photo_count, COALESCE(SUM(file_size), 0) as total_size
        FROM photos
        WHERE client_id = ?
      `);
      const row = stmt.get(clientId) as { photo_count: number | bigint; total_size: number | bigint } | undefined;

      const count = Number(row?.photo_count ?? 0);
      const sizeBytes = Number(row?.total_size ?? 0);

      return {
        clientId,
        photoCount: count,
        maxPhotos: env.MAX_PHOTOS_PER_CLIENT,
        totalStorageBytes: sizeBytes,
        maxStorageBytes: env.MAX_STORAGE_MB_PER_CLIENT * 1024 * 1024,
      };
    } catch (err) {
      throw AppError.databaseError(`Failed to get client stats: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

export const clientRepository = new ClientRepository();
