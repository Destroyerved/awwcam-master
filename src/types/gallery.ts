import { AspectRatio } from './capture';
import { AdjustmentValues } from './filter';

export interface PhotoMetadata {
  id: string;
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
