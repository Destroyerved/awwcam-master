import { z } from 'zod';
import { FilmCategorySchema } from '@awwcam/film-profiles';
import { LoginRequestSchema } from '@awwcam/shared-types';

export const idParamSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, { message: 'Invalid ID format.' }),
});

export const albumPhotoParamsSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/),
  photoId: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/),
});

export const uploadIdParamSchema = z.object({
  uploadId: z
    .string()
    .min(4)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
});

export const uploadChunkParamsSchema = z.object({
  uploadId: z
    .string()
    .min(4)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
  index: z.coerce.number().int().min(0).max(500),
});

export const extendedLoginSchema = LoginRequestSchema.extend({
  deviceId: z
    .string()
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
});

export const customFilmProfileCreateSchema = z
  .object({
    id: z
      .string()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    name: z.string().trim().min(1).max(64),
    category: FilmCategorySchema.default('experimental'),
    definition: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough()
  .transform((data) => {
    const { id, name, category, definition, ...rest } = data;
    return {
      id,
      name,
      category,
      definition: definition ?? rest,
    };
  });

export const customFilmProfileUpdateSchema = z
  .object({
    baseVersion: z.number().int().positive().optional(),
    name: z.string().trim().min(1).max(64).optional(),
    category: FilmCategorySchema.optional(),
    definition: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough()
  .transform((data) => {
    const { baseVersion, name, category, definition, ...rest } = data;
    const hasExtra = Object.keys(rest).length > 0;
    return {
      baseVersion,
      name,
      category,
      definition: definition ?? (hasExtra ? rest : undefined),
    };
  });

export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  action: z.string().trim().max(64).optional(),
  userId: z.string().trim().max(64).optional(),
});
