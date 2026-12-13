import { getDatabase, runInTransaction } from './db.js';

export interface CustomFilmProfileRecord {
  id: string;
  userId: string;
  name: string;
  category: string;
  definition: Record<string, unknown>;
  version: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export type FilmProfileUpdateOutcome =
  | { status: 'NOT_FOUND' }
  | { status: 'CONFLICT'; serverRecord: CustomFilmProfileRecord }
  | { status: 'UPDATED'; record: CustomFilmProfileRecord };

export class FilmProfileRepository {
  private mapRow(row: any): CustomFilmProfileRecord {
    let definition: Record<string, unknown> = {};
    try {
      definition = JSON.parse(row.definition_json);
    } catch {
      definition = {};
    }

    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      category: row.category,
      definition,
      version: Number(row.version),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      deletedAt: row.deleted_at !== null && row.deleted_at !== undefined ? Number(row.deleted_at) : null,
    };
  }

  public create(record: {
    id: string;
    userId: string;
    name: string;
    category: string;
    definition: Record<string, unknown>;
    createdAt: number;
  }): CustomFilmProfileRecord {
    const db = getDatabase();
    db.prepare(`
      INSERT INTO custom_film_profiles (
        id, user_id, name, category, definition_json, version, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, NULL)
    `).run(
      record.id,
      record.userId,
      record.name,
      record.category,
      JSON.stringify(record.definition),
      record.createdAt,
      record.createdAt
    );

    return {
      id: record.id,
      userId: record.userId,
      name: record.name,
      category: record.category,
      definition: record.definition,
      version: 1,
      createdAt: record.createdAt,
      updatedAt: record.createdAt,
      deletedAt: null,
    };
  }

  public listByUser(userId: string): CustomFilmProfileRecord[] {
    const db = getDatabase();
    const rows = db
      .prepare(
        'SELECT * FROM custom_film_profiles WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC'
      )
      .all(userId);
    return rows.map((r) => this.mapRow(r));
  }

  public findById(id: string, userId: string): CustomFilmProfileRecord | null {
    const db = getDatabase();
    const row = db
      .prepare('SELECT * FROM custom_film_profiles WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
      .get(id, userId);
    return row ? this.mapRow(row) : null;
  }

  public updateOptimistic(params: {
    id: string;
    userId: string;
    baseVersion?: number;
    name?: string;
    category?: string;
    definition?: Record<string, unknown>;
    updatedAt: number;
  }): FilmProfileUpdateOutcome {
    return runInTransaction((db) => {
      const existing = db
        .prepare('SELECT * FROM custom_film_profiles WHERE id = ? AND user_id = ? AND deleted_at IS NULL')
        .get(params.id, params.userId);
      if (!existing) {
        return { status: 'NOT_FOUND' };
      }

      const current = this.mapRow(existing);
      if (params.baseVersion !== undefined && current.version !== params.baseVersion) {
        return { status: 'CONFLICT', serverRecord: current };
      }

      const nextName = params.name ?? current.name;
      const nextCategory = params.category ?? current.category;
      const nextDefinition = params.definition ?? current.definition;

      db.prepare(`
        UPDATE custom_film_profiles
        SET name = ?, category = ?, definition_json = ?, version = version + 1, updated_at = ?
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL
      `).run(
        nextName,
        nextCategory,
        JSON.stringify(nextDefinition),
        params.updatedAt,
        params.id,
        params.userId
      );

      const updated = db
        .prepare('SELECT * FROM custom_film_profiles WHERE id = ? AND user_id = ?')
        .get(params.id, params.userId);
      return { status: 'UPDATED', record: this.mapRow(updated) };
    });
  }

  public softDelete(id: string, userId: string, deletedAt: number): boolean {
    const db = getDatabase();
    const res = db
      .prepare(`
        UPDATE custom_film_profiles
        SET deleted_at = ?, updated_at = ?, version = version + 1
        WHERE id = ? AND user_id = ? AND deleted_at IS NULL
      `)
      .run(deletedAt, deletedAt, id, userId);
    return Number(res.changes) > 0;
  }
}

export const filmProfileRepository = new FilmProfileRepository();
