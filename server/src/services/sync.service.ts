import { photoRepository } from '../repositories/photo.repository.js';
import { photoService } from './photo.service.js';
import { SyncManifestResponse } from '../types/photo.js';

export class SyncService {
  public async reconcileManifest(
    clientId: string,
    clientPhotoIds: string[]
  ): Promise<SyncManifestResponse> {
    const serverPhotoIds = await photoRepository.getAllClientPhotoIds(clientId);
    const serverIdSet = new Set(serverPhotoIds);
    const clientIdSet = new Set(clientPhotoIds);

    // Photos the client has that the server is missing
    const missingOnServer = clientPhotoIds.filter((id) => !serverIdSet.has(id));

    // Photos the server has that the client is missing
    const missingServerIds = serverPhotoIds.filter((id) => !clientIdSet.has(id));
    const missingOnClient = await Promise.all(
      missingServerIds.map((id) => photoService.getPhoto(clientId, id))
    );

    return {
      serverPhotoIds,
      missingOnServer,
      missingOnClient,
    };
  }
}

export const syncService = new SyncService();
