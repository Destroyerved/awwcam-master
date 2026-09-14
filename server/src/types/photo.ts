export type SyncStatus = 'synced' | 'pending' | 'failed';

export interface PhotoRecord {
  id: string;
  clientId: string;
  storageKey: string;
  thumbnailKey: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  aspectRatio: string;
  mode: string;
  look: string;
  palette: string;
  mirrorSelfie: boolean;
  adjustments?: string; // JSON string
  createdAt: number;
  updatedAt: number;
  syncStatus: SyncStatus;
}

export interface PhotoMetadataDto {
  id: string;
  clientId: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  aspectRatio: string;
  mode: string;
  look: string;
  palette: string;
  mirrorSelfie: boolean;
  adjustments?: Record<string, any>;
  createdAt: number;
  updatedAt: number;
  imageUrl?: string;
  thumbnailUrl?: string;
}

export interface CreatePhotoDto {
  id?: string;
  width: number;
  height: number;
  aspectRatio: string;
  mode?: string;
  look?: string;
  palette?: string;
  mirrorSelfie?: boolean;
  adjustments?: Record<string, any>;
  createdAt?: number;
}

export interface SyncManifestRequest {
  clientPhotoIds: string[];
}

export interface SyncManifestResponse {
  serverPhotoIds: string[];
  missingOnServer: string[];
  missingOnClient: PhotoMetadataDto[];
}
