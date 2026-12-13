import { getDatabase } from './db.js';
import type { UserDbRecord } from '../types/auth.js';
import type { UserProfile } from '@awwcam/shared-types';
import { AppError } from '../utils/errors.js';

export class UserRepository {
  private mapRow(row: any): UserDbRecord {
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      storageQuotaBytes: Number(row.storage_quota_bytes),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  public toUserProfile(user: UserDbRecord): UserProfile {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      storageQuotaBytes: user.storageQuotaBytes,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  public createUser(user: UserDbRecord): UserDbRecord {
    const db = getDatabase();
    try {
      db.prepare(`
        INSERT INTO users (id, email, password_hash, display_name, storage_quota_bytes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email.toLowerCase(),
        user.passwordHash,
        user.displayName,
        user.storageQuotaBytes,
        user.createdAt,
        user.updatedAt
      );
      return user;
    } catch (err: any) {
      if (String(err?.message || '').includes('UNIQUE')) {
        throw AppError.conflict('An account with this email already exists.');
      }
      throw AppError.databaseError(`Failed to create user: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  public findById(id: string): UserDbRecord | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return row ? this.mapRow(row) : null;
  }

  public findByEmail(email: string): UserDbRecord | null {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    return row ? this.mapRow(row) : null;
  }
}

export const userRepository = new UserRepository();
