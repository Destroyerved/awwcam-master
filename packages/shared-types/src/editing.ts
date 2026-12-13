import { z } from 'zod';
import { PlatformKindSchema } from './common.js';

export const AdjustmentValuesSchema = z.object({
  intensity: z.number().min(0).max(100).default(100),
  exposure: z.number().min(-3).max(3).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  gamma: z.number().min(0.2).max(3.0).optional(),
  highlights: z.number().min(-100).max(100).default(0),
  shadows: z.number().min(-100).max(100).default(0),
  blacks: z.number().min(-100).max(100).default(0),
  whites: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100).optional(),
  temperature: z.number().min(-100).max(100).optional(),
  tint: z.number().min(-100).max(100).optional(),
  grain: z.number().min(0).max(200).default(100),
  vignette: z.number().min(0).max(200).default(100),
  sharpness: z.number().min(0).max(200).default(0),
});
export type SharedAdjustmentValues = z.infer<typeof AdjustmentValuesSchema>;

export const ColorTreatmentRecipeSchema = z.object({
  type: z.enum(['none', 'monochrome', 'duotone']).default('none'),
  monochromeColor: z.string().optional(),
  monochromeStrength: z.number().min(0).max(1).optional(),
  duotoneShadowColor: z.string().optional(),
  duotoneHighlightColor: z.string().optional(),
  duotoneStrength: z.number().min(0).max(1).optional(),
  duotoneMidpoint: z.number().min(0.01).max(0.99).optional(),
});
export type ColorTreatmentRecipe = z.infer<typeof ColorTreatmentRecipeSchema>;

export const CropRecipeSchema = z.object({
  x: z.number().min(0).max(1).default(0),
  y: z.number().min(0).max(1).default(0),
  width: z.number().positive().max(1).default(1),
  height: z.number().positive().max(1).default(1),
  rotationDegrees: z.number().min(-45).max(45).default(0),
});
export type CropRecipe = z.infer<typeof CropRecipeSchema>;

export const DateStampRecipeSchema = z.object({
  enabled: z.boolean().default(false),
  format: z.enum(['date_only', 'date_time', 'iso']).default('date_only'),
  color: z.string().default('#FF7A18'),
});
export type DateStampRecipe = z.infer<typeof DateStampRecipeSchema>;

export const EditRecipeSchema = z.object({
  schemaVersion: z.number().int().positive().default(1),
  filmProfileId: z.string().max(64).default('ccd-03'),
  filmStrength: z.number().min(0).max(1).default(1),
  filterId: z.string().max(64).default('none'),
  photoMode: z.string().max(64).default('none'),
  paletteId: z.string().max(64).default('none'),
  aspectRatio: z.string().max(32).default('4:3'),
  frameStyle: z.string().max(64).default('none'),
  grainPreset: z.string().max(64).optional(),
  grainDensity: z.number().min(0).max(2).optional(),
  adjustments: AdjustmentValuesSchema.partial().default({}),
  colorTreatment: ColorTreatmentRecipeSchema.optional(),
  crop: CropRecipeSchema.optional(),
  dateStamp: DateStampRecipeSchema.optional(),
  mirrorSelfie: z.boolean().default(false),
});
export type EditRecipe = z.infer<typeof EditRecipeSchema>;

export const ExifMetadataSchema = z.object({
  make: z.string().max(120).optional(),
  model: z.string().max(120).optional(),
  lensModel: z.string().max(120).optional(),
  focalLengthMm: z.number().positive().optional(),
  apertureFNumber: z.number().positive().optional(),
  exposureTimeSec: z.number().positive().optional(),
  shutterSpeedDisplay: z.string().max(32).optional(),
  iso: z.number().int().positive().optional(),
  exposureBiasEv: z.number().optional(),
  whiteBalanceMode: z.string().max(64).optional(),
  flashFired: z.boolean().optional(),
  dateTimeOriginal: z.string().max(64).optional(),
  title: z.string().max(160).optional(),
  caption: z.string().max(1000).optional(),
  tags: z.array(z.string().max(48)).max(32).optional(),
  hasGpsData: z.boolean().optional(),
  gpsStripped: z.boolean().optional(),
});
export type ExifMetadata = z.infer<typeof ExifMetadataSchema>;

export const PhotoSyncStateSchema = z.enum([
  'LOCAL',
  'UPLOADING',
  'SYNCED',
  'FAILED',
  'DELETING',
  'DELETED',
]);
export type PhotoSyncState = z.infer<typeof PhotoSyncStateSchema>;

export const PhotoMetadataSchema = z.object({
  id: z.string(),
  userId: z.string(),
  deviceId: z.string().nullable().optional(),
  uploadId: z.string().nullable().optional(),
  mimeType: z.string(),
  fileSize: z.number().int().nonnegative(),
  originalFileSize: z.number().int().nonnegative().optional(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  aspectRatio: z.string(),
  filmProfileId: z.string(),
  editRecipe: EditRecipeSchema,
  exif: ExifMetadataSchema.optional(),
  isFavorite: z.boolean().default(false),
  captureTimestamp: z.number().int().nullable().optional(),
  platform: PlatformKindSchema.nullable().optional(),
  version: z.number().int().positive(),
  checksumSha256: z.string().nullable().optional(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable().optional(),
  imageUrl: z.string(),
  originalUrl: z.string().optional(),
  thumbnailUrl: z.string(),
});
export type SharedPhotoMetadata = z.infer<typeof PhotoMetadataSchema>;

export const PhotoUpdateRequestSchema = z.object({
  baseVersion: z.number().int().positive(),
  editRecipe: EditRecipeSchema.optional(),
  exif: ExifMetadataSchema.optional(),
  isFavorite: z.boolean().optional(),
  filmProfileId: z.string().max(64).optional(),
});
export type PhotoUpdateRequest = z.infer<typeof PhotoUpdateRequestSchema>;

export const AlbumCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  coverPhotoId: z.string().max(64).optional(),
});
export type AlbumCreate = z.infer<typeof AlbumCreateSchema>;

export const AlbumUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  coverPhotoId: z.string().max(64).nullable().optional(),
  baseVersion: z.number().int().positive().optional(),
});
export type AlbumUpdate = z.infer<typeof AlbumUpdateSchema>;

export const AlbumRecordSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  coverPhotoId: z.string().nullable().optional(),
  photoCount: z.number().int().nonnegative().default(0),
  version: z.number().int().positive(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  deletedAt: z.number().int().nullable().optional(),
});
export type AlbumRecord = z.infer<typeof AlbumRecordSchema>;

export const AlbumPhotoActionSchema = z.object({
  photoId: z.string().min(1).max(64),
});
export type AlbumPhotoAction = z.infer<typeof AlbumPhotoActionSchema>;
