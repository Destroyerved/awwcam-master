import { AspectRatio, OutputResolution, CustomDimensions } from '../types/capture';
import { FORMAT_PRESETS } from './formatPresets';

/**
 * Maximum edge constraints for standard and high resolution presets.
 */
export const RESOLUTION_CAPS: Record<OutputResolution, number> = {
  standard: 1280,
  high: 1920,
  maximum: Infinity,
};

/**
 * Converts a string aspect ratio to its numeric value (width / height).
 * Handles all standard, cinema, IMAX, portrait presets, custom dimensions, and camera native ratio.
 */
export function aspectRatioToNumeric(
  ratio: AspectRatio | string,
  nativeWidth?: number,
  nativeHeight?: number,
  customDimensions?: CustomDimensions
): number {
  if (ratio === 'original') {
    if (nativeWidth && nativeHeight && nativeWidth > 0 && nativeHeight > 0) {
      return nativeWidth / nativeHeight;
    }
    return 4 / 3;
  }

  if (ratio === 'custom') {
    if (customDimensions && customDimensions.width > 0 && customDimensions.height > 0) {
      return customDimensions.width / customDimensions.height;
    }
    return 1.0;
  }

  // Check defined presets first
  const preset = FORMAT_PRESETS.find((p) => p.id === ratio || p.ratio === ratio);
  if (preset && typeof preset.numericRatio === 'number') {
    return preset.numericRatio;
  }

  // Handle specific fractions and decimals
  switch (ratio) {
    case '1:1':
      return 1.0;
    case '4:3':
      return 4 / 3;
    case '5:4':
      return 5 / 4;
    case '3:2':
      return 3 / 2;
    case '16:9':
      return 16 / 9;
    case '3:4':
      return 3 / 4;
    case '2:3':
      return 2 / 3;
    case '4:5':
      return 4 / 5;
    case '9:16':
      return 9 / 16;
    case '1.33:1':
      return 1.33;
    case '1.37:1':
      return 1.37;
    case '1.66:1':
      return 1.66;
    case '1.85:1':
      return 1.85;
    case '2:1':
      return 2.0;
    case '1.43:1':
      return 1.43;
    case '1.90:1':
      return 1.90;
    case '2.20:1':
      return 2.20;
    case '2.35:1':
      return 2.35;
    case '2.39:1':
      return 2.39;
    case '2.55:1':
      return 2.55;
    case '2.76:1':
      return 2.76;
    case '3:1':
      return 3.0;
    case '3:7':
      return 3 / 7;
    case '9:21':
      return 9 / 21;
    default:
      break;
  }

  // Generic ratio parser: "W:H" or "W/H"
  if (typeof ratio === 'string' && (ratio.includes(':') || ratio.includes('/'))) {
    const separator = ratio.includes(':') ? ':' : '/';
    const parts = ratio.split(separator);
    const w = parseFloat(parts[0]);
    const h = parseFloat(parts[1]);
    if (!isNaN(w) && !isNaN(h) && h > 0) {
      return w / h;
    }
  }

  // Numeric string like "1.43"
  const parsed = parseFloat(ratio);
  if (!isNaN(parsed) && parsed > 0) {
    return parsed;
  }

  return 4 / 3;
}

export interface CropPosition {
  x: number; // 0.0 (left) to 1.0 (right), 0.5 = center
  y: number; // 0.0 (top) to 1.0 (bottom), 0.5 = center
}

/**
 * Computes a crop rectangle for the given source dimensions and aspect ratio.
 * Supports configurable center or offset crop position.
 * Returns source coordinates { sx, sy, sw, sh } for use with drawImage or equivalent.
 */
export function computeCropRect(
  videoWidth: number,
  videoHeight: number,
  ratio: AspectRatio | string,
  customDimensions?: CustomDimensions,
  cropPosition?: CropPosition
): { sx: number; sy: number; sw: number; sh: number } {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { sx: 0, sy: 0, sw: 0, sh: 0 };
  }

  if (ratio === 'original') {
    return { sx: 0, sy: 0, sw: videoWidth, sh: videoHeight };
  }

  const targetAR = aspectRatioToNumeric(ratio, videoWidth, videoHeight, customDimensions);
  const sourceAR = videoWidth / videoHeight;

  let sw: number;
  let sh: number;

  if (Math.abs(sourceAR - targetAR) < 0.0001) {
    return { sx: 0, sy: 0, sw: videoWidth, sh: videoHeight };
  }

  if (sourceAR > targetAR) {
    // Source is wider than target — crop width (pillarbox)
    sh = videoHeight;
    sw = Math.round(videoHeight * targetAR);
  } else {
    // Source is taller than target — crop height (letterbox)
    sw = videoWidth;
    sh = Math.round(videoWidth / targetAR);
  }

  // Ensure dimensions don't exceed source
  sw = Math.min(sw, videoWidth);
  sh = Math.min(sh, videoHeight);

  // Calculate crop origin according to crop position (defaults to 0.5 = center)
  const posX = cropPosition?.x ?? 0.5;
  const posY = cropPosition?.y ?? 0.5;
  const sx = Math.max(0, Math.min(videoWidth - sw, Math.round((videoWidth - sw) * posX)));
  const sy = Math.max(0, Math.min(videoHeight - sh, Math.round((videoHeight - sh) * posY)));

  return { sx, sy, sw, sh };
}

/**
 * Calculates final output dimensions preserving cropped aspect ratio
 * under outputResolution caps without ever upscaling beyond actual detail.
 */
export function calculateOutputDimensions(
  cropWidth: number,
  cropHeight: number,
  resolution: OutputResolution = 'maximum'
): { width: number; height: number } {
  if (cropWidth <= 0 || cropHeight <= 0) {
    return { width: 0, height: 0 };
  }

  const maxCap = RESOLUTION_CAPS[resolution] ?? Infinity;
  const longestEdge = Math.max(cropWidth, cropHeight);

  // Never upscale beyond actual available detail
  if (longestEdge <= maxCap) {
    return { width: Math.round(cropWidth), height: Math.round(cropHeight) };
  }

  const scale = maxCap / longestEdge;
  return {
    width: Math.round(cropWidth * scale),
    height: Math.round(cropHeight * scale),
  };
}

/**
 * Generates a filename in the format: mono-YYYY-MM-DD-HH-mm-ss.jpg
 */
export function generateFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');

  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  const day = pad(now.getDate());
  const hours = pad(now.getHours());
  const minutes = pad(now.getMinutes());
  const seconds = pad(now.getSeconds());

  return `awwcam-${year}-${month}-${day}-${hours}-${minutes}-${seconds}.jpg`;
}
