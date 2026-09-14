import { randomUUID } from 'node:crypto';
import { photoRepository } from '../repositories/photo.repository.js';
import { clientRepository } from '../repositories/client.repository.js';
import { storageService } from './storage.service.js';
import { quotaService } from './quota.service.js';
import { thumbnailService } from './thumbnail.service.js';
import { validateAndInspectImage } from '../utils/imageValidator.js';
import { PhotoRecord, PhotoMetadataDto, CreatePhotoDto, PaginatedPhotosResponse } from '../types/photo.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export class PhotoService {
  private formatMetadata(record: PhotoRecord): PhotoMetadataDto {
    let adjustmentsObj: Record<string, any> | undefined;
    if (record.adjustments) {
      try {
        adjustmentsObj = JSON.parse(record.adjustments);
      } catch {
        adjustmentsObj = undefined;
      }
    }

    return {
      id: record.id,
      clientId: record.clientId,
      uploadId: record.uploadId,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      width: record.width,
      height: record.height,
      aspectRatio: record.aspectRatio,
      mode: record.mode,
      look: record.look,
      palette: record.palette,
      mirrorSelfie: record.mirrorSelfie,
      adjustments: adjustmentsObj,
      captureTimestamp: record.captureTimestamp,
      deviceType: record.deviceType,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      imageUrl: `/api/photos/${record.id}/file`,
      thumbnailUrl: `/api/photos/${record.id}/thumbnail`,
    };
  }

  /**
   * Complete multi-step photo creation transaction with idempotency, atomic quota enforcement,
   * privacy metadata scrubbing, and rollback on failure.
   */
  public async createPhoto(
    clientId: string,
    dto: CreatePhotoDto,
    imageBuffer: Buffer,
    thumbnailBuffer?: Buffer,
    declaredMimeType?: string
  ): Promise<PhotoMetadataDto> {
    if (!imageBuffer || imageBuffer.length === 0) {
      throw AppError.invalidImage('Image buffer is empty.');
    }

    // 1. Ensure client exists in database
    await clientRepository.getOrCreateClient(clientId);

    // 2. Idempotency Check: if uploadId already exists for this client, return existing photo immediately
    const cleanUploadId = dto.uploadId?.trim();
    if (cleanUploadId) {
      const existing = await photoRepository.getPhotoByUploadId(clientId, cleanUploadId);
      if (existing) {
        logger.info(`Idempotency match for client and uploadId, returning existing photo`, {
          clientId,
          uploadId: cleanUploadId,
          photoId: existing.id,
        });
        return this.formatMetadata(existing);
      }
    }

    // 3. Validate & inspect image bytes (magic bytes + format + dimensions + decompression bomb bounds)
    const inspected = await validateAndInspectImage(imageBuffer, declaredMimeType);

    // 4. Pre-check quota limits before writing files
    const estimatedTotalBytes = imageBuffer.length + (thumbnailBuffer?.length ?? 100 * 1024);
    await quotaService.checkQuota(clientId, estimatedTotalBytes);
    const quotaStats = await quotaService.getStats(clientId);

    // 5. Generate photo ID and timestamps
    const photoId = dto.id && dto.id.trim() ? dto.id.trim() : randomUUID();
    const now = Date.now();
    const createdAt = dto.createdAt ?? now;

    let storageKey: string | null = null;
    let thumbnailKey: string | null = null;

    try {
      // 6. Store original file in storage
      storageKey = await storageService.savePhoto(
        clientId,
        photoId,
        imageBuffer,
        inspected.mimeType,
        inspected.extension
      );

      // 7. Generate & store thumbnail (non-destructive to original)
      const finalThumbBuffer = await thumbnailService.ensureThumbnail(
        imageBuffer,
        thumbnailBuffer,
        inspected.format
      );

      thumbnailKey = await storageService.saveThumbnail(
        clientId,
        photoId,
        finalThumbBuffer,
        inspected.mimeType,
        inspected.extension
      );

      // 8. Save metadata record to database atomically with quota check under lock
      const record: PhotoRecord = {
        id: photoId,
        clientId,
        uploadId: cleanUploadId,
        storageKey,
        thumbnailKey,
        mimeType: inspected.mimeType,
        fileSize: imageBuffer.length,
        width: dto.width && dto.width > 0 ? dto.width : inspected.width,
        height: dto.height && dto.height > 0 ? dto.height : inspected.height,
        aspectRatio: dto.aspectRatio || inspected.aspectRatio,
        mode: dto.mode || 'none',
        look: dto.look || 'classic',
        palette: dto.palette || 'none',
        mirrorSelfie: Boolean(dto.mirrorSelfie),
        adjustments: dto.adjustments ? JSON.stringify(dto.adjustments) : undefined,
        captureTimestamp: dto.captureTimestamp,
        deviceType: dto.deviceType,
        createdAt,
        updatedAt: now,
        syncStatus: 'synced',
      };

      const saved = await photoRepository.createPhotoWithQuotaCheck(
        record,
        quotaStats.maxPhotos,
        quotaStats.maxStorageBytes
      );

      logger.info('Photo upload succeeded', {
        clientId,
        photoId,
        size: imageBuffer.length,
        format: inspected.format,
      });

      return this.formatMetadata(saved);
    } catch (err) {
      // Rollback on partial failure: delete stored artifacts to prevent orphaned files
      logger.warn(`Photo upload failed, rolling back storage artifacts`, {
        clientId,
        photoId,
        error: err instanceof Error ? err.message : String(err),
      });

      if (storageKey) {
        try {
          await storageService.deleteObject(storageKey);
        } catch (delErr) {
          logger.error(`Failed to clean up original during rollback`, {
            storageKey,
            error: delErr instanceof Error ? delErr.message : String(delErr),
          });
        }
      }
      if (thumbnailKey) {
        try {
          await storageService.deleteObject(thumbnailKey);
        } catch (delErr) {
          logger.error(`Failed to clean up thumbnail during rollback`, {
            thumbnailKey,
            error: delErr instanceof Error ? delErr.message : String(delErr),
          });
        }
      }
      throw err;
    }
  }

  public async getPhoto(clientId: string, photoId: string): Promise<PhotoMetadataDto> {
    const record = await photoRepository.getPhotoById(photoId, clientId);
    if (!record) {
      throw AppError.photoNotFound();
    }
    return this.formatMetadata(record);
  }

  public async getPhotoImage(
    clientId: string,
    photoId: string
  ): Promise<{ data: Buffer; mimeType: string }> {
    const record = await photoRepository.getPhotoById(photoId, clientId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    const obj = await storageService.getObject(record.storageKey);
    if (!obj) {
      throw AppError.photoNotFound('Photo image file missing from storage.');
    }

    return { data: obj.data, mimeType: record.mimeType || obj.mimeType };
  }

  public async getPhotoThumbnail(
    clientId: string,
    photoId: string
  ): Promise<{ data: Buffer; mimeType: string }> {
    const record = await photoRepository.getPhotoById(photoId, clientId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    const obj = await storageService.getObject(record.thumbnailKey);
    if (!obj) {
      // Fall back to main image if thumbnail is missing
      return this.getPhotoImage(clientId, photoId);
    }

    return { data: obj.data, mimeType: record.mimeType || obj.mimeType };
  }

  public async listPhotos(
    clientId: string,
    page = 1,
    limit = 20
  ): Promise<PaginatedPhotosResponse> {
    await clientRepository.getOrCreateClient(clientId);
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const offset = (safePage - 1) * safeLimit;

    const { items, total } = await photoRepository.listPhotosByClient(clientId, safeLimit, offset);

    return {
      items: items.map((r) => this.formatMetadata(r)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  public async deletePhoto(clientId: string, photoId: string): Promise<boolean> {
    const record = await photoRepository.getPhotoById(photoId, clientId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    // Delete files from storage safely (ignore missing file errors)
    try {
      await storageService.deleteObject(record.storageKey);
    } catch (err) {
      logger.warn(`Warning deleting original file ${record.storageKey}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    try {
      await storageService.deleteObject(record.thumbnailKey);
    } catch (err) {
      logger.warn(`Warning deleting thumbnail file ${record.thumbnailKey}`, {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Delete record from database
    const deleted = await photoRepository.deletePhoto(photoId, clientId);
    logger.info('Photo deleted successfully', { clientId, photoId });
    return deleted;
  }
}

export const photoService = new PhotoService();
