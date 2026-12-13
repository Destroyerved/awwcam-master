import { z } from 'zod';

export const photoIdParamSchema = z.object({
  id: z
    .string()
    .min(1, { message: 'Photo ID is required' })
    .max(64, { message: 'Photo ID must not exceed 64 characters' })
    .regex(/^[a-zA-Z0-9_-]+$/, { message: 'Photo ID must only contain alphanumeric characters, underscores, or dashes' }),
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
  width: z.coerce.number().int().positive({ message: 'width must be a positive integer' }).max(50000).optional(),
  height: z.coerce.number().int().positive({ message: 'height must be a positive integer' }).max(50000).optional(),
  aspectRatio: z.string().max(32).optional(),
  mode: z.string().max(64).default('none'),
  look: z.string().max(64).default('classic'),
  palette: z.string().max(64).default('none'),
  mirrorSelfie: z.preprocess((val) => val === 'true' || val === true || val === 1 || val === '1', z.boolean()).default(false),
  adjustments: z.preprocess((val) => {
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        return undefined;
      }
    }
    return val;
  }, z.record(z.any()).optional()),
  captureTimestamp: z.coerce.number().optional(),
  deviceType: z.string().max(128).optional(),
  createdAt: z.coerce.number().optional(),
});

export const listPhotosQuerySchema = z.object({
  page: z.coerce.number().int().min(1, { message: 'page must be >= 1' }).default(1),
  limit: z.coerce.number().int().min(1, { message: 'limit must be >= 1' }).max(50, { message: 'limit must be <= 50' }).default(20),
  offset: z.coerce.number().int().min(0).optional(),
});

export const syncManifestBodySchema = z.object({
  clientPhotoIds: z
    .array(
      z.string().max(64).regex(/^[a-zA-Z0-9_-]+$/)
    )
    .max(1000, { message: 'Cannot reconcile more than 1000 photo IDs in a single batch' })
    .default([]),
});
