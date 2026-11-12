import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { AspectRatio } from '../types/capture';
import { AdjustmentValues } from '../types/filter';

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
}

export const DB_NAME = 'awwcam';
export const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<AwwcamDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<AwwcamDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AwwcamDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // 1. Photos Store
        let photoStore;
        if (!db.objectStoreNames.contains('photos')) {
          photoStore = db.createObjectStore('photos', {
            keyPath: 'id',
          });
          photoStore.createIndex('by-timestamp', 'timestamp');
        } else {
          photoStore = db.transaction('photos', 'versionchange').objectStore('photos');
        }

        if (oldVersion < 2 && photoStore) {
          if (!photoStore.indexNames.contains('by-sync-status')) {
            photoStore.createIndex('by-sync-status', 'syncStatus');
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
