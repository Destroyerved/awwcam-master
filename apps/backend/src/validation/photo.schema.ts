import { z } from 'zod';
import {
  EditRecipeSchema,
  ExifMetadataSchema,
  PlatformKindSchema,
} from '@awwcam/shared-types';

function jsonFieldPreprocess(val: unknown): unknown {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed);
    } catch {
      return val; // Let Zod fail with validation error on malformed JSON string
    }
  }
  return val;
}

function optionalBoolPreprocess(val: unknown): unknown {
  if (val === undefined || val === null || val === '') return undefined;
  if (val === true || val === 'true' || val === 1 || val === '1') return true;
  if (val === false || val === 'false' || val === 0 || val === '0') return false;
  return val;
}

export const photoIdParamSchema = z.object({
  id: z
    .string()
    .min(1, { message: 'Photo ID is required' })
    .max(64, { message: 'Photo ID must not exceed 64 characters' })
    .regex(/^[a-zA-Z0-9_-]+$/, {
      message: 'Photo ID must only contain alphanumeric characters, underscores, or dashes',
    }),
});

export const createPhotoBodySchema = z.object({
  id: z
    .string()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  uploadId: z
    .string()
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  deviceId: z
    .string()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  width: z.coerce
    .number()
    .int()
    .positive({ message: 'width must be a positive integer' })
    .max(50000)
    .optional(),
  height: z.coerce
    .number()
    .int()
    .positive({ message: 'height must be a positive integer' })
    .max(50000)
    .optional(),
  aspectRatio: z.string().max(32).optional(),
  filmProfileId: z.string().max(64).optional(),
  editRecipe: z.preprocess(jsonFieldPreprocess, EditRecipeSchema.optional()),
  exif: z.preprocess(jsonFieldPreprocess, ExifMetadataSchema.optional()),
  isFavorite: z.preprocess(optionalBoolPreprocess, z.boolean().optional()),
  captureTimestamp: z.coerce.number().int().optional(),
  platform: PlatformKindSchema.optional(),
  stripGps: z.preprocess(optionalBoolPreprocess, z.boolean().optional()),
  checksumSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .optional(),
  createdAt: z.coerce.number().int().optional(),
  // Legacy flat fields preserved for backwards compatibility
  mode: z.string().max(64).optional(),
  look: z.string().max(64).optional(),
  palette: z.string().max(64).optional(),
  mirrorSelfie: z.preprocess(optionalBoolPreprocess, z.boolean().optional()),
  adjustments: z.preprocess(jsonFieldPreprocess, z.record(z.string(), z.unknown()).optional()),
});

export const listPhotosQuerySchema = z.object({
  page: z.coerce.number().int().min(1, { message: 'page must be >= 1' }).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, { message: 'limit must be >= 1' })
    .max(50, { message: 'limit must be <= 50' })
    .default(20),
  albumId: z
    .string()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
  filmProfileId: z.string().max(64).optional(),
  favorite: z.preprocess(optionalBoolPreprocess, z.boolean().optional()),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
});

export const syncManifestBodySchema = z.object({
  clientPhotoIds: z
    .array(z.string().max(64).regex(/^[a-zA-Z0-9_-]+$/))
    .max(1000, { message: 'Cannot reconcile more than 1000 photo IDs in a single batch' })
    .default([]),
});
