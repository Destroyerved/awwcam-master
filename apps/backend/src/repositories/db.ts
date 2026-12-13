import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { AppError } from '../utils/errors.js';

export interface IDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: any[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    get(...params: any[]): any;
    all(...params: any[]): any[];
  };
  close(): void;
}

let dbInstance: IDatabase | null = null;

export function initDatabase(dbUrl = env.DATABASE_URL): IDatabase {
  try {
    if (dbInstance) {
      closeDatabase();
    }

    let dbPath = ':memory:';

    if (dbUrl.startsWith('sqlite://')) {
      const parsedPath = dbUrl.replace('sqlite://', '');
      if (parsedPath === ':memory:' || parsedPath === '') {
        dbPath = ':memory:';
      } else {
        dbPath = path.resolve(process.cwd(), parsedPath);
        const dir = path.dirname(dbPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }
    }

    const sqlite = new DatabaseSync(dbPath);

    if (dbPath !== ':memory:') {
      sqlite.exec('PRAGMA journal_mode = WAL;');
    }
    sqlite.exec('PRAGMA foreign_keys = ON;');
    sqlite.exec('PRAGMA busy_timeout = 5000;');

    // Handle migration from legacy v1 schema (which lacked user_id on photos) if present
    const existingPhotosCols = sqlite.prepare('PRAGMA table_info(photos)').all() as Array<{ name: string }>;
    if (existingPhotosCols.length > 0 && !existingPhotosCols.some((c) => c.name === 'user_id')) {
      sqlite.exec('DROP TABLE IF EXISTS photos;');
      sqlite.exec('DROP TABLE IF EXISTS clients;');
    }

    // 1. Users Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        display_name TEXT NOT NULL,
        storage_quota_bytes INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);

    // 2. Devices Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS devices (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_name TEXT NOT NULL,
        platform TEXT NOT NULL,
        model TEXT,
        os_version TEXT,
        app_version TEXT,
        capabilities_json TEXT,
        last_seen_at INTEGER NOT NULL,
        revoked_at INTEGER,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // 3. Refresh Tokens Table (hashes only, rotation family tracking)
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        family_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        replaced_by_id TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
      );
    `);

    // 4. Photos Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS photos (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_id TEXT,
        upload_id TEXT,
        original_storage_key TEXT NOT NULL,
        processed_storage_key TEXT NOT NULL,
        thumbnail_key TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        original_file_size INTEGER NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        aspect_ratio TEXT NOT NULL,
        film_profile_id TEXT NOT NULL,
        edit_recipe_json TEXT NOT NULL,
        exif_json TEXT,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        capture_timestamp INTEGER,
        platform TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        checksum_sha256 TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL
      );
    `);

    // 5. Albums Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS albums (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        cover_photo_id TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // 6. Album Photos Join Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS album_photos (
        album_id TEXT NOT NULL,
        photo_id TEXT NOT NULL,
        added_at INTEGER NOT NULL,
        PRIMARY KEY (album_id, photo_id),
        FOREIGN KEY (album_id) REFERENCES albums(id) ON DELETE CASCADE,
        FOREIGN KEY (photo_id) REFERENCES photos(id) ON DELETE CASCADE
      );
    `);

    // 7. Custom Film Profiles Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS custom_film_profiles (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        definition_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // 8. User Settings Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        settings_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // 9. Resumable Uploads Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS resumable_uploads (
        upload_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        device_id TEXT,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        total_bytes INTEGER NOT NULL,
        chunk_size_bytes INTEGER NOT NULL,
        total_chunks INTEGER NOT NULL,
        received_chunks_json TEXT NOT NULL,
        sha256 TEXT,
        metadata_json TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE SET NULL
      );
    `);

    // 10. Audit Logs Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        device_id TEXT,
        action TEXT NOT NULL,
        resource_type TEXT,
        resource_id TEXT,
        ip_address TEXT,
        metadata_json TEXT,
        created_at INTEGER NOT NULL
      );
    `);

    // Performance & Idempotency Indexes
    sqlite.exec(`
      CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id, last_seen_at DESC);
      CREATE INDEX IF NOT EXISTS idx_refresh_family ON refresh_tokens(family_id);
      CREATE INDEX IF NOT EXISTS idx_refresh_user_device ON refresh_tokens(user_id, device_id);
      CREATE INDEX IF NOT EXISTS idx_photos_user_created ON photos(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_photos_user_updated ON photos(user_id, updated_at ASC);
      CREATE INDEX IF NOT EXISTS idx_photos_user_profile ON photos(user_id, film_profile_id);
      CREATE INDEX IF NOT EXISTS idx_photos_user_fav ON photos(user_id, is_favorite);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_photos_user_upload ON photos(user_id, upload_id)
        WHERE upload_id IS NOT NULL AND deleted_at IS NULL;
      CREATE INDEX IF NOT EXISTS idx_albums_user_updated ON albums(user_id, updated_at ASC);
      CREATE INDEX IF NOT EXISTS idx_custom_profiles_user ON custom_film_profiles(user_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_uploads_user ON resumable_uploads(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_audit_user_created ON audit_logs(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_action_created ON audit_logs(action, created_at DESC);
    `);

    logger.info(`[DB] Database initialized successfully at ${dbPath}`);
    dbInstance = sqlite;
    return sqlite;
  } catch (err) {
    logger.error('[DB] Failed to initialize database', {
      error: err instanceof Error ? err.message : String(err),
    });
    throw AppError.databaseError(
      `Failed to initialize database: ${err instanceof Error ? err.message : String(err)}`
    );
  }
}

export function getDatabase(): IDatabase {
  if (!dbInstance) {
    dbInstance = initDatabase();
  }
  return dbInstance;
}

export function runInTransaction<T>(fn: (db: IDatabase) => T): T {
  const db = getDatabase();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback errors if transaction already closed
    }
    throw err;
  }
}

export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore close error
    }
    dbInstance = null;
  }
}
