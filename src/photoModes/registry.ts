import { PhotoModeDefinition } from './types';
import { crtFragmentShader } from './crt';
import { receiptPaperFragmentShader } from './receiptPaper';
import { depthMapFragmentShader } from './depthMap';
import { datamoshFragmentShader } from './datamosh';
import { nightVisionFragmentShader } from './nightVision';

export const DEFAULT_PHOTO_MODE_ID = 'none';

/**
 * Single source of truth for ordered Photo Mode presets.
 * Photo Modes represent heavy visual treatments that may override the tone shader pipeline,
 * use previous-frame feedback, or mount CPU-side analysis canvases.
 */
export const PHOTO_MODE_REGISTRY: readonly PhotoModeDefinition[] = [
  {
    id: 'none',
    label: 'OFF',
    description: 'Standard camera pipeline (Look / Palette / Tone)',
    rendererKind: 'shader',
  },
  {
    id: 'crt',
    label: 'CRT',
    description: 'Curved cathode ray tube with barrel distortion, scanlines & phosphor bloom',
    rendererKind: 'shader',
    fragmentShader: crtFragmentShader,
  },
  {
    id: 'night-vision',
    label: 'NIGHT VISION',
    description: 'High-gain P43 green phosphor sensor with tube bloom & noise',
    rendererKind: 'shader',
    fragmentShader: nightVisionFragmentShader,
  },
  {
    id: 'datamosh',
    label: 'DATAMOSH',
    description: 'Temporal compression feedback glitch with previous frame smear',
    rendererKind: 'shader-multipass',
    fragmentShader: datamoshFragmentShader,
    requiresPreviousFrame: true,
  },
  {
    id: 'receipt',
    label: 'RECEIPT PAPER',
    description: '1-bit Bayer dithered thermal print on textured paper',
    rendererKind: 'shader-plus-overlay',
    fragmentShader: receiptPaperFragmentShader,
    defaultAspectRatio: '3:7',
  },
  {
    id: 'depth-map',
    label: 'DEPTH MAP',
    description: 'Simulated LiDAR / depth field gradient (estimated, not measured)',
    rendererKind: 'shader',
    fragmentShader: depthMapFragmentShader,
  },
  {
    id: 'blob-tracking',
    label: 'BLOB TRACKER',
    description: 'Real-time computer vision motion and color blob analysis',
    rendererKind: 'shader-plus-overlay',
    requiresAnalysisCanvas: true,
  },
] as const;

/**
 * Resolves a Photo Mode definition by its unique identifier.
 * Safely falls back to the default mode (OFF / none) if the ID is missing or invalid.
 */
export function getPhotoModeById(id?: string | null): PhotoModeDefinition {
  if (!id || typeof id !== 'string') {
    return PHOTO_MODE_REGISTRY[0];
  }
  const normalizedId = id.toLowerCase().trim();
  const mode = PHOTO_MODE_REGISTRY.find(
    (m) =>
      m.id === normalizedId ||
      m.label.toLowerCase() === normalizedId ||
      (m.id === 'receipt' && (normalizedId === 'receipt-paper' || normalizedId === 'receipt_paper'))
  );
  return mode || PHOTO_MODE_REGISTRY[0];
}
