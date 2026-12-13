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

    // Enable WAL mode for better concurrency and foreign keys if file-based
    if (dbPath !== ':memory:') {
      sqlite.exec('PRAGMA journal_mode = WAL;');
    }
    sqlite.exec('PRAGMA foreign_keys = ON;');

    // 1. Create Clients Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);

    // 2. Create Photos Table
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS photos (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        upload_id TEXT,
        storage_key TEXT NOT NULL,
        thumbnail_key TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        aspect_ratio TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'none',
        look TEXT NOT NULL DEFAULT 'classic',
        palette TEXT NOT NULL DEFAULT 'none',
        mirror_selfie INTEGER NOT NULL DEFAULT 0,
        adjustments TEXT,
        capture_timestamp INTEGER,
        device_type TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'synced',
        FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
      );
    `);

    // Migration helper for new columns
    try {
      sqlite.exec(`ALTER TABLE photos ADD COLUMN upload_id TEXT;`);
    } catch {
      // Column already exists
    }
    try {
      sqlite.exec(`ALTER TABLE photos ADD COLUMN capture_timestamp INTEGER;`);
    } catch {
      // Column already exists
    }
    try {
      sqlite.exec(`ALTER TABLE photos ADD COLUMN device_type TEXT;`);
    } catch {
      // Column already exists
    }

    // 3. Create Performance & Idempotency Indexes
    sqlite.exec(`
      CREATE INDEX IF NOT EXISTS idx_photos_client_created ON photos(client_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_photos_client_id ON photos(client_id, id);
      CREATE INDEX IF NOT EXISTS idx_photos_created_at ON photos(created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_photos_client_upload ON photos(client_id, upload_id) WHERE upload_id IS NOT NULL;
    `);

    logger.info(`[DB] Database initialized successfully at ${dbPath}`);
    dbInstance = sqlite;
    return sqlite;
  } catch (err) {
    logger.error('[DB] Failed to initialize database', { error: err instanceof Error ? err.message : String(err) });
    throw AppError.databaseError(`Failed to initialize database: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function getDatabase(): IDatabase {
  if (!dbInstance) {
    dbInstance = initDatabase();
  }
  return dbInstance;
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
