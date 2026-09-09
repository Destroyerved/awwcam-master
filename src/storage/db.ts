import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { AspectRatio } from '../types/capture';
import { AdjustmentValues } from '../types/filter';

export interface StoredPhotoRecord {
  id: string;
  blob: Blob;
  thumbnailBlob: Blob;
  timestamp: number;
  filterId: string;
  adjustments: AdjustmentValues;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  filename: string;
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
    };
  };
  preferences: {
    key: string;
    value: StoredPreferenceRecord;
  };
}

export const DB_NAME = 'awwcam';
export const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<AwwcamDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<AwwcamDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AwwcamDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // 1. Photos Store
        if (!db.objectStoreNames.contains('photos')) {
          const photoStore = db.createObjectStore('photos', {
            keyPath: 'id',
          });
          photoStore.createIndex('by-timestamp', 'timestamp');
        }

        // 2. Preferences Store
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
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}
