import { clientRepository } from '../repositories/client.repository.js';
import { ClientQuotaStats } from '../types/client.js';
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

  public async checkQuota(clientId: string, incomingBytes: number): Promise<void> {
    const stats = await this.getStats(clientId);

    if (stats.photoCount >= stats.maxPhotos) {
      throw AppError.quotaExceeded(
        `Client has reached maximum photo limit (${stats.maxPhotos} photos). Delete old photos to free up space.`
      );
    }

    if (stats.totalStorageBytes + incomingBytes > stats.maxStorageBytes) {
      const maxMb = Math.round(stats.maxStorageBytes / (1024 * 1024));
      throw AppError.quotaExceeded(
        `Client storage quota exceeded (${maxMb} MB maximum). Delete old photos to free up storage.`
      );
    }
  }

  public async getStats(clientId: string): Promise<ClientQuotaStats> {
    const rawStats = await clientRepository.getClientStats(clientId);
    const maxPhotos = this.customMaxPhotos ?? env.MAX_PHOTOS_PER_CLIENT;
    const maxStorageBytes = this.customMaxStorageBytes ?? env.MAX_STORAGE_MB_PER_CLIENT * 1024 * 1024;

    return {
      clientId,
      photoCount: rawStats.photoCount,
      maxPhotos,
      totalStorageBytes: rawStats.totalStorageBytes,
      maxStorageBytes,
    };
  }
}

export const quotaService = new QuotaService();
