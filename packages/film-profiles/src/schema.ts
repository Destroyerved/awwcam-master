import { z } from 'zod';

export const FILM_CATEGORIES = [
  'analog',
  'vintage',
  'cinematic',
  'disposable',
  'retro',
  'black-and-white',
  'experimental',
  'natural',
] as const;

export const FilmCategorySchema = z.enum(FILM_CATEGORIES);
export type FilmCategory = z.infer<typeof FilmCategorySchema>;

export const FILM_PROCESSING_STAGES = [
  'colorMatrix',
  'whiteBalance',
  'toneCurve',
  'halation',
  'bloom',
  'grain',
  'vignette',
  'lightLeak',
  'chromaticAberration',
  'lensDistortion',
  'sharpening',
  'jpegArtifacts',
  'dateStamp',
] as const;

export const FilmProcessingStageSchema = z.enum(FILM_PROCESSING_STAGES);
export type FilmProcessingStage = z.infer<typeof FilmProcessingStageSchema>;

const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
const Mat3Schema = z.tuple([
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
]);

export const ToneCurveConfigSchema = z.object({
  blackPoint: z.number().min(0).max(0.5),
  whitePoint: z.number().min(0.5).max(1.0),
  gamma: z.number().min(0.4).max(2.5),
  shadows: z.number().min(-0.5).max(0.5),
  midtones: z.number().min(-0.5).max(0.5),
  highlights: z.number().min(-0.5).max(0.5),
  fade: z.number().min(0).max(0.35),
});
export type ToneCurveConfig = z.infer<typeof ToneCurveConfigSchema>;

export const GrainConfigSchema = z.object({
  amount: z.number().min(0).max(0.3),
  size: z.number().min(0.5).max(4.0),
  roughness: z.number().min(0).max(1.0),
});
export type GrainConfig = z.infer<typeof GrainConfigSchema>;

export const HalationConfigSchema = z.object({
  strength: z.number().min(0).max(1.0),
  threshold: z.number().min(0.3).max(1.0),
  radius: z.number().min(1).max(32),
  color: Vec3Schema,
});
export type HalationConfig = z.infer<typeof HalationConfigSchema>;

export const BloomConfigSchema = z.object({
  strength: z.number().min(0).max(1.0),
  threshold: z.number().min(0.3).max(1.0),
  radius: z.number().min(1).max(32),
});
export type BloomConfig = z.infer<typeof BloomConfigSchema>;

export const VignetteConfigSchema = z.object({
  strength: z.number().min(0).max(1.0),
  radius: z.number().min(0.1).max(1.0),
  softness: z.number().min(0.05).max(1.0),
});
export type VignetteConfig = z.infer<typeof VignetteConfigSchema>;

export const LightLeakConfigSchema = z.object({
  strength: z.number().min(0).max(1.0),
  color: Vec3Schema,
  corner: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});
export type LightLeakConfig = z.infer<typeof LightLeakConfigSchema>;

export const SwatchConfigSchema = z.object({
  background: z.string().min(1),
  label: z.string().min(1),
  ink: z.string().min(1),
});
export type SwatchConfig = z.infer<typeof SwatchConfigSchema>;

export const FilmProfileSchema = z.object({
  id: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  code: z.string().min(1).max(8),
  name: z.string().min(1).max(64),
  title: z.string().min(1).max(80),
  mark: z.string().min(1).max(64),
  category: FilmCategorySchema,
  engineGroup: z.enum(['ccd', 'film']),
  description: z.string().min(1).max(240),
  aspectRatio: z.number().positive(),
  format: z.enum(['4:3', '3:2', '1:1', '16:9', '3:4', '4:5']),
  colorMatrix: Mat3Schema,
  whiteBalance: Vec3Schema,
  toneCurve: ToneCurveConfigSchema,
  contrast: z.number().min(0.4).max(2.2),
  saturation: z.number().min(0).max(2.2),
  highlightResponse: z.number().min(0.5).max(1.0),
  shadowResponse: z.number().min(-0.3).max(0.3),
  grain: GrainConfigSchema,
  halation: HalationConfigSchema,
  bloom: BloomConfigSchema,
  vignette: VignetteConfigSchema,
  lightLeak: LightLeakConfigSchema,
  shadowTint: Vec3Schema,
  highlightTint: Vec3Schema,
  sharpening: z.number().min(0).max(1.5),
  noise: z.number().min(0).max(0.5),
  jpegStrength: z.number().min(0).max(1.0),
  lensDistortion: z.number().min(0).max(0.2),
  chromaticAberration: z.number().min(0).max(0.05),
  flashProfile: z.number().min(0).max(1.0),
  dateStampSupport: z.boolean(),
  monochrome: z.boolean(),
  lutRef: z.string().nullable(),
  defaultStrength: z.number().min(0).max(1.0),
  supportedStages: z.array(FilmProcessingStageSchema).min(1),
  swatch: SwatchConfigSchema,
});
export type FilmProfile = z.infer<typeof FilmProfileSchema>;

export const FilmProfileCatalogSchema = z.object({
  schemaVersion: z.number().int().positive(),
  profiles: z.array(FilmProfileSchema).min(1),
});
export type FilmProfileCatalog = z.infer<typeof FilmProfileCatalogSchema>;

export function validateFilmProfileCatalog(raw: unknown): FilmProfileCatalog {
  return FilmProfileCatalogSchema.parse(raw);
}
