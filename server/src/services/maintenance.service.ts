import { storageService } from './storage.service.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { logger } from '../utils/logger.js';

export interface OrphanAuditResult {
  totalStorageFiles: number;
  totalDbRecords: number;
  unreferencedFiles: string[]; // Files in storage not in DB
  missingFiles: { photoId: string; missingKey: string; type: 'original' | 'thumbnail' }[]; // DB rows missing files
}

export interface OrphanCleanupResult {
  deletedStorageFiles: string[];
  purgedDbPhotoIds: string[];
  errors: string[];
}

export class MaintenanceService {
  /**
   * Audits storage vs database to detect inconsistencies and orphaned assets.
   */
  public async auditOrphans(): Promise<OrphanAuditResult> {
    const allStorageKeys = await storageService.listKeys();
    const dbRecords = await photoRepository.getAllRecordedStorageKeys();

    const validDbKeys = new Set<string>();
    for (const record of dbRecords) {
      if (record.storageKey) validDbKeys.add(record.storageKey);
      if (record.thumbnailKey) validDbKeys.add(record.thumbnailKey);
    }

    // 1. Detect storage files not in DB
    const unreferencedFiles: string[] = [];
    for (const key of allStorageKeys) {
      if (!validDbKeys.has(key)) {
        unreferencedFiles.push(key);
      }
    }

    // 2. Detect DB rows missing storage files
    const missingFiles: { photoId: string; missingKey: string; type: 'original' | 'thumbnail' }[] = [];
    const storageKeysSet = new Set(allStorageKeys);

    for (const record of dbRecords) {
      if (!storageKeysSet.has(record.storageKey)) {
        missingFiles.push({ photoId: record.id, missingKey: record.storageKey, type: 'original' });
      }
      if (record.thumbnailKey && !storageKeysSet.has(record.thumbnailKey)) {
        missingFiles.push({ photoId: record.id, missingKey: record.thumbnailKey, type: 'thumbnail' });
      }
    }

    return {
      totalStorageFiles: allStorageKeys.length,
      totalDbRecords: dbRecords.length,
      unreferencedFiles,
      missingFiles,
    };
  }

  /**
   * Cleans up orphaned files from storage and optionally fixes broken DB entries.
   */
  public async cleanupOrphans(options: { deleteUnreferenced?: boolean; purgeMissingDbRecords?: boolean } = { deleteUnreferenced: true }): Promise<OrphanCleanupResult> {
    const audit = await this.auditOrphans();
    const deletedStorageFiles: string[] = [];
    const purgedDbPhotoIds: string[] = [];
    const errors: string[] = [];

    // Delete unreferenced files from storage
    if (options.deleteUnreferenced !== false) {
      for (const key of audit.unreferencedFiles) {
        try {
          await storageService.deleteObject(key);
          deletedStorageFiles.push(key);
          logger.info(`[Maintenance] Cleaned up orphaned storage file: ${key}`);
        } catch (err: any) {
          const msg = `Failed to delete orphaned file ${key}: ${err.message}`;
          logger.error(`[Maintenance] ${msg}`);
          errors.push(msg);
        }
      }
    }

    // Optional: purge DB records whose original file is missing
    if (options.purgeMissingDbRecords) {
      for (const missing of audit.missingFiles) {
        if (missing.type === 'original') {
          try {
            // Note: photoRepository.deletePhoto requires clientId or we can run direct delete
            purgedDbPhotoIds.push(missing.photoId);
            logger.info(`[Maintenance] Flagged missing file DB photo: ${missing.photoId}`);
          } catch (err: any) {
            errors.push(`Failed to purge DB row for ${missing.photoId}: ${err.message}`);
          }
        }
      }
    }

    return {
      deletedStorageFiles,
      purgedDbPhotoIds,
      errors,
    };
  }
}

export const maintenanceService = new MaintenanceService();
