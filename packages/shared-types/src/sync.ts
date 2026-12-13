import { z } from 'zod';
import {
  AlbumRecordSchema,
  EditRecipeSchema,
  ExifMetadataSchema,
  PhotoMetadataSchema,
} from './editing.js';
import { UserSettingsSchema } from './settings.js';

export const SyncMutationItemSchema = z.object({
  entityType: z.enum(['photo', 'album']),
  entityId: z.string().min(1).max(64),
  operation: z.enum(['upsert', 'delete']),
  baseVersion: z.number().int().nonnegative(),
  payload: z
    .object({
      editRecipe: EditRecipeSchema.optional(),
      exif: ExifMetadataSchema.optional(),
      isFavorite: z.boolean().optional(),
      name: z.string().optional(),
      description: z.string().nullable().optional(),
    })
    .optional(),
});
export type SyncMutationItem = z.infer<typeof SyncMutationItemSchema>;

export const SyncDeltaRequestSchema = z.object({
  sinceCursor: z.number().int().nonnegative().default(0),
  deviceId: z.string().max(64).optional(),
  mutations: z.array(SyncMutationItemSchema).max(200).default([]),
});
export type SyncDeltaRequest = z.infer<typeof SyncDeltaRequestSchema>;

export const SyncConflictSchema = z.object({
  entityType: z.enum(['photo', 'album']),
  entityId: z.string(),
  clientBaseVersion: z.number().int().nonnegative(),
  serverVersion: z.number().int().positive(),
  reason: z.string(),
  serverRecord: z.union([PhotoMetadataSchema, AlbumRecordSchema]).optional(),
});
export type SyncConflict = z.infer<typeof SyncConflictSchema>;

export const SyncDeltaResponseSchema = z.object({
  nextCursor: z.number().int().nonnegative(),
  photos: z.array(PhotoMetadataSchema),
  deletedPhotoIds: z.array(z.string()),
  albums: z.array(AlbumRecordSchema),
  deletedAlbumIds: z.array(z.string()),
  settings: UserSettingsSchema.nullable().optional(),
  appliedMutations: z.array(z.string()),
  conflicts: z.array(SyncConflictSchema),
});
export type SyncDeltaResponse = z.infer<typeof SyncDeltaResponseSchema>;

export const ResumableUploadInitSchema = z.object({
  uploadId: z.string().min(4).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heif', 'image/x-adobe-dng']),
  totalBytes: z.number().int().positive(),
  chunkSizeBytes: z.number().int().positive().max(10 * 1024 * 1024).default(1024 * 1024),
  totalChunks: z.number().int().positive().max(500),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  editRecipe: EditRecipeSchema.optional(),
  exif: ExifMetadataSchema.optional(),
  aspectRatio: z.string().max(32).optional(),
  filmProfileId: z.string().max(64).optional(),
  captureTimestamp: z.number().int().optional(),
  deviceId: z.string().max(64).optional(),
});
export type ResumableUploadInit = z.infer<typeof ResumableUploadInitSchema>;

export interface ResumableUploadInitResponse {
  uploadId: string;
  chunkSizeBytes: number;
  totalChunks: number;
  receivedChunks: number[];
  expiresAt: number;
}

export const ResumableUploadCompleteSchema = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  stripGps: z.boolean().default(true),
});
export type ResumableUploadComplete = z.infer<typeof ResumableUploadCompleteSchema>;

export interface StorageQuotaStats {
  photoCount: number;
  maxPhotos: number;
  usedBytes: number;
  maxStorageBytes: number;
  remainingBytes: number;
}
