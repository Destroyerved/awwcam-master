import {
  UserSettingsSchema,
  type UserSettings,
  type UserSettingsUpdate,
} from '@awwcam/shared-types';
import { getDatabase, runInTransaction } from './db.js';

export type SettingsUpdateOutcome =
  | { status: 'CONFLICT'; serverRecord: UserSettings }
  | { status: 'UPDATED'; settings: UserSettings };

export class SettingsRepository {
  private mapRow(row: any): UserSettings {
    const parsedJson = (() => {
      try {
        return JSON.parse(row.settings_json);
      } catch {
        return {};
      }
    })();

    return UserSettingsSchema.parse({
      ...parsedJson,
      version: Number(row.version),
      updatedAt: Number(row.updated_at),
    });
  }

  public getOrDefault(userId: string): UserSettings {
    const db = getDatabase();
    const row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId);
    if (row) {
      return this.mapRow(row);
    }

    const userRow = db.prepare('SELECT created_at FROM users WHERE id = ?').get(userId) as
      | { created_at: number }
      | undefined;

    return UserSettingsSchema.parse({
      version: 1,
      updatedAt: userRow ? Number(userRow.created_at) : 0,
    });
  }

  public getUpdatedSince(userId: string, sinceCursor: number): UserSettings | null {
    const db = getDatabase();
    const row = db
      .prepare('SELECT * FROM user_settings WHERE user_id = ? AND updated_at > ?')
      .get(userId, sinceCursor);
    if (row) {
      return this.mapRow(row);
    }
    if (sinceCursor === 0) {
      return this.getOrDefault(userId);
    }
    return null;
  }

  public upsertWithMerge(
    userId: string,
    update: UserSettingsUpdate,
    updatedAt: number
  ): SettingsUpdateOutcome {
    return runInTransaction((db) => {
      const existingRow = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId);
      const current = existingRow
        ? this.mapRow(existingRow)
        : UserSettingsSchema.parse({ version: 1, updatedAt: 0 });

      if (update.baseVersion !== undefined && current.version !== update.baseVersion) {
        return { status: 'CONFLICT', serverRecord: current };
      }

      const mergedPerDevice = {
        ...current.perDeviceControlLayouts,
        ...(update.perDeviceControlLayouts ?? {}),
      };
      const mergedPresets = {
        ...current.customControlPresets,
        ...(update.customControlPresets ?? {}),
      };

      const nextVersion = existingRow ? current.version + 1 : 2;
      const nextSettings = UserSettingsSchema.parse({
        defaultFilmProfileId: update.defaultFilmProfileId ?? current.defaultFilmProfileId,
        defaultAspectRatio: update.defaultAspectRatio ?? current.defaultAspectRatio,
        stripGpsOnUpload: update.stripGpsOnUpload ?? current.stripGpsOnUpload,
        saveOriginalCopy: update.saveOriginalCopy ?? current.saveOriginalCopy,
        favoriteProfileIds: update.favoriteProfileIds ?? current.favoriteProfileIds,
        perDeviceControlLayouts: mergedPerDevice,
        customControlPresets: mergedPresets,
        version: nextVersion,
        updatedAt,
      });

      const settingsPayload = JSON.stringify({
        defaultFilmProfileId: nextSettings.defaultFilmProfileId,
        defaultAspectRatio: nextSettings.defaultAspectRatio,
        stripGpsOnUpload: nextSettings.stripGpsOnUpload,
        saveOriginalCopy: nextSettings.saveOriginalCopy,
        favoriteProfileIds: nextSettings.favoriteProfileIds,
        perDeviceControlLayouts: nextSettings.perDeviceControlLayouts,
        customControlPresets: nextSettings.customControlPresets,
      });

      db.prepare(`
        INSERT INTO user_settings (user_id, settings_json, version, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          settings_json = excluded.settings_json,
          version = excluded.version,
          updated_at = excluded.updated_at
      `).run(userId, settingsPayload, nextVersion, updatedAt);

      return { status: 'UPDATED', settings: nextSettings };
    });
  }
}

export const settingsRepository = new SettingsRepository();
