import { clientRepository } from '../repositories/client.repository.js';
import { ClientQuotaStats } from '../types/client.js';
import { AppError } from '../utils/errors.js';

export class QuotaService {
  public async checkQuota(clientId: string, incomingBytes: number): Promise<void> {
    const stats = await clientRepository.getClientStats(clientId);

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
    return clientRepository.getClientStats(clientId);
  }
}

export const quotaService = new QuotaService();
