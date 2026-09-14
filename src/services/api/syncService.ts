import { apiClient } from './apiClient';
import { photoRepository } from '../../storage/photoRepository';

export interface SyncResult {
  syncedCount: number;
  isOnline: boolean;
  error?: string;
}

export class ClientSyncService {
  private isSyncing = false;

  public async syncLocalPhotosToServer(
    onProgress?: (current: number, total: number) => void
  ): Promise<SyncResult> {
    if (this.isSyncing) {
      return { syncedCount: 0, isOnline: true };
    }

    this.isSyncing = true;

    try {
      // 1. Check if backend is reachable
      const isOnline = await apiClient.checkHealth();
      if (!isOnline) {
        return { syncedCount: 0, isOnline: false };
      }

      // 2. Fetch all local photos
      const localPhotos = await photoRepository.getAllPhotos();
      if (localPhotos.length === 0) {
        return { syncedCount: 0, isOnline: true };
      }

      const localIds = localPhotos.map((p) => p.id);

      // 3. Request sync manifest diff from server
      const manifestRes = await apiClient.post<{
        serverPhotoIds: string[];
        missingOnServer: string[];
      }>('/api/photos/sync', { clientPhotoIds: localIds });

      if (!manifestRes.ok || !manifestRes.data) {
        return { syncedCount: 0, isOnline: true, error: manifestRes.error?.message };
      }

      const toUploadIds = new Set(manifestRes.data.missingOnServer);
      const toUploadPhotos = localPhotos.filter((p) => toUploadIds.has(p.id));

      let syncedCount = 0;
      const total = toUploadPhotos.length;

      // 4. Upload missing photos sequentially to avoid saturating network
      for (const photo of toUploadPhotos) {
        const formData = new FormData();
        formData.append('id', photo.id);
        formData.append('width', String(photo.width));
        formData.append('height', String(photo.height));
        formData.append('aspectRatio', photo.aspectRatio);
        formData.append('look', photo.filterId || 'classic');
        formData.append('adjustments', JSON.stringify(photo.adjustments || {}));
        formData.append('createdAt', String(photo.timestamp));

        // Binary blobs
        formData.append('image', photo.blob, photo.filename || 'photo.jpg');
        if (photo.thumbnailBlob) {
          formData.append('thumbnail', photo.thumbnailBlob, 'thumbnail.jpg');
        }

        const uploadRes = await apiClient.uploadPhoto(formData);
        if (uploadRes.ok) {
          syncedCount++;
          onProgress?.(syncedCount, total);
        }
      }

      return {
        syncedCount,
        isOnline: true,
      };
    } catch (err: any) {
      return {
        syncedCount: 0,
        isOnline: false,
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      this.isSyncing = false;
    }
  }
}

export const clientSyncService = new ClientSyncService();
