import { getDB } from './db';
import { AspectRatio, OutputResolution } from '../types/capture';
import type { GuideId } from '../types/frame';
import { CustomPaletteValues } from '../types/filter';
import { getFormatPreset } from '../capture/formatPresets';
import { DEFAULT_FILTER_ID } from '../filters/registry';
import { GUIDES_REGISTRY } from '../frames/frameRegistry';
import {
  DEFAULT_TINT_ID,
  CustomTintValues,
  DEFAULT_CUSTOM_TINT,
  DEFAULT_PALETTE_ID,
  DEFAULT_CUSTOM_PALETTE,
} from '../filters/tints';
import {
  webPermissionManager,
  type PermissionStateRecord,
} from '../permissions/webPermissionManager';

export interface UserPreferences {
  filter: string;
  /** Last picked camera profile (CCD or film stock). */
  digicam: string;
  tint: string;
  palette: string;
  toneMode: 'tint' | 'palette';
  tintIntensity: number;
  paletteStrength: number;
  customTint: CustomTintValues;
  customPalette: CustomPaletteValues;
  aspectRatio: AspectRatio;
  sound: boolean;
  mirrorSelfies: boolean;
  hasSeenFirstTimeHint: boolean;
  hasSeenDatamoshHint: boolean;
  skipLanding: boolean;
  terminalTheme: 'cyan' | 'orange' | 'amber' | 'red' | 'green';
  terminalAccent: 'cyan' | 'amber' | 'red' | 'green';
  /** Photo quality picked in settings */
  outputResolution?: OutputResolution;
  /** Viewfinder composition guide (the settings Grid switch uses 'rule_of_thirds') */
  guide?: GuideId;
  /** Date on photos and videos, once switched on or off by hand */
  dateStamp?: boolean | null;
  /** Whether cameras that print on paper do so */
  cameraPaper?: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  filter: DEFAULT_FILTER_ID,
  digicam: 'ccd-03',
  tint: DEFAULT_TINT_ID,
  palette: DEFAULT_PALETTE_ID,
  toneMode: 'tint',
  tintIntensity: 1.0,
  paletteStrength: 1.0,
  customTint: { ...DEFAULT_CUSTOM_TINT },
  customPalette: { ...DEFAULT_CUSTOM_PALETTE },
  aspectRatio: '4:3',
  sound: false,
  mirrorSelfies: true,
  hasSeenFirstTimeHint: false,
  hasSeenDatamoshHint: false,
  skipLanding: false,
  terminalTheme: 'cyan',
  terminalAccent: 'cyan',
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
        customPalette: { ...DEFAULT_CUSTOM_PALETTE },
      };

      for (const rec of records) {
        if (rec.key === 'filter' && typeof rec.value === 'string') {
          result.filter = rec.value;
        } else if (rec.key === 'digicam' && typeof rec.value === 'string') {
          result.digicam = rec.value;
        } else if (rec.key === 'tint' && typeof rec.value === 'string') {
          result.tint = rec.value;
        } else if (rec.key === 'palette' && typeof rec.value === 'string') {
          result.palette = rec.value;
        } else if (
          rec.key === 'toneMode' &&
          (rec.value === 'tint' || rec.value === 'palette')
        ) {
          result.toneMode = rec.value;
        } else if (rec.key === 'tintIntensity' && typeof rec.value === 'number') {
          result.tintIntensity = Math.min(Math.max(rec.value, 0.0), 1.0);
        } else if (rec.key === 'paletteStrength' && typeof rec.value === 'number') {
          result.paletteStrength = Math.min(Math.max(rec.value, 0.0), 1.0);
        } else if (
          rec.key === 'customTint' &&
          typeof rec.value === 'object' &&
          rec.value !== null
        ) {
          const val = rec.value as Partial<CustomTintValues>;
          result.customTint = {
            hue: typeof val.hue === 'number' ? ((val.hue % 360) + 360) % 360 : DEFAULT_CUSTOM_TINT.hue,
            depth: typeof val.depth === 'number' ? Math.min(100, Math.max(0, val.depth)) : DEFAULT_CUSTOM_TINT.depth,
            warmth: typeof val.warmth === 'number' ? Math.min(100, Math.max(0, val.warmth)) : DEFAULT_CUSTOM_TINT.warmth,
          };
        } else if (
          rec.key === 'customPalette' &&
          typeof rec.value === 'object' &&
          rec.value !== null
        ) {
          const val = rec.value as Partial<CustomPaletteValues>;
          result.customPalette = {
            shadow: {
              hue: typeof val.shadow?.hue === 'number' ? ((val.shadow.hue % 360) + 360) % 360 : DEFAULT_CUSTOM_PALETTE.shadow.hue,
              saturation: typeof val.shadow?.saturation === 'number' ? val.shadow.saturation : DEFAULT_CUSTOM_PALETTE.shadow.saturation,
              lightness: typeof val.shadow?.lightness === 'number' ? val.shadow.lightness : DEFAULT_CUSTOM_PALETTE.shadow.lightness,
            },
            midtone: {
              hue: typeof val.midtone?.hue === 'number' ? ((val.midtone.hue % 360) + 360) % 360 : DEFAULT_CUSTOM_PALETTE.midtone.hue,
              saturation: typeof val.midtone?.saturation === 'number' ? val.midtone.saturation : DEFAULT_CUSTOM_PALETTE.midtone.saturation,
              lightness: typeof val.midtone?.lightness === 'number' ? val.midtone.lightness : DEFAULT_CUSTOM_PALETTE.midtone.lightness,
            },
            highlight: {
              hue: typeof val.highlight?.hue === 'number' ? ((val.highlight.hue % 360) + 360) % 360 : DEFAULT_CUSTOM_PALETTE.highlight.hue,
              saturation: typeof val.highlight?.saturation === 'number' ? val.highlight.saturation : DEFAULT_CUSTOM_PALETTE.highlight.saturation,
              lightness: typeof val.highlight?.lightness === 'number' ? val.highlight.lightness : DEFAULT_CUSTOM_PALETTE.highlight.lightness,
            },
          };
        } else if (
          rec.key === 'aspectRatio' &&
          typeof rec.value === 'string' &&
          rec.value !== 'custom' &&
          getFormatPreset(rec.value)
        ) {
          result.aspectRatio = rec.value;
        } else if (rec.key === 'sound' && typeof rec.value === 'boolean') {
          result.sound = rec.value;
        } else if (rec.key === 'mirrorSelfies' && typeof rec.value === 'boolean') {
          result.mirrorSelfies = rec.value;
        } else if (rec.key === 'hasSeenFirstTimeHint' && typeof rec.value === 'boolean') {
          result.hasSeenFirstTimeHint = rec.value;
        } else if (rec.key === 'hasSeenDatamoshHint' && typeof rec.value === 'boolean') {
          result.hasSeenDatamoshHint = rec.value;
        } else if (rec.key === 'skipLanding' && typeof rec.value === 'boolean') {
          result.skipLanding = rec.value;
        } else if (
          rec.key === 'terminalAccent' &&
          (rec.value === 'cyan' || rec.value === 'amber' || rec.value === 'red' || rec.value === 'green')
        ) {
          result.terminalAccent = rec.value;
          result.terminalTheme = rec.value;
        } else if (
          rec.key === 'terminalTheme' &&
          (rec.value === 'cyan' || rec.value === 'orange' || rec.value === 'amber' || rec.value === 'red' || rec.value === 'green')
        ) {
          result.terminalTheme = rec.value;
          result.terminalAccent = rec.value === 'orange' ? 'amber' : rec.value;
        } else if (
          rec.key === 'outputResolution' &&
          (rec.value === 'standard' || rec.value === 'high' || rec.value === 'maximum')
        ) {
          result.outputResolution = rec.value;
        } else if (rec.key === 'guide' && GUIDES_REGISTRY.some((guide) => guide.id === rec.value)) {
          result.guide = rec.value as GuideId;
        } else if (rec.key === 'dateStamp' && typeof rec.value === 'boolean') {
          result.dateStamp = rec.value;
        } else if (rec.key === 'cameraPaper' && typeof rec.value === 'boolean') {
          result.cameraPaper = rec.value;
        }
      }

      return result;
    } catch (err) {
      console.warn('[preferencesRepository] Failed to read preferences from IDB, using defaults:', err);
      return {
        ...DEFAULT_PREFERENCES,
        customTint: { ...DEFAULT_CUSTOM_TINT },
        customPalette: { ...DEFAULT_CUSTOM_PALETTE },
      };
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

  async getFavoriteProfiles(): Promise<string[]> {
    try {
      const db = await getDB();
      const rec = await db.get('preferences', 'favoriteProfiles');
      return Array.isArray(rec?.value) ? (rec.value as string[]) : [];
    } catch {
      return [];
    }
  },

  async saveFavoriteProfiles(ids: string[]): Promise<void> {
    try {
      const db = await getDB();
      await db.put('preferences', { key: 'favoriteProfiles', value: ids });
    } catch {
      // Ignore
    }
  },

  async getPermissionState(): Promise<PermissionStateRecord | null> {
    try {
      const db = await getDB();
      const rec = await db.get('preferences', 'permissionState');
      return rec?.value ? (rec.value as PermissionStateRecord) : null;
    } catch {
      return null;
    }
  },

  async savePermissionState(record: PermissionStateRecord): Promise<void> {
    try {
      const db = await getDB();
      await db.put('preferences', { key: 'permissionState', value: record });
    } catch {
      // Ignore
    }
  },

  async getSyncCursor(): Promise<number> {
    try {
      const db = await getDB();
      const rec = await db.get('preferences', 'syncCursor');
      return typeof rec?.value === 'number' ? rec.value : 0;
    } catch {
      return 0;
    }
  },

  async saveSyncCursor(cursor: number): Promise<void> {
    try {
      const db = await getDB();
      await db.put('preferences', { key: 'syncCursor', value: cursor });
    } catch {
      // Ignore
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
    webPermissionManager.reset();
  },
};
