import { RGBColor } from '../../types/filter';
import {
  ColorTreatmentType,
  MonochromeSettings,
  DuotoneSettings,
  DEFAULT_MONOCHROME_SETTINGS,
  DEFAULT_DUOTONE_SETTINGS,
} from '../../types/colorTreatment';
import { hexToRgbNormalized, rgbNormalizedToHex, TINT_REGISTRY } from '../tints';

export { hexToRgbNormalized, rgbNormalizedToHex };

/**
 * Calculates Rec. 709 linear perceived luminance from normalized RGB values.
 */
export function calculateLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Remaps luminance across black and white clipping points.
 */
export function remapLevels(lum: number, blackPoint: number, whitePoint: number): number {
  const safeRange = Math.max(whitePoint - blackPoint, 0.0001);
  return Math.min(1.0, Math.max(0.0, (lum - blackPoint) / safeRange));
}

/**
 * Applies contrast centered around the 0.5 midpoint.
 */
export function applyContrast(lum: number, contrast: number): number {
  return Math.min(1.0, Math.max(0.0, (lum - 0.5) * contrast + 0.5));
}

export interface HsvColor {
  hue: number;        // 0..360
  saturation: number; // 0..1
  value: number;      // 0..1
}

/**
 * Converts HSV values to normalized [0..1] RGB floats.
 */
export function hsvToRgbNormalized(h: number, s: number, v: number): RGBColor {
  const normH = ((h % 360) + 360) % 360;
  const sat = Math.min(1.0, Math.max(0.0, s));
  const val = Math.min(1.0, Math.max(0.0, v));

  const c = val * sat;
  const hPrime = normH / 60;
  const x = c * (1 - Math.abs((hPrime % 2) - 1));

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hPrime >= 0 && hPrime < 1) {
    r1 = c; g1 = x; b1 = 0;
  } else if (hPrime >= 1 && hPrime < 2) {
    r1 = x; g1 = c; b1 = 0;
  } else if (hPrime >= 2 && hPrime < 3) {
    r1 = 0; g1 = c; b1 = x;
  } else if (hPrime >= 3 && hPrime < 4) {
    r1 = 0; g1 = x; b1 = c;
  } else if (hPrime >= 4 && hPrime < 5) {
    r1 = x; g1 = 0; b1 = c;
  } else if (hPrime >= 5 && hPrime <= 6) {
    r1 = c; g1 = 0; b1 = x;
  }

  const m = val - c;
  return [
    Math.min(1.0, Math.max(0.0, r1 + m)),
    Math.min(1.0, Math.max(0.0, g1 + m)),
    Math.min(1.0, Math.max(0.0, b1 + m)),
  ];
}

/**
 * Converts normalized [0..1] RGB color values to HSV.
 */
export function rgbNormalizedToHsv(rgb: RGBColor): HsvColor {
  const r = Math.min(1.0, Math.max(0.0, rgb[0]));
  const g = Math.min(1.0, Math.max(0.0, rgb[1]));
  const b = Math.min(1.0, Math.max(0.0, rgb[2]));

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) {
      h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
    } else if (max === g) {
      h = ((b - r) / delta + 2) * 60;
    } else {
      h = ((r - g) / delta + 4) * 60;
    }
  }

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return {
    hue: Math.round(((h % 360) + 360) % 360),
    saturation: Math.min(1.0, Math.max(0.0, s)),
    value: Math.min(1.0, Math.max(0.0, v)),
  };
}

/**
 * Normalizes user-entered hex string.
 * Supports #RRGGBB, RRGGBB, #RGB, RGB.
 * Returns uppercase #RRGGBB, or null if invalid.
 */
export function normalizeHex(input: string): string | null {
  if (!input) return null;
  const clean = input.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    const full = clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
    return `#${full}`;
  }
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return null;
}

/**
 * Checks whether an input string represents a valid 3- or 6-digit hex color.
 */
export function isValidHex(input: string): boolean {
  return normalizeHex(input) !== null;
}

/**
 * Generates an unlabeled field of color swatches derived from the given hue,
 * spanning variations in saturation and brightness.
 */
export function generateHueTonalPalette(hue: number): string[] {
  const normHue = ((hue % 360) + 360) % 360;
  const steps: [number, number][] = [
    [0.15, 0.95], // Light airy tint
    [0.35, 0.92], // Soft pastel
    [0.60, 0.90], // Medium vibrant
    [0.85, 0.95], // Rich high-chroma
    [1.00, 1.00], // Pure hue
    [0.90, 0.75], // Deep tone
    [0.85, 0.55], // Dark tone
    [0.90, 0.35], // Midnight shade
    [0.40, 0.60], // Muted slate undertone
    [0.25, 0.30], // Deep charcoal shadow
  ];

  return steps.map(([s, v]) => hsvToHex(normHue, s, v));
}

/**
 * Converts HSV values to an uppercase 6-character hex string.
 */
export function hsvToHex(h: number, s: number, v: number): string {
  const rgb = hsvToRgbNormalized(h, s, v);
  return rgbNormalizedToHex(rgb);
}

/**
 * Converts a hex string into HSV values.
 */
export function hexToHsv(hex: string): HsvColor {
  const rgb = hexToRgbNormalized(hex);
  return rgbNormalizedToHsv(rgb);
}

