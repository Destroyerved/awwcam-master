import { z } from 'zod';

export const createPhotoBodySchema = z.object({
  id: z.string().optional(),
  uploadId: z.string().optional(),
  width: z.coerce.number().int().positive({ message: 'width must be a positive integer' }).optional(),
  height: z.coerce.number().int().positive({ message: 'height must be a positive integer' }).optional(),
  aspectRatio: z.string().optional(),
  mode: z.string().default('none'),
  look: z.string().default('classic'),
  palette: z.string().default('none'),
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
  deviceType: z.string().optional(),
  createdAt: z.coerce.number().optional(),
});

export const listPhotosQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).optional(),
});

export const syncManifestBodySchema = z.object({
  clientPhotoIds: z.array(z.string()).default([]),
});

export const photoIdParamSchema = z.object({
  id: z.string().min(1, { message: 'Photo ID is required' }),
});
