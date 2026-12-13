import { z } from 'zod';
import { PlatformKindSchema } from './common.js';

export const AndroidHardwareLevelSchema = z.enum([
  'LEGACY',
  'LIMITED',
  'FULL',
  'LEVEL_3',
  'EXTERNAL',
  'UNKNOWN',
]);
export type AndroidHardwareLevel = z.infer<typeof AndroidHardwareLevelSchema>;

export const DeviceCapabilityReportSchema = z.object({
  generatedAt: z.string(),
  platform: PlatformKindSchema,
  userAgentOrModel: z.string(),
  osVersion: z.string().optional(),
  cameraAccessAvailable: z.boolean(),
  hardwareLevel: AndroidHardwareLevelSchema.optional(),
  supportsRawDng: z.boolean(),
  supportsHeif: z.boolean(),
  supportsManualExposure: z.boolean(),
  supportsManualFocus: z.boolean(),
  supportsKelvinWhiteBalance: z.boolean(),
  supportsExposureCompensation: z.boolean(),
  supportsWebGL2: z.boolean().optional(),
  supportsWebGPU: z.boolean().optional(),
  supportsIndexedDB: z.boolean().optional(),
  supportsImageCapture: z.boolean().optional(),
  isStandalonePwa: z.boolean().optional(),
  isIosSafari: z.boolean().optional(),
  lenses: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        facing: z.enum(['front', 'back', 'external']),
        type: z.enum(['ultra-wide', 'wide', 'telephoto', 'macro', 'unknown']),
        focalLengthMm: z.number().optional(),
        minFocusDistanceDiopters: z.number().optional(),
        isoRange: z.tuple([z.number(), z.number()]).nullable().optional(),
        exposureNsRange: z.tuple([z.number(), z.number()]).nullable().optional(),
      })
    )
    .default([]),
  notes: z.array(z.string()).default([]),
});
export type DeviceCapabilityReport = z.infer<typeof DeviceCapabilityReportSchema>;
