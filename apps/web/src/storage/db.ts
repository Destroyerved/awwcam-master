import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { EditRecipe, ExifMetadata } from '@awwcam/shared-types';
import { AspectRatio } from '../types/capture';
import { AdjustmentValues } from '../types/filter';
import type { DigicamProfile } from '../digicams/types';

export type LocalPhotoSyncStatus =
  | 'LOCAL'
  | 'UPLOADING'
  | 'SYNCED'
  | 'FAILED'
  | 'DELETING'
  | 'DELETED';

export interface StoredPhotoRecord {
  id: string; // Local unique ID
  uploadId?: string; // Persistent client idempotency key
  serverId?: string; // Server canonical photo ID once synced
  blob: Blob;
  thumbnailBlob: Blob;
  rawBlob?: Blob; // Pristine unedited capture source
  timestamp: number;
  syncStatus: LocalPhotoSyncStatus;
  filterId: string;
  adjustments: AdjustmentValues;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  filename: string;
  lastSyncAttempt?: number;
  retryCount?: number;
  syncError?: string;

  // Extended photographic & format metadata (human-readable, no raw internal IDs)
  aspectRatioLabel?: string;
  frameStyle?: string;
  grainPreset?: string;
  grainDensity?: number;
  digicamProfile?: string;
  photoMode?: string;
  filterName?: string;

  // Color Treatment metadata
  colorTreatmentType?: 'none' | 'monochrome' | 'duotone';
  monochromeColor?: string;
  monochromeStrength?: number;
  duotoneShadowColor?: string;
  duotoneHighlightColor?: string;
  duotoneStrength?: number;
  duotoneMidpoint?: number;

  // IndexedDB v3 studio & darkroom extensions
  filmProfileId?: string;
  isFavorite?: boolean;
  albumIds?: string[];
  editRecipe?: EditRecipe;
  exifMetadata?: ExifMetadata;
  version?: number;
}

export interface StoredAlbumRecord {
  id: string;
  serverId?: string;
  name: string;
  description?: string;
  coverPhotoId?: string;
  photoIds: string[];
  createdAt: number;
  updatedAt: number;
  version: number;
}

export interface StoredCustomProfileRecord {
  id: string;
  name: string;
  code: string;
  baseProfileId: string;
  category: string;
  description: string;
  profile: DigicamProfile;
  createdAt: number;
  updatedAt: number;
}

export interface StoredEditRecipeRecord {
  photoId: string;
  editRecipe: EditRecipe;
  updatedAt: number;
}

export interface SyncQueueItem {
  id: string; // Queue record ID (e.g. `queue_${localId}_${op}`)
  localId: string; // Target local photo ID
  serverId?: string; // Target server photo ID (used for delete sync)
  operation: 'upload' | 'delete';
  retryCount: number;
  nextRetryAt: number;
  createdAt: number;
  error?: string;
}

export interface StoredPreferenceRecord {
  key: string;
  value: any;
}

export interface AwwcamDBSchema extends DBSchema {
  photos: {
    key: string;
    value: StoredPhotoRecord;
    indexes: {
      'by-timestamp': number;
      'by-sync-status': string;
      'by-filmProfileId': string;
    };
  };
  syncQueue: {
    key: string;
    value: SyncQueueItem;
    indexes: {
      'by-nextRetryAt': number;
      'by-localId': string;
    };
  };
  preferences: {
    key: string;
    value: StoredPreferenceRecord;
  };
  albums: {
    key: string;
    value: StoredAlbumRecord;
    indexes: {
      'by-updatedAt': number;
    };
  };
  customProfiles: {
    key: string;
    value: StoredCustomProfileRecord;
    indexes: {
      'by-updatedAt': number;
    };
  };
  editRecipes: {
    key: string;
    value: StoredEditRecipeRecord;
  };
}

export const DB_NAME = 'awwcam';
export const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<AwwcamDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<AwwcamDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AwwcamDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, transaction) {
        // 1. Photos Store
        let photoStore;
        if (!db.objectStoreNames.contains('photos')) {
          photoStore = db.createObjectStore('photos', {
            keyPath: 'id',
          });
          photoStore.createIndex('by-timestamp', 'timestamp');
        } else {
          photoStore = transaction.objectStore('photos');
        }

        if (oldVersion < 2 && photoStore) {
          if (!photoStore.indexNames.contains('by-sync-status')) {
            photoStore.createIndex('by-sync-status', 'syncStatus');
          }
        }

        if (oldVersion < 3 && photoStore) {
          if (!photoStore.indexNames.contains('by-filmProfileId')) {
            photoStore.createIndex('by-filmProfileId', 'filmProfileId');
          }
        }

        // 2. Sync Queue Store (Version 2)
        if (!db.objectStoreNames.contains('syncQueue')) {
          const queueStore = db.createObjectStore('syncQueue', {
            keyPath: 'id',
          });
          queueStore.createIndex('by-nextRetryAt', 'nextRetryAt');
          queueStore.createIndex('by-localId', 'localId');
        }

        // 3. Preferences Store
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', {
            keyPath: 'key',
          });
        }

        // 4. Albums Store (Version 3)
        if (!db.objectStoreNames.contains('albums')) {
          const albumsStore = db.createObjectStore('albums', {
            keyPath: 'id',
          });
          albumsStore.createIndex('by-updatedAt', 'updatedAt');
        }

        // 5. Custom Film Profiles Store (Version 3)
        if (!db.objectStoreNames.contains('customProfiles')) {
          const customProfilesStore = db.createObjectStore('customProfiles', {
            keyPath: 'id',
          });
          customProfilesStore.createIndex('by-updatedAt', 'updatedAt');
        }

        // 6. Edit Recipes Store (Version 3)
        if (!db.objectStoreNames.contains('editRecipes')) {
          db.createObjectStore('editRecipes', {
            keyPath: 'photoId',
          });
        }
      },
    });
  }
  return dbPromise;
}

export async function closeDB(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // Ignore
    }
    dbPromise = null;
  }
}
