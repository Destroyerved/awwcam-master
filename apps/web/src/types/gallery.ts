import type { EditRecipe, ExifMetadata } from '@awwcam/shared-types';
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
  rawBlob?: Blob;
  thumbnailUrl?: string;
  blobUrl?: string;

  // Extended photographic & format metadata (human-readable, no raw internal IDs)
  aspectRatioLabel?: string;
  frameStyle?: string;
  grainPreset?: string;
  grainDensity?: number;
  digicamProfile?: string;
  photoMode?: string;
  filterName?: string;

  // Color Treatment metadata
  colorTreatmentType?: 'none' | 'monochrome' | 'duotone';
  monochromeColor?: string;
  monochromeStrength?: number;
  duotoneShadowColor?: string;
  duotoneHighlightColor?: string;
  duotoneStrength?: number;
  duotoneMidpoint?: number;

  // IndexedDB v3 extensions
  filmProfileId?: string;
  isFavorite?: boolean;
  albumIds?: string[];
  editRecipe?: EditRecipe;
  exifMetadata?: ExifMetadata;
  version?: number;
}
