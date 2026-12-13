import { storageService } from './storage.service.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { uploadRepository } from '../repositories/upload.repository.js';
import { logger } from '../utils/logger.js';

export interface OrphanAuditResult {
  totalStorageFiles: number;
  totalDbRecords: number;
  unreferencedFiles: string[];
  missingFiles: {
    photoId: string;
    missingKey: string;
    type: 'original' | 'processed' | 'thumbnail';
  }[];
}

export interface OrphanCleanupResult {
  deletedStorageFiles: string[];
  purgedDbPhotoIds: string[];
  errors: string[];
}

export class MaintenanceService {
  /**
   * Audits storage vs database to detect inconsistencies, orphaned assets, and expired upload chunks.
   */
  public async auditOrphans(): Promise<OrphanAuditResult> {
    const allStorageKeys = await storageService.listKeys();
    const dbRecords = await photoRepository.getAllRecordedStorageKeys();
    const activeChunkKeys = uploadRepository.listActiveChunkKeys();

    const validDbKeys = new Set<string>(activeChunkKeys);
    for (const record of dbRecords) {
      if (record.processedStorageKey) validDbKeys.add(record.processedStorageKey);
      if (record.originalStorageKey) validDbKeys.add(record.originalStorageKey);
      if (record.thumbnailKey) validDbKeys.add(record.thumbnailKey);
    }

    const unreferencedFiles: string[] = [];
    for (const key of allStorageKeys) {
      if (!validDbKeys.has(key)) {
        unreferencedFiles.push(key);
      }
    }

    const missingFiles: OrphanAuditResult['missingFiles'] = [];
    const storageKeysSet = new Set(allStorageKeys);

    for (const record of dbRecords) {
      if (!storageKeysSet.has(record.processedStorageKey)) {
        missingFiles.push({
          photoId: record.id,
          missingKey: record.processedStorageKey,
          type: 'processed',
        });
      }
      if (
        record.originalStorageKey !== record.processedStorageKey &&
        !storageKeysSet.has(record.originalStorageKey)
      ) {
        missingFiles.push({
          photoId: record.id,
          missingKey: record.originalStorageKey,
          type: 'original',
        });
      }
      if (record.thumbnailKey && !storageKeysSet.has(record.thumbnailKey)) {
        missingFiles.push({
          photoId: record.id,
          missingKey: record.thumbnailKey,
          type: 'thumbnail',
        });
      }
    }

    return {
      totalStorageFiles: allStorageKeys.length,
      totalDbRecords: dbRecords.length,
      unreferencedFiles,
      missingFiles,
    };
  }

  public async cleanupOrphans(
    options: { deleteUnreferenced?: boolean; purgeMissingDbRecords?: boolean } = {
      deleteUnreferenced: true,
    }
  ): Promise<OrphanCleanupResult> {
    const audit = await this.auditOrphans();
    const deletedStorageFiles: string[] = [];
    const purgedDbPhotoIds: string[] = [];
    const errors: string[] = [];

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

    if (options.purgeMissingDbRecords) {
      for (const missing of audit.missingFiles) {
        if (missing.type === 'processed') {
          purgedDbPhotoIds.push(missing.photoId);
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
