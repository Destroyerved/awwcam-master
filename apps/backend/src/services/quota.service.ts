import type { StorageQuotaStats } from '@awwcam/shared-types';
import { photoRepository } from '../repositories/photo.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export interface QuotaConfig {
  maxPhotos?: number;
  maxStorageMb?: number;
}

export class QuotaService {
  private customMaxPhotos?: number;
  private customMaxStorageBytes?: number;

  constructor(config?: QuotaConfig) {
    if (config?.maxPhotos !== undefined) {
      this.customMaxPhotos = config.maxPhotos;
    }
    if (config?.maxStorageMb !== undefined) {
      this.customMaxStorageBytes = config.maxStorageMb * 1024 * 1024;
    }
  }

  public setLimits(maxPhotos?: number, maxStorageMb?: number): void {
    this.customMaxPhotos = maxPhotos;
    this.customMaxStorageBytes = maxStorageMb !== undefined ? maxStorageMb * 1024 * 1024 : undefined;
  }

  public resetLimits(): void {
    this.customMaxPhotos = undefined;
    this.customMaxStorageBytes = undefined;
  }

  public async checkQuota(userId: string, incomingBytes: number): Promise<void> {
    const stats = await this.getStats(userId);

    if (stats.photoCount >= stats.maxPhotos) {
      throw AppError.quotaExceeded(
        `User has reached maximum photo limit (${stats.maxPhotos} photos). Delete old photos to free up space.`
      );
    }

    if (stats.usedBytes + incomingBytes > stats.maxStorageBytes) {
      const maxMb = Math.round(stats.maxStorageBytes / (1024 * 1024));
      throw AppError.quotaExceeded(
        `User storage quota exceeded (${maxMb} MB maximum). Delete old photos to free up storage.`
      );
    }
  }

  public async getStats(userId: string): Promise<StorageQuotaStats> {
    const user = userRepository.findById(userId);
    const usage = photoRepository.getQuotaUsage(userId);
    const maxPhotos = this.customMaxPhotos ?? env.MAX_PHOTOS_PER_CLIENT;
    const maxStorageBytes =
      this.customMaxStorageBytes ??
      user?.storageQuotaBytes ??
      env.MAX_STORAGE_MB_PER_CLIENT * 1024 * 1024;

    return {
      photoCount: usage.photoCount,
      maxPhotos,
      usedBytes: usage.usedBytes,
      maxStorageBytes,
      remainingBytes: Math.max(0, maxStorageBytes - usage.usedBytes),
    };
  }
}

export const quotaService = new QuotaService();
