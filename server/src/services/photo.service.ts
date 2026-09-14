import { randomUUID } from 'node:crypto';
import { photoRepository } from '../repositories/photo.repository.js';
import { clientRepository } from '../repositories/client.repository.js';
import { storageService } from './storage.service.js';
import { quotaService } from './quota.service.js';
import { thumbnailService } from './thumbnail.service.js';
import { PhotoRecord, PhotoMetadataDto, CreatePhotoDto } from '../types/photo.js';
import { PaginatedResult } from '../types/api.js';
import { AppError } from '../utils/errors.js';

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
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      imageUrl: `/api/photos/${record.id}/image`,
      thumbnailUrl: `/api/photos/${record.id}/thumbnail`,
    };
  }

  public async createPhoto(
    clientId: string,
    dto: CreatePhotoDto,
    imageBuffer: Buffer,
    thumbnailBuffer?: Buffer,
    mimeType = 'image/jpeg'
  ): Promise<PhotoMetadataDto> {
    if (!imageBuffer || imageBuffer.length === 0) {
      throw AppError.invalidImage('Image buffer is empty.');
    }

    // 1. Ensure client exists in database
    await clientRepository.getOrCreateClient(clientId);

    // 2. Enforce quota limits
    const totalBytes = imageBuffer.length + (thumbnailBuffer?.length ?? 0);
    await quotaService.checkQuota(clientId, totalBytes);

    // 3. Generate IDs and timestamps
    const photoId = dto.id && dto.id.trim() ? dto.id : randomUUID();
    const now = Date.now();
    const createdAt = dto.createdAt ?? now;

    // 4. Ensure thumbnail
    const finalThumbBuffer = await thumbnailService.ensureThumbnail(imageBuffer, thumbnailBuffer);

    // 5. Store image files in object storage
    const storageKey = await storageService.savePhoto(clientId, photoId, imageBuffer, mimeType);
    const thumbnailKey = await storageService.saveThumbnail(clientId, photoId, finalThumbBuffer, mimeType);

    // 6. Save metadata record to database
    const record: PhotoRecord = {
      id: photoId,
      clientId,
      storageKey,
      thumbnailKey,
      mimeType,
      fileSize: imageBuffer.length,
      width: dto.width,
      height: dto.height,
      aspectRatio: dto.aspectRatio || '4:3',
      mode: dto.mode || 'none',
      look: dto.look || 'classic',
      palette: dto.palette || 'none',
      mirrorSelfie: Boolean(dto.mirrorSelfie),
      adjustments: dto.adjustments ? JSON.stringify(dto.adjustments) : undefined,
      createdAt,
      updatedAt: now,
      syncStatus: 'synced',
    };

    const saved = await photoRepository.createPhoto(record);
    return this.formatMetadata(saved);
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
    limit = 50,
    offset = 0
  ): Promise<PaginatedResult<PhotoMetadataDto>> {
    await clientRepository.getOrCreateClient(clientId);
    const { items, total } = await photoRepository.listPhotosByClient(clientId, limit, offset);

    return {
      items: items.map((r) => this.formatMetadata(r)),
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    };
  }

  public async deletePhoto(clientId: string, photoId: string): Promise<boolean> {
    const record = await photoRepository.getPhotoById(photoId, clientId);
    if (!record) {
      throw AppError.photoNotFound();
    }

    // Delete files from storage
    await storageService.deleteObject(record.storageKey);
    await storageService.deleteObject(record.thumbnailKey);

    // Delete record from database
    return photoRepository.deletePhoto(photoId, clientId);
  }
}

export const photoService = new PhotoService();
