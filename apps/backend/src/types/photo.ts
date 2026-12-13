import type { EditRecipe, ExifMetadata, PlatformKind, SharedPhotoMetadata } from '@awwcam/shared-types';

export interface PhotoDbRecord {
  id: string;
  userId: string;
  deviceId: string | null;
  uploadId: string | null;
  originalStorageKey: string;
  processedStorageKey: string;
  thumbnailKey: string;
  mimeType: string;
  fileSize: number;
  originalFileSize: number;
  width: number;
  height: number;
  aspectRatio: string;
  filmProfileId: string;
  editRecipeJson: string;
  exifJson: string | null;
  isFavorite: boolean;
  captureTimestamp: number | null;
  platform: PlatformKind | null;
  version: number;
  checksumSha256: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface CreatePhotoInput {
  id?: string;
  uploadId?: string;
  deviceId?: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  filmProfileId?: string;
  editRecipe?: EditRecipe;
  exif?: ExifMetadata;
  isFavorite?: boolean;
  captureTimestamp?: number;
  platform?: PlatformKind;
  stripGps?: boolean;
  checksumSha256?: string;
  createdAt?: number;
  // Legacy flat fields mapped seamlessly into editRecipe when editRecipe is omitted
  mode?: string;
  look?: string;
  palette?: string;
  mirrorSelfie?: boolean;
  adjustments?: Record<string, unknown>;
}

export interface PhotoFilterOptions {
  page: number;
  limit: number;
  albumId?: string;
  filmProfileId?: string;
  favorite?: boolean;
  q?: string;
  sort?: 'newest' | 'oldest';
}

export interface PaginatedPhotosResponse {
  items: SharedPhotoMetadata[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface SyncManifestResponse {
  serverPhotoIds: string[];
  missingOnServer: string[];
  missingOnClient: SharedPhotoMetadata[];
}
