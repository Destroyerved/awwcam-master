import { getDB } from './db';
import { AspectRatio } from '../types/capture';
import { DEFAULT_FILTER_ID } from '../filters/registry';
import {
  DEFAULT_TINT_ID,
  CustomTintValues,
  DEFAULT_CUSTOM_TINT,
} from '../filters/tints';

export interface UserPreferences {
  filter: string;
  tint: string;
  customTint: CustomTintValues;
  aspectRatio: AspectRatio;
  sound: boolean;
  mirrorSelfies: boolean;
  hasSeenFirstTimeHint: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  filter: DEFAULT_FILTER_ID,
  tint: DEFAULT_TINT_ID,
  customTint: { ...DEFAULT_CUSTOM_TINT },
  aspectRatio: '4:3',
  sound: false,
  mirrorSelfies: true,
  hasSeenFirstTimeHint: false,
};

export const preferencesRepository = {
  /**
   * Retrieves all user preferences merged with defaults.
   */
  async getPreferences(): Promise<UserPreferences> {
    try {
      const db = await getDB();
      const records = await db.getAll('preferences');

      const result: UserPreferences = {
        ...DEFAULT_PREFERENCES,
        customTint: { ...DEFAULT_CUSTOM_TINT },
      };

      for (const rec of records) {
        if (rec.key === 'filter' && typeof rec.value === 'string') {
          result.filter = rec.value;
        } else if (rec.key === 'tint' && typeof rec.value === 'string') {
          result.tint = rec.value;
        } else if (
          rec.key === 'customTint' &&
          rec.value &&
          typeof rec.value === 'object'
        ) {
          const val = rec.value as Partial<CustomTintValues>;
          result.customTint = {
            hue: typeof val.hue === 'number' ? val.hue : DEFAULT_CUSTOM_TINT.hue,
            depth: typeof val.depth === 'number' ? val.depth : DEFAULT_CUSTOM_TINT.depth,
            warmth: typeof val.warmth === 'number' ? val.warmth : DEFAULT_CUSTOM_TINT.warmth,
          };
        } else if (
          rec.key === 'aspectRatio' &&
          (rec.value === '1:1' || rec.value === '4:3' || rec.value === '3:2' || rec.value === '16:9')
        ) {
          result.aspectRatio = rec.value;
        } else if (rec.key === 'sound' && typeof rec.value === 'boolean') {
          result.sound = rec.value;
        } else if (rec.key === 'mirrorSelfies' && typeof rec.value === 'boolean') {
          result.mirrorSelfies = rec.value;
        } else if (rec.key === 'hasSeenFirstTimeHint' && typeof rec.value === 'boolean') {
          result.hasSeenFirstTimeHint = rec.value;
        }
      }

      return result;
    } catch (err) {
      console.warn('[preferencesRepository] Failed to read preferences from IDB, using defaults:', err);
      return { ...DEFAULT_PREFERENCES, customTint: { ...DEFAULT_CUSTOM_TINT } };
    }
  },

  /**
   * Retrieves a single preference value with fallback to default.
   */
  async getPreference<K extends keyof UserPreferences>(key: K): Promise<UserPreferences[K]> {
    try {
      const db = await getDB();
      const record = await db.get('preferences', key);
      if (record && record.value !== undefined) {
        return record.value as UserPreferences[K];
      }
    } catch (err) {
      console.warn(`[preferencesRepository] Failed to read preference ${key}:`, err);
    }
    return DEFAULT_PREFERENCES[key];
  },

  /**
   * Saves a single preference value to IndexedDB.
   */
  async savePreference<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]): Promise<void> {
    try {
      const db = await getDB();
      await db.put('preferences', { key, value });
    } catch (err) {
      console.error(`[preferencesRepository] Failed to save preference ${key}:`, err);
    }
  },

  /**
   * Saves multiple preferences in a single transaction.
   */
  async savePreferences(prefs: Partial<UserPreferences>): Promise<void> {
    try {
      const db = await getDB();
      const tx = db.transaction('preferences', 'readwrite');
      const store = tx.objectStore('preferences');

      for (const [key, value] of Object.entries(prefs)) {
        if (value !== undefined) {
          await store.put({ key, value });
        }
      }

      await tx.done;
    } catch (err) {
      console.error('[preferencesRepository] Failed to save preferences batch:', err);
    }
  },

  /**
   * Clears all stored preferences.
   */
  async clearPreferences(): Promise<void> {
    try {
      const db = await getDB();
      await db.clear('preferences');
    } catch (err) {
      console.error('[preferencesRepository] Failed to clear preferences:', err);
    }
  },
};
