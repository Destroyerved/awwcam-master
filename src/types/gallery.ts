import { AspectRatio } from './capture';
import { AdjustmentValues } from './filter';
import { LocalPhotoSyncStatus } from '../storage/db';

export interface PhotoMetadata {
  id: string;
  uploadId?: string;
  serverId?: string;
  syncStatus?: LocalPhotoSyncStatus;
  syncError?: string;
  timestamp: number;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  filterId?: string;
  adjustmentOverrides?: Partial<AdjustmentValues>;
  mimeType: string;
  fileSize: number;
  thumbnailBlob?: Blob;
  fullBlob?: Blob;
  thumbnailUrl?: string;
  blobUrl?: string;
}
