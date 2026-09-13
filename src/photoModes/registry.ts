import { PhotoModeDefinition } from './types';
import { crtFragmentShader } from './crt';
import { oneBitFragmentShader } from './oneBit';
import { receiptPaperFragmentShader } from './receiptPaper';

import { depthMapFragmentShader } from './depthMap';
import { datamoshFragmentShader } from './datamosh';
import { nightVisionFragmentShader } from './nightVision';

export const DEFAULT_PHOTO_MODE_ID = 'none';

/**
 * Single source of truth for ordered Photo Mode presets.
 * Photo Modes represent independent visual treatments and computer vision processing
 * that operate orthogonally to LOOK (filters), PALETTE (grading), and TONE (adjustments).
 */
export const PHOTO_MODE_REGISTRY: readonly PhotoModeDefinition[] = [
  {
    id: 'none',
    name: 'NONE',
    label: 'OFF',
    description: 'Standard camera pipeline (Look / Palette / Tone)',
    category: 'standard',
    icon: 'off',
    processingType: 'shader',
    rendererKind: 'shader',
  },
  {
    id: 'crt',
    name: 'CRT',
    label: 'CRT',
    description: 'Curved cathode ray tube with barrel distortion, scanlines & phosphor bloom',
    category: 'retro',
    icon: 'tv',
    processingType: 'shader',
    rendererKind: 'shader',
    fragmentShader: crtFragmentShader,
    supportsIntensity: true,
  },
  {
    id: '1-bit',
    name: '1-BIT',
    label: '1-BIT',
    description: 'High-contrast binary threshold and Bayer ordered dithering bitmap aesthetics',
    category: 'retro',
    icon: 'grid',
    processingType: 'shader',
    rendererKind: 'shader',
    fragmentShader: oneBitFragmentShader,
    supportsIntensity: true,
  },
  {
    id: 'night-vision',
    name: 'NIGHT VISION',
    label: 'NIGHT VISION',
    description: 'High-gain P43 green phosphor sensor with tube bloom, noise & HUD telemetry',
    category: 'sensor',
    icon: 'eye',
    processingType: 'hybrid',
    rendererKind: 'shader-plus-overlay',
    fragmentShader: nightVisionFragmentShader,
    overlaysHudText: true,
    supportsIntensity: true,
  },
  {
    id: 'receipt',
    name: 'RECEIPT',
    label: 'RECEIPT',
    description: '1-bit Bayer dithered thermal print on textured paper with perforated tear',
    category: 'print',
    icon: 'receipt',
    processingType: 'hybrid',
    rendererKind: 'shader-plus-overlay',
    fragmentShader: receiptPaperFragmentShader,
    defaultAspectRatio: '3:7',
    forceAspectRatio: 3 / 7,
  },
  {
    id: 'depth-map',
    name: 'DEPTH MAP',
    label: 'DEPTH MAP',
    description: 'Simulated LiDAR distance and topological depth gradient',
    category: 'sensor',
    icon: 'layers',
    processingType: 'shader',
    rendererKind: 'shader',
    fragmentShader: depthMapFragmentShader,
    supportsIntensity: true,
  },
  {
    id: 'blob-tracking',
    name: 'BLOB TRACK',
    label: 'BLOB TRACK',
    description: 'Real-time computer vision motion and color blob analysis',
    category: 'vision',
    icon: 'crosshair',
    processingType: 'cpu',
    rendererKind: 'shader-plus-overlay',
    requiresAnalysisCanvas: true,
    requiresCpuProcessing: true,
    overlaysHudText: true,
  },
  {
    id: 'datamosh',
    name: 'DATA MOSH',
    label: 'DATA MOSH',
    description: 'Temporal compression feedback glitch with previous frame smear',
    category: 'experimental',
    icon: 'glitch',
    processingType: 'framebuffer',
    rendererKind: 'shader-multipass',
    fragmentShader: datamoshFragmentShader,
    requiresPreviousFrame: true,
    requiresFramebuffer: true,
    supportsIntensity: true,
  },
] as const;

/**
 * Resolves a Photo Mode definition by its unique identifier or label.
 * Safely falls back to the default mode (NONE / OFF) if the ID is missing or invalid.
 */
export function getPhotoModeById(id?: string | null): PhotoModeDefinition {
  if (!id || typeof id !== 'string') {
    return PHOTO_MODE_REGISTRY[0];
  }
  const normalizedId = id.toLowerCase().trim();
  const mode = PHOTO_MODE_REGISTRY.find(
    (m) =>
      m.id === normalizedId ||
      m.name.toLowerCase() === normalizedId ||
      m.label.toLowerCase() === normalizedId ||
      (m.id === '1-bit' && (normalizedId === '1bit' || normalizedId === 'onebit' || normalizedId === 'one-bit')) ||
      (m.id === 'blob-tracking' && (normalizedId === 'blob-track' || normalizedId === 'blobtrack' || normalizedId === 'blob_tracking')) ||
      (m.id === 'receipt' && (normalizedId === 'receipt-paper' || normalizedId === 'receipt_paper' || normalizedId === 'receipt paper'))
  );
  return mode || PHOTO_MODE_REGISTRY[0];
}
