import type { UserSettings, UserSettingsUpdate } from '@awwcam/shared-types';
import { settingsRepository } from '../repositories/settings.repository.js';
import { auditService } from './audit.service.js';
import { nowMs } from '../utils/clock.js';
import { AppError } from '../utils/errors.js';

export class SettingsService {
  public getSettings(userId: string): UserSettings {
    return settingsRepository.getOrDefault(userId);
  }

  public updateSettings(
    userId: string,
    deviceId: string | null,
    update: UserSettingsUpdate,
    ipAddress?: string
  ): UserSettings {
    const outcome = settingsRepository.upsertWithMerge(userId, update, nowMs());

    if (outcome.status === 'CONFLICT') {
      throw AppError.conflict(
        `Settings version conflict: server version is ${outcome.serverRecord.version}, client baseVersion was ${update.baseVersion}.`,
        {
          clientBaseVersion: update.baseVersion,
          serverVersion: outcome.serverRecord.version,
          serverRecord: outcome.serverRecord,
        }
      );
    }

    auditService.record({
      userId,
      deviceId,
      action: 'SETTINGS_UPDATED',
      resourceType: 'settings',
      resourceId: userId,
      ipAddress: ipAddress ?? null,
      metadata: { version: outcome.settings.version },
    });

    return outcome.settings;
  }
}

export const settingsService = new SettingsService();
