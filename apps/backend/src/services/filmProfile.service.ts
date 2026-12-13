import { randomUUID } from 'node:crypto';
import { FILM_PROFILES, type FilmCategory } from '@awwcam/film-profiles';
import {
  filmProfileRepository,
  type CustomFilmProfileRecord,
} from '../repositories/filmProfile.repository.js';
import { auditService } from './audit.service.js';
import { nowMs } from '../utils/clock.js';
import { AppError } from '../utils/errors.js';

export class FilmProfileService {
  public listProfiles(userId: string): {
    systemProfiles: readonly unknown[];
    customProfiles: CustomFilmProfileRecord[];
  } {
    return {
      systemProfiles: FILM_PROFILES,
      customProfiles: filmProfileRepository.listByUser(userId),
    };
  }

  public createCustomProfile(
    userId: string,
    deviceId: string | null,
    input: {
      id?: string;
      name: string;
      category: FilmCategory;
      definition: Record<string, unknown>;
    },
    ipAddress?: string
  ): CustomFilmProfileRecord {
    const profileId = input.id?.trim() || `custom-${randomUUID()}`;
    if (FILM_PROFILES.some((p) => p.id === profileId)) {
      throw AppError.conflict(`Profile ID '${profileId}' conflicts with a system film profile.`);
    }

    const existing = filmProfileRepository.findById(profileId, userId);
    if (existing) {
      throw AppError.conflict(`Custom film profile '${profileId}' already exists.`);
    }

    const created = filmProfileRepository.create({
      id: profileId,
      userId,
      name: input.name,
      category: input.category,
      definition: input.definition,
      createdAt: nowMs(),
    });

    auditService.record({
      userId,
      deviceId,
      action: 'FILM_PROFILE_CREATED',
      resourceType: 'film_profile',
      resourceId: created.id,
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  public updateCustomProfile(
    userId: string,
    deviceId: string | null,
    profileId: string,
    input: {
      baseVersion?: number;
      name?: string;
      category?: FilmCategory;
      definition?: Record<string, unknown>;
    },
    ipAddress?: string
  ): CustomFilmProfileRecord {
    if (FILM_PROFILES.some((p) => p.id === profileId)) {
      throw AppError.forbidden('System film profiles cannot be modified.');
    }

    const outcome = filmProfileRepository.updateOptimistic({
      id: profileId,
      userId,
      baseVersion: input.baseVersion,
      name: input.name,
      category: input.category,
      definition: input.definition,
      updatedAt: nowMs(),
    });

    if (outcome.status === 'NOT_FOUND') {
      throw AppError.notFound('Custom film profile not found.');
    }

    if (outcome.status === 'CONFLICT') {
      throw AppError.conflict(
        `Film profile version conflict: server version is ${outcome.serverRecord.version}, client baseVersion was ${input.baseVersion}.`,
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
      action: 'FILM_PROFILE_UPDATED',
      resourceType: 'film_profile',
      resourceId: profileId,
      ipAddress: ipAddress ?? null,
      metadata: { version: outcome.record.version },
    });

    return outcome.record;
  }

  public deleteCustomProfile(
    userId: string,
    deviceId: string | null,
    profileId: string,
    ipAddress?: string
  ): { deleted: boolean } {
    if (FILM_PROFILES.some((p) => p.id === profileId)) {
      throw AppError.forbidden('System film profiles cannot be deleted.');
    }

    const deleted = filmProfileRepository.softDelete(profileId, userId, nowMs());
    if (!deleted) {
      throw AppError.notFound('Custom film profile not found.');
    }

    auditService.record({
      userId,
      deviceId,
      action: 'FILM_PROFILE_DELETED',
      resourceType: 'film_profile',
      resourceId: profileId,
      ipAddress: ipAddress ?? null,
    });

    return { deleted: true };
  }
}

export const filmProfileService = new FilmProfileService();
