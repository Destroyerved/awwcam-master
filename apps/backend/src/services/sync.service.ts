import {
  EditRecipeSchema,
  type SyncConflict,
  type SyncDeltaRequest,
  type SyncDeltaResponse,
} from '@awwcam/shared-types';
import { photoRepository } from '../repositories/photo.repository.js';
import { albumRepository } from '../repositories/album.repository.js';
import { settingsRepository } from '../repositories/settings.repository.js';
import { storageService } from './storage.service.js';
import { auditService } from './audit.service.js';
import { nowMs } from '../utils/clock.js';
import type { SyncManifestResponse } from '../types/photo.js';
import { logger } from '../utils/logger.js';

export class SyncService {
  /**
   * Cursor-based incremental delta synchronization + optimistic batch mutation application.
   */
  public async processDeltaSync(
    userId: string,
    authDeviceId: string,
    reqBody: SyncDeltaRequest,
    ipAddress?: string
  ): Promise<SyncDeltaResponse> {
    const appliedMutations: string[] = [];
    const conflicts: SyncConflict[] = [];
    const keysToCleanup: string[] = [];

    for (const item of reqBody.mutations) {
      if (item.entityType === 'photo') {
        const existing = await photoRepository.getPhotoById(item.entityId, userId, true);

        if (!existing) {
          conflicts.push({
            entityType: 'photo',
            entityId: item.entityId,
            clientBaseVersion: item.baseVersion,
            serverVersion: 1,
            reason:
              item.operation === 'delete'
                ? 'Photo not found on server.'
                : 'Photo does not exist on server; upload photo binary first.',
          });
          continue;
        }

        if (existing.deletedAt !== null) {
          conflicts.push({
            entityType: 'photo',
            entityId: item.entityId,
            clientBaseVersion: item.baseVersion,
            serverVersion: existing.version,
            reason: 'Photo was already deleted on server.',
            serverRecord: photoRepository.toSharedMetadata(existing),
          });
          continue;
        }

        if (item.operation === 'delete') {
          if (existing.version !== item.baseVersion) {
            conflicts.push({
              entityType: 'photo',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: existing.version,
              reason: 'Photo version conflict before delete.',
              serverRecord: photoRepository.toSharedMetadata(existing),
            });
            continue;
          }

          const deleted = photoRepository.softDeletePhoto(item.entityId, userId, nowMs());
          if (deleted) {
            keysToCleanup.push(
              deleted.processedStorageKey,
              deleted.originalStorageKey,
              deleted.thumbnailKey
            );
            appliedMutations.push(item.entityId);
          }
        } else {
          // Upsert photo metadata/recipe
          let nextRecipeJson: string | undefined;
          let nextProfileId: string | undefined;
          if (item.payload?.editRecipe) {
            const parsedRecipe = EditRecipeSchema.parse(item.payload.editRecipe);
            nextRecipeJson = JSON.stringify(parsedRecipe);
            nextProfileId = parsedRecipe.filmProfileId;
          }

          const outcome = photoRepository.updatePhotoOptimistic({
            id: item.entityId,
            userId,
            baseVersion: item.baseVersion,
            editRecipeJson: nextRecipeJson,
            exifJson:
              item.payload?.exif !== undefined ? JSON.stringify(item.payload.exif) : undefined,
            isFavorite: item.payload?.isFavorite,
            filmProfileId: nextProfileId,
            updatedAt: nowMs(),
          });

          if (outcome.status === 'NOT_FOUND') {
            conflicts.push({
              entityType: 'photo',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: 1,
              reason: 'Photo not found on server.',
            });
          } else if (outcome.status === 'CONFLICT') {
            conflicts.push({
              entityType: 'photo',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: outcome.serverRecord.version,
              reason: 'Photo edit conflict.',
              serverRecord: photoRepository.toSharedMetadata(outcome.serverRecord),
            });
          } else {
            appliedMutations.push(item.entityId);
          }
        }
      } else if (item.entityType === 'album') {
        const existing = albumRepository.findById(item.entityId, userId, true);

        if (!existing) {
          if (item.operation === 'upsert' && item.baseVersion === 0) {
            albumRepository.createAlbum({
              id: item.entityId,
              userId,
              name: item.payload?.name?.trim() || 'Untitled Album',
              description: item.payload?.description ?? null,
              createdAt: nowMs(),
            });
            appliedMutations.push(item.entityId);
          } else {
            conflicts.push({
              entityType: 'album',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: 1,
              reason: 'Album not found on server.',
            });
          }
          continue;
        }

        if (existing.deletedAt !== null) {
          conflicts.push({
            entityType: 'album',
            entityId: item.entityId,
            clientBaseVersion: item.baseVersion,
            serverVersion: existing.version,
            reason: 'Album was already deleted on server.',
            serverRecord: existing,
          });
          continue;
        }

        if (item.operation === 'delete') {
          if (existing.version !== item.baseVersion) {
            conflicts.push({
              entityType: 'album',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: existing.version,
              reason: 'Album version conflict before delete.',
              serverRecord: existing,
            });
            continue;
          }

          const deleted = albumRepository.softDeleteAlbum(item.entityId, userId, nowMs());
          if (deleted) {
            appliedMutations.push(item.entityId);
          }
        } else {
          const outcome = albumRepository.updateAlbumOptimistic({
            id: item.entityId,
            userId,
            baseVersion: item.baseVersion,
            name: item.payload?.name,
            description: item.payload?.description,
            updatedAt: nowMs(),
          });

          if (outcome.status === 'NOT_FOUND') {
            conflicts.push({
              entityType: 'album',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: 1,
              reason: 'Album not found on server.',
            });
          } else if (outcome.status === 'CONFLICT') {
            conflicts.push({
              entityType: 'album',
              entityId: item.entityId,
              clientBaseVersion: item.baseVersion,
              serverVersion: outcome.serverRecord.version,
              reason: 'Album update conflict.',
              serverRecord: outcome.serverRecord,
            });
          } else {
            appliedMutations.push(item.entityId);
          }
        }
      }
    }

    // Best-effort storage cleanup for deleted photos
    for (const key of new Set(keysToCleanup)) {
      try {
        await storageService.deleteObject(key);
      } catch (err) {
        logger.warn('Failed deleting storage object during delta sync', {
          key,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const photoDelta = photoRepository.getDeltaSince(userId, reqBody.sinceCursor);
    const albumDelta = albumRepository.getDeltaSince(userId, reqBody.sinceCursor);
    const settings = settingsRepository.getUpdatedSince(userId, reqBody.sinceCursor);

    const nextCursor = Math.max(
      reqBody.sinceCursor,
      photoDelta.maxUpdatedAt,
      albumDelta.maxUpdatedAt,
      settings?.updatedAt ?? 0
    );

    if (appliedMutations.length > 0 || conflicts.length > 0) {
      auditService.record({
        userId,
        deviceId: reqBody.deviceId ?? authDeviceId,
        action: 'SYNC_DELTA',
        resourceType: 'sync',
        ipAddress: ipAddress ?? null,
        metadata: {
          appliedCount: appliedMutations.length,
          conflictCount: conflicts.length,
          sinceCursor: reqBody.sinceCursor,
          nextCursor,
        },
      });
    }

    return {
      nextCursor,
      photos: photoDelta.updated.map((p) => photoRepository.toSharedMetadata(p)),
      deletedPhotoIds: photoDelta.deletedIds,
      albums: albumDelta.updated,
      deletedAlbumIds: albumDelta.deletedIds,
      settings,
      appliedMutations,
      conflicts,
    };
  }

  public async reconcileManifest(
    userId: string,
    clientPhotoIds: string[]
  ): Promise<SyncManifestResponse> {
    const serverPhotoIds = await photoRepository.getAllClientPhotoIds(userId);
    const serverIdSet = new Set(serverPhotoIds);
    const clientIdSet = new Set(clientPhotoIds);

    const missingOnServer = clientPhotoIds.filter((id) => !serverIdSet.has(id));
    const missingServerIds = serverPhotoIds.filter((id) => !clientIdSet.has(id));

    const missingOnClient = await Promise.all(
      missingServerIds.map(async (id) => {
        const row = await photoRepository.getPhotoById(id, userId);
        return row ? photoRepository.toSharedMetadata(row) : null;
      })
    );

    return {
      serverPhotoIds,
      missingOnServer,
      missingOnClient: missingOnClient.filter((p): p is NonNullable<typeof p> => p !== null),
    };
  }
}

export const syncService = new SyncService();
