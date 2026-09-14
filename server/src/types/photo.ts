export type SyncStatus = 'synced' | 'pending' | 'failed';

export interface PhotoRecord {
  id: string;
  clientId: string;
  uploadId?: string; // Idempotency key from client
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
  captureTimestamp?: number;
  deviceType?: string;
  createdAt: number;
  updatedAt: number;
  syncStatus: SyncStatus;
}

export interface PhotoMetadataDto {
  id: string;
  clientId: string;
  uploadId?: string;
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
  captureTimestamp?: number;
  deviceType?: string;
  createdAt: number;
  updatedAt: number;
  imageUrl?: string;
  thumbnailUrl?: string;
}

export interface CreatePhotoDto {
  id?: string;
  uploadId?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  mode?: string;
  look?: string;
  palette?: string;
  mirrorSelfie?: boolean;
  adjustments?: Record<string, any>;
  captureTimestamp?: number;
  deviceType?: string;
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

export interface PaginatedPhotosResponse {
  items: PhotoMetadataDto[];
  page: number;
  limit: number;
  total: number;
}
