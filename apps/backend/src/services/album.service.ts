import { randomUUID } from 'node:crypto';
import type { AlbumCreate, AlbumRecord, AlbumUpdate } from '@awwcam/shared-types';
import { albumRepository } from '../repositories/album.repository.js';
import { photoRepository } from '../repositories/photo.repository.js';
import { auditService } from './audit.service.js';
import { nowMs } from '../utils/clock.js';
import { AppError } from '../utils/errors.js';

export class AlbumService {
  public listAlbums(userId: string): AlbumRecord[] {
    return albumRepository.listByUser(userId);
  }

  public async createAlbum(
    userId: string,
    deviceId: string | null,
    input: AlbumCreate,
    ipAddress?: string
  ): Promise<AlbumRecord> {
    if (input.coverPhotoId) {
      const cover = await photoRepository.getPhotoById(input.coverPhotoId, userId);
      if (!cover) {
        throw AppError.notFound('Cover photo not found.');
      }
    }

    const album = albumRepository.createAlbum({
      id: randomUUID(),
      userId,
      name: input.name,
      description: input.description ?? null,
      coverPhotoId: input.coverPhotoId ?? null,
      createdAt: nowMs(),
    });

    auditService.record({
      userId,
      deviceId,
      action: 'ALBUM_CREATED',
      resourceType: 'album',
      resourceId: album.id,
      ipAddress: ipAddress ?? null,
    });

    return album;
  }

  public async updateAlbum(
    userId: string,
    deviceId: string | null,
    albumId: string,
    input: AlbumUpdate,
    ipAddress?: string
  ): Promise<AlbumRecord> {
    if (input.coverPhotoId) {
      const cover = await photoRepository.getPhotoById(input.coverPhotoId, userId);
      if (!cover) {
        throw AppError.notFound('Cover photo not found.');
      }
    }

    const outcome = albumRepository.updateAlbumOptimistic({
      id: albumId,
      userId,
      baseVersion: input.baseVersion,
      name: input.name,
      description: input.description,
      coverPhotoId: input.coverPhotoId,
      updatedAt: nowMs(),
    });

    if (outcome.status === 'NOT_FOUND') {
      throw AppError.notFound('Album not found.');
    }

    if (outcome.status === 'CONFLICT') {
      throw AppError.conflict(
        `Album version conflict: server version is ${outcome.serverRecord.version}, client baseVersion was ${input.baseVersion}.`,
        {
          clientBaseVersion: input.baseVersion,
          serverVersion: outcome.serverRecord.version,
          serverRecord: outcome.serverRecord,
        }
      );
    }

    auditService.record({
      userId,
      deviceId,
      action: 'ALBUM_UPDATED',
      resourceType: 'album',
      resourceId: albumId,
      ipAddress: ipAddress ?? null,
      metadata: { version: outcome.record.version },
    });

    return outcome.record;
  }

  public deleteAlbum(
    userId: string,
    deviceId: string | null,
    albumId: string,
    ipAddress?: string
  ): { deleted: boolean } {
    const deleted = albumRepository.softDeleteAlbum(albumId, userId, nowMs());
    if (!deleted) {
      throw AppError.notFound('Album not found.');
    }

    auditService.record({
      userId,
      deviceId,
      action: 'ALBUM_DELETED',
      resourceType: 'album',
      resourceId: albumId,
      ipAddress: ipAddress ?? null,
    });

    return { deleted: true };
  }

  public addPhotoToAlbum(
    userId: string,
    albumId: string,
    photoId: string
  ): { added: boolean } {
    const outcome = albumRepository.addPhotoToAlbum(albumId, photoId, userId, nowMs());
    if (outcome === 'NOT_FOUND') {
      throw AppError.notFound('Album or photo not found.');
    }
    return { added: true };
  }

  public removePhotoFromAlbum(
    userId: string,
    albumId: string,
    photoId: string
  ): { removed: boolean } {
    const outcome = albumRepository.removePhotoFromAlbum(albumId, photoId, userId, nowMs());
    if (outcome === 'NOT_FOUND') {
      throw AppError.notFound('Album not found.');
    }
    return { removed: true };
  }
}

export const albumService = new AlbumService();
