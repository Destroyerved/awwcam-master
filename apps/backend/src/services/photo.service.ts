import { randomUUID } from 'node:crypto';
import {
  EditRecipeSchema,
  type EditRecipe,
  type PhotoUpdateRequest,
  type SharedPhotoMetadata,
} from '@awwcam/shared-types';
import { photoRepository } from '../repositories/photo.repository.js';
import { storageService } from './storage.service.js';
import { quotaService } from './quota.service.js';
import { thumbnailService } from './thumbnail.service.js';
import { auditService } from './audit.service.js';
import { validateAndInspectImage, sanitizeImageBuffer } from '../utils/imageValidator.js';
import { sha256Hex } from '../utils/crypto.js';
import { nowMs } from '../utils/clock.js';
import type {
  CreatePhotoInput,
  PaginatedPhotosResponse,
  PhotoDbRecord,
  PhotoFilterOptions,
} from '../types/photo.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export class PhotoService {
  private buildEditRecipe(dto: CreatePhotoInput, fallbackAspectRatio: string): EditRecipe {
    if (dto.editRecipe) {
      return EditRecipeSchema.parse({
        ...dto.editRecipe,
        filmProfileId: dto.filmProfileId ?? dto.editRecipe.filmProfileId,
        aspectRatio: dto.aspectRatio ?? dto.editRecipe.aspectRatio,
      });
    }

    const legacyAdjustments: Record<string, unknown> = {};
    if (dto.adjustments && typeof dto.adjustments === 'object') {
      Object.assign(legacyAdjustments, dto.adjustments);
    }

    return EditRecipeSchema.parse({
      filmProfileId: dto.filmProfileId ?? dto.look ?? 'ccd-03',
      photoMode: dto.mode ?? 'none',
      paletteId: dto.palette ?? 'none',
      aspectRatio: dto.aspectRatio ?? fallbackAspectRatio,
      mirrorSelfie: Boolean(dto.mirrorSelfie),
      adjustments: legacyAdjustments,
    });
  }

  public async createPhoto(
    userId: string,
    deviceId: string | null,
    dto: CreatePhotoInput,
    processedBuffer: Buffer,
    options?: {
      originalBuffer?: Buffer;
      thumbnailBuffer?: Buffer;
      declaredMimeType?: string;
      declaredOriginalMimeType?: string;
      ipAddress?: string;
    }
  ): Promise<SharedPhotoMetadata> {
    if (!processedBuffer || processedBuffer.length === 0) {
      throw AppError.invalidImage('Image buffer is empty.');
    }

    // 1. Idempotency Check per (userId, uploadId)
    const cleanUploadId = dto.uploadId?.trim();
    if (cleanUploadId) {
      const existing = await photoRepository.getPhotoByUploadId(userId, cleanUploadId);
      if (existing) {
        logger.info('Idempotency match for user and uploadId, returning existing photo', {
          userId,
          uploadId: cleanUploadId,
          photoId: existing.id,
        });
        return photoRepository.toSharedMetadata(existing);
      }
    }

    // 2. Validate & inspect processed image bytes (magic bytes + Sharp + decompression bomb defense)
    const inspectedProcessed = await validateAndInspectImage(
      processedBuffer,
      options?.declaredMimeType
    );

    const hasDistinctOriginal = Boolean(options?.originalBuffer && options.originalBuffer.length > 0);
    const inspectedOriginal = hasDistinctOriginal
      ? await validateAndInspectImage(options!.originalBuffer!, options?.declaredOriginalMimeType)
      : inspectedProcessed;

    // 3. Optional GPS / privacy metadata stripping via sanitizeImageBuffer
    const shouldStripGps = dto.stripGps !== false;
    let finalProcessedBuffer = processedBuffer;
    let finalOriginalBuffer = options?.originalBuffer;
    let finalWidth = dto.width && dto.width > 0 ? dto.width : inspectedProcessed.width;
    let finalHeight = dto.height && dto.height > 0 ? dto.height : inspectedProcessed.height;
    let finalAspectRatio = inspectedProcessed.aspectRatio;

    if (shouldStripGps) {
      finalProcessedBuffer = await sanitizeImageBuffer(processedBuffer, inspectedProcessed.format);
      const sanitizedMeta = await validateAndInspectImage(
        finalProcessedBuffer,
        inspectedProcessed.mimeType
      );
      finalWidth = sanitizedMeta.width;
      finalHeight = sanitizedMeta.height;
      finalAspectRatio = sanitizedMeta.aspectRatio;

      if (hasDistinctOriginal && finalOriginalBuffer) {
        finalOriginalBuffer = await sanitizeImageBuffer(
          finalOriginalBuffer,
          inspectedOriginal.format
        );
      }
    } else if (dto.checksumSha256) {
      const actualHash = sha256Hex(finalProcessedBuffer);
      if (actualHash !== dto.checksumSha256.toLowerCase()) {
        throw AppError.invalidRequest('Uploaded photo checksumSha256 does not match image bytes.');
      }
    }

    const checksumSha256 = sha256Hex(finalProcessedBuffer);
    const processedFileSize = finalProcessedBuffer.length;
    const originalFileSize =
      hasDistinctOriginal && finalOriginalBuffer ? finalOriginalBuffer.length : processedFileSize;

    // 4. Pre-check user quota before writing storage artifacts
    const estimatedBytes =
      processedFileSize + (hasDistinctOriginal ? originalFileSize : 0);
    await quotaService.checkQuota(userId, estimatedBytes);
    const quotaStats = await quotaService.getStats(userId);

    // 5. Prepare identifiers, recipe, and exif
    const photoId = dto.id && dto.id.trim() ? dto.id.trim() : randomUUID();
    const serverNow = nowMs();
    const createdAt = dto.createdAt ?? serverNow;
    const updatedAt = serverNow;

    const editRecipe = this.buildEditRecipe(dto, finalAspectRatio);
    const filmProfileId = dto.filmProfileId ?? editRecipe.filmProfileId ?? 'ccd-03';
    const aspectRatio = dto.aspectRatio ?? editRecipe.aspectRatio ?? finalAspectRatio;

    const sanitizedExif = dto.exif
      ? {
          ...dto.exif,
          ...(shouldStripGps ? { hasGpsData: false, gpsStripped: true } : {}),
        }
      : shouldStripGps
      ? { gpsStripped: true, hasGpsData: false }
      : undefined;

    let processedStorageKey: string | null = null;
    let originalStorageKey: string | null = null;
    let thumbnailKey: string | null = null;

    try {
      // 6. Store processed image
      processedStorageKey = await storageService.savePhoto(
        userId,
        photoId,
        finalProcessedBuffer,
        inspectedProcessed.mimeType,
        inspectedProcessed.extension
      );

      // 7. Store original image if distinct, else share key
      if (hasDistinctOriginal && finalOriginalBuffer) {
        originalStorageKey = await storageService.saveOriginal(
          userId,
          photoId,
          finalOriginalBuffer,
          inspectedOriginal.mimeType,
          inspectedOriginal.extension
        );
      } else {
        originalStorageKey = processedStorageKey;
      }

      // 8. Ensure & store thumbnail
      const finalThumbBuffer = await thumbnailService.ensureThumbnail(
        finalProcessedBuffer,
        options?.thumbnailBuffer,
        inspectedProcessed.format
      );

      thumbnailKey = await storageService.saveThumbnail(
        userId,
        photoId,
        finalThumbBuffer,
        inspectedProcessed.mimeType,
        inspectedProcessed.extension
      );

      // 9. Persist photo atomically under quota lock
      const record: PhotoDbRecord = {
        id: photoId,
        userId,
        deviceId: dto.deviceId ?? deviceId ?? null,
        uploadId: cleanUploadId ?? null,
        originalStorageKey,
        processedStorageKey,
        thumbnailKey,
        mimeType: inspectedProcessed.mimeType,
        fileSize: processedFileSize,
        originalFileSize,
        width: finalWidth,
        height: finalHeight,
        aspectRatio,
        filmProfileId,
        editRecipeJson: JSON.stringify(editRecipe),
        exifJson: sanitizedExif ? JSON.stringify(sanitizedExif) : null,
        isFavorite: Boolean(dto.isFavorite),
        captureTimestamp: dto.captureTimestamp ?? null,
        platform: dto.platform ?? null,
        version: 1,
        checksumSha256,
        createdAt,
        updatedAt,
        deletedAt: null,
      };

      const saved = await photoRepository.createPhotoWithQuotaCheck(
        record,
        quotaStats.maxPhotos,
        quotaStats.maxStorageBytes
      );

      auditService.record({
        userId,
        deviceId,
        action: 'PHOTO_UPLOADED',
        resourceType: 'photo',
        resourceId: saved.id,
        ipAddress: options?.ipAddress ?? null,
        metadata: {
          mimeType: saved.mimeType,
          fileSize: saved.fileSize,
          filmProfileId: saved.filmProfileId,
          stripGps: shouldStripGps,
        },
      });

      return photoRepository.toSharedMetadata(saved);
    } catch (err) {
      // Rollback stored files on partial failure
      for (const key of new Set([processedStorageKey, originalStorageKey, thumbnailKey])) {
        if (!key) continue;
        try {
          await storageService.deleteObject(key);
        } catch (delErr) {
          logger.error('Failed to clean up storage artifact during rollback', {
            key,
            error: delErr instanceof Error ? delErr.message : String(delErr),
          });
        }
      }
      throw err;
    }
  }

  public async getPhoto(userId: string, photoId: string): Promise<SharedPhotoMetadata> {
    const record = await photoRepository.getPhotoById(photoId, userId);
    if (!record) {
      throw AppError.photoNotFound();
    }
    return photoRepository.toSharedMetadata(record);
  }

  public async updatePhoto(
    userId: string,
    deviceId: string | null,
    photoId: string,
    payload: PhotoUpdateRequest,
    ipAddress?: string
  ): Promise<SharedPhotoMetadata> {
    const existing = await photoRepository.getPhotoById(photoId, userId);
    if (!existing) {
      throw AppError.photoNotFound();
    }

    let nextRecipeJson: string | undefined;
    let nextProfileId = payload.filmProfileId;

    if (payload.editRecipe) {
      const mergedRecipe = EditRecipeSchema.parse({
        ...payload.editRecipe,
        filmProfileId: payload.filmProfileId ?? payload.editRecipe.filmProfileId,
      });
      nextRecipeJson = JSON.stringify(mergedRecipe);
      nextProfileId = payload.filmProfileId ?? mergedRecipe.filmProfileId;
    } else if (payload.filmProfileId) {
      try {
        const currentRecipe = JSON.parse(existing.editRecipeJson);
        const updatedRecipe = EditRecipeSchema.parse({
          ...currentRecipe,
          filmProfileId: payload.filmProfileId,
        });
        nextRecipeJson = JSON.stringify(updatedRecipe);
      } catch {
        // Leave recipe unchanged if unparseable
      }
    }

    const nextExifJson = payload.exif !== undefined ? JSON.stringify(payload.exif) : undefined;

    const outcome = photoRepository.updatePhotoOptimistic({
      id: photoId,
      userId,
      baseVersion: payload.baseVersion,
      editRecipeJson: nextRecipeJson,
      exifJson: nextExifJson,
      isFavorite: payload.isFavorite,
      filmProfileId: nextProfileId,
      updatedAt: nowMs(),
    });

    if (outcome.status === 'NOT_FOUND') {
      throw AppError.photoNotFound();
    }

    if (outcome.status === 'CONFLICT') {
      const serverDto = photoRepository.toSharedMetadata(outcome.serverRecord);
      throw AppError.conflict(
        `Version conflict on photo ${photoId}: server version is ${serverDto.version}, client baseVersion was ${payload.baseVersion}.`,
        {
          clientBaseVersion: payload.baseVersion,
          serverVersion: serverDto.version,
          serverRecord: serverDto,
        }
      );
    }

    auditService.record({
      userId,
      deviceId,
      action: 'PHOTO_UPDATED',
      resourceType: 'photo',
      resourceId: photoId,
      ipAddress: ipAddress ?? null,
      metadata: { version: outcome.record.version },
    });

    return photoRepository.toSharedMetadata(outcome.record);
  }

  public async getPhotoImage(
    userId: string,
    photoId: string
  ): Promise<{ data: Buffer; mimeType: string }> {
    const record = await photoRepository.getPhotoById(photoId, userId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    const obj = await storageService.getObject(record.processedStorageKey);
    if (!obj) {
      throw AppError.photoNotFound('Photo image file missing from storage.');
    }

    return { data: obj.data, mimeType: record.mimeType || obj.mimeType };
  }

  public async getPhotoOriginal(
    userId: string,
    photoId: string
  ): Promise<{ data: Buffer; mimeType: string }> {
    const record = await photoRepository.getPhotoById(photoId, userId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    const obj = await storageService.getObject(record.originalStorageKey);
    if (!obj) {
      throw AppError.photoNotFound('Original photo file missing from storage.');
    }

    return { data: obj.data, mimeType: obj.mimeType || record.mimeType };
  }

  public async getPhotoThumbnail(
    userId: string,
    photoId: string
  ): Promise<{ data: Buffer; mimeType: string }> {
    const record = await photoRepository.getPhotoById(photoId, userId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    const obj = await storageService.getObject(record.thumbnailKey);
    if (!obj) {
      return this.getPhotoImage(userId, photoId);
    }

    return { data: obj.data, mimeType: record.mimeType || obj.mimeType };
  }

  public async listPhotos(
    userId: string,
    filters: PhotoFilterOptions
  ): Promise<PaginatedPhotosResponse> {
    const safePage = Math.max(1, filters.page);
    const safeLimit = Math.min(50, Math.max(1, filters.limit));
    const offset = (safePage - 1) * safeLimit;

    const { items, total } = await photoRepository.listPhotosByUser(userId, {
      ...filters,
      page: safePage,
      limit: safeLimit,
    });

    return {
      items: items.map((r) => photoRepository.toSharedMetadata(r)),
      total,
      page: safePage,
      limit: safeLimit,
      hasMore: offset + items.length < total,
    };
  }

  public async deletePhoto(
    userId: string,
    deviceId: string | null,
    photoId: string,
    ipAddress?: string
  ): Promise<{ deleted: boolean; success: boolean; id: string }> {
    const deletedRecord = photoRepository.softDeletePhoto(photoId, userId, nowMs());
    if (!deletedRecord) {
      throw AppError.photoNotFound();
    }

    const keysToDelete = new Set([
      deletedRecord.processedStorageKey,
      deletedRecord.originalStorageKey,
      deletedRecord.thumbnailKey,
    ]);

    for (const key of keysToDelete) {
      try {
        await storageService.deleteObject(key);
      } catch (err) {
        logger.warn(`Warning deleting storage artifact ${key}`, {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    auditService.record({
      userId,
      deviceId,
      action: 'PHOTO_DELETED',
      resourceType: 'photo',
      resourceId: photoId,
      ipAddress: ipAddress ?? null,
    });

    return { deleted: true, success: true, id: photoId };
  }
}

export const photoService = new PhotoService();