/**
 * Evaluates single-tint Monochrome treatment for a normalized RGB pixel.
 * Preserves shadows, midtones, and highlights while applying the tint.
 * Produces neutral grayscale when no tint color is selected or strength is 0.
 */
export function computeMonochromeColor(
  rgb: RGBColor,
  settings: MonochromeSettings = DEFAULT_MONOCHROME_SETTINGS
): RGBColor {
  const baseL = calculateLuminance(rgb[0], rgb[1], rgb[2]);
  const levelL = remapLevels(baseL, settings.blackPoint, settings.whitePoint);
  const finalL = applyContrast(levelL, settings.contrast);

  const cleanColor = (settings.color || '').trim();
  const strength = Math.min(1.0, Math.max(0.0, settings.strength));

  // Neutral grayscale fallback
  if (!cleanColor || strength <= 0.0001) {
    return [finalL, finalL, finalL];
  }

  const tintRgb = hexToRgbNormalized(cleanColor);

  // Three-zone luminance preservation:
  // - Shadows (L < 0.5): ramp from black (0,0,0) to tint
  // - Highlights (L >= 0.5): ramp from tint to white (1,1,1)
  let tintedR: number;
  let tintedG: number;
  let tintedB: number;

  if (finalL < 0.5) {
    const factor = finalL * 2.0;
    tintedR = tintRgb[0] * factor;
    tintedG = tintRgb[1] * factor;
    tintedB = tintRgb[2] * factor;
  } else {
    const factor = (finalL - 0.5) * 2.0;
    tintedR = tintRgb[0] + (1.0 - tintRgb[0]) * factor;
    tintedG = tintRgb[1] + (1.0 - tintRgb[1]) * factor;
    tintedB = tintRgb[2] + (1.0 - tintRgb[2]) * factor;
  }

  // Blend between neutral grayscale and tinted result by strength
  return [
    finalL * (1.0 - strength) + tintedR * strength,
    finalL * (1.0 - strength) + tintedG * strength,
    finalL * (1.0 - strength) + tintedB * strength,
  ];
}

/**
 * Evaluates the exponential midpoint gamma curve for smooth Duotone blending.
 * When lum equals midpoint, returns 0.5.
 */
export function computeDuotoneMidpointFactor(lum: number, midpoint: number): number {
  const safeLum = Math.min(1.0, Math.max(0.0, lum));
  if (safeLum <= 0.0) return 0.0;
  if (safeLum >= 1.0) return 1.0;

  const m = Math.min(0.95, Math.max(0.05, midpoint));
  const gamma = Math.log(0.5) / Math.log(m);
  return Math.min(1.0, Math.max(0.0, Math.pow(safeLum, gamma)));
}

/**
 * Evaluates Duotone treatment for a normalized RGB pixel.
 * Maps shadows to shadowColor and highlights to highlightColor smoothly across the tonal midpoint.
 */
export function computeDuotoneColor(
  rgb: RGBColor,
  settings: DuotoneSettings = DEFAULT_DUOTONE_SETTINGS
): RGBColor {
  const baseL = calculateLuminance(rgb[0], rgb[1], rgb[2]);
  const levelL = remapLevels(baseL, settings.blackPoint, settings.whitePoint);
  const finalL = applyContrast(levelL, settings.contrast);

  const t = computeDuotoneMidpointFactor(finalL, settings.midpoint);
  const shadowRgb = hexToRgbNormalized(settings.shadowColor || '#000000');
  const highlightRgb = hexToRgbNormalized(settings.highlightColor || '#FFFFFF');

  // Interpolate between shadow and highlight colors
  const duotoneR = shadowRgb[0] * (1.0 - t) + highlightRgb[0] * t;
  const duotoneG = shadowRgb[1] * (1.0 - t) + highlightRgb[1] * t;
  const duotoneB = shadowRgb[2] * (1.0 - t) + highlightRgb[2] * t;

  const strength = Math.min(1.0, Math.max(0.0, settings.strength));

  // Blend between original RGB and duotone mapped color
  return [
    rgb[0] * (1.0 - strength) + duotoneR * strength,
    rgb[1] * (1.0 - strength) + duotoneG * strength,
    rgb[2] * (1.0 - strength) + duotoneB * strength,
  ];
}

/**
 * Migrates a legacy named duotone preset identifier (e.g. from TINT_REGISTRY)
 * into independent, editable Color Treatment settings.
 */
export function migrateLegacyTintToColorTreatment(
  legacyTintId: string,
  intensity = 1.0
): {
  type: ColorTreatmentType;
  monochrome?: MonochromeSettings;
  duotone?: DuotoneSettings;
} {
  const normalized = (legacyTintId || 'neutral').toLowerCase().trim();

  if (normalized === 'none' || normalized === 'neutral') {
    return {
      type: 'monochrome',
      monochrome: {
        color: '', // Neutral grayscale
        strength: 0.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      },
    };
  }

  const found = TINT_REGISTRY.find(
    (t) => t.id === normalized || t.label.toLowerCase() === normalized
  );

  if (found) {
    return {
      type: 'duotone',
      duotone: {
        shadowColor: found.shadowHex || rgbNormalizedToHex(found.shadowColor),
        highlightColor: found.highlightHex || rgbNormalizedToHex(found.highlightColor),
        strength: Math.min(1.0, Math.max(0.0, intensity)),
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      },
    };
  }

  return {
    type: 'none',
  };
}
