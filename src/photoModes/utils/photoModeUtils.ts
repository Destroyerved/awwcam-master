import { PhotoModeDefinition } from '../types';
import { PHOTO_MODE_REGISTRY, DEFAULT_PHOTO_MODE_ID, getPhotoModeById } from '../registry';

/**
 * Validates a Photo Mode ID and returns the corresponding definition,
 * safely falling back to NONE (default) if the mode is unknown or unsupported.
 */
export function validatePhotoMode(id?: string | null): PhotoModeDefinition {
  return getPhotoModeById(id);
}

/**
 * Checks whether a Photo Mode requires previous-frame temporal buffers (e.g. Datamosh).
 */
export function doesModeRequirePreviousFrame(id: string): boolean {
  const def = getPhotoModeById(id);
  return def.requiresPreviousFrame === true;
}

/**
 * Checks whether a Photo Mode requires CPU-side computer vision analysis (e.g. Blob Tracking).
 */
export function doesModeRequireAnalysis(id: string): boolean {
  const def = getPhotoModeById(id);
  return def.requiresAnalysisCanvas === true || def.requiresCpuProcessing === true;
}

/**
 * Resolves the aspect ratio for a photo mode, applying any forced ratio (e.g. 3:7 for Receipt Paper).
 */
export function resolvePhotoModeAspectRatio(id: string, fallbackRatio = '4:3'): string {
  const def = getPhotoModeById(id);
  return def.defaultAspectRatio || fallbackRatio;
}
