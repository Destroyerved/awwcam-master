import { z } from 'zod';

export const CameraControlCategorySchema = z.enum([
  'EXPOSURE',
  'FOCUS',
  'WHITE_BALANCE',
  'LENS_OPTICS',
  'IMAGE_FORMAT',
  'IMAGE_PROCESSING',
  'COMPOSITION',
  'CAPTURE',
]);
export type CameraControlCategory = z.infer<typeof CameraControlCategorySchema>;

export const ControlPresetIdSchema = z.enum([
  'beginner',
  'street',
  'portrait',
  'night',
  'professional',
  'custom',
]);
export type ControlPresetId = z.infer<typeof ControlPresetIdSchema>;

export const CameraControlLayoutSchema = z.object({
  presetId: ControlPresetIdSchema.default('professional'),
  presetName: z.string().trim().min(1).max(64).default('Professional'),
  enabledControls: z.array(z.string().max(64)).default([]),
  orderedControls: z.array(z.string().max(64)).default([]),
  quickAccessControls: z.array(z.string().max(64)).default([]),
  hideAdvancedControls: z.boolean().default(false),
});
export type CameraControlLayout = z.infer<typeof CameraControlLayoutSchema>;

export const UserSettingsSchema = z.object({
  defaultFilmProfileId: z.string().max(64).default('ccd-03'),
  defaultAspectRatio: z.string().max(32).default('4:3'),
  stripGpsOnUpload: z.boolean().default(true),
  saveOriginalCopy: z.boolean().default(true),
  favoriteProfileIds: z.array(z.string().max(64)).default([]),
  perDeviceControlLayouts: z.record(z.string(), CameraControlLayoutSchema).default({}),
  customControlPresets: z.record(z.string(), CameraControlLayoutSchema).default({}),
  version: z.number().int().positive().default(1),
  updatedAt: z.number().int().optional(),
});
export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const UserSettingsUpdateSchema = z.object({
  baseVersion: z.number().int().positive().optional(),
  defaultFilmProfileId: z.string().max(64).optional(),
  defaultAspectRatio: z.string().max(32).optional(),
  stripGpsOnUpload: z.boolean().optional(),
  saveOriginalCopy: z.boolean().optional(),
  favoriteProfileIds: z.array(z.string().max(64)).optional(),
  perDeviceControlLayouts: z.record(z.string(), CameraControlLayoutSchema).optional(),
  customControlPresets: z.record(z.string(), CameraControlLayoutSchema).optional(),
});
export type UserSettingsUpdate = z.infer<typeof UserSettingsUpdateSchema>;
