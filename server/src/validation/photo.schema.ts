import { z } from 'zod';

export const createPhotoBodySchema = z.object({
  id: z.string().optional(),
  width: z.coerce.number().int().positive({ message: 'width must be a positive integer' }),
  height: z.coerce.number().int().positive({ message: 'height must be a positive integer' }),
  aspectRatio: z.string().default('4:3'),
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
  createdAt: z.coerce.number().optional(),
});

export const listPhotosQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const syncManifestBodySchema = z.object({
  clientPhotoIds: z.array(z.string()).default([]),
});

export const photoIdParamSchema = z.object({
  id: z.string().min(1, { message: 'Photo ID is required' }),
});
