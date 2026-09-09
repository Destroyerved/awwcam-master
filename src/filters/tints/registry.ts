export type RGBColor = [number, number, number];

export interface TintDefinition {
  id: string;
  label: string;
  shadowHex: string;
  highlightHex: string;
  shadowColor: RGBColor;
  highlightColor: RGBColor;
  description?: string;
}

export interface CustomTintValues {
  hue: number; // 0–360°
  depth: number; // 0–100% (how dark the shadow color goes)
  warmth: number; // 0–100% (how saturated shadows are vs. how neutral highlights stay)
}

export const DEFAULT_CUSTOM_TINT: CustomTintValues = {
  hue: 35, // Amber/sepia warm tone default
  depth: 50,
  warmth: 50,
};

export const CUSTOM_TINT_ID = 'custom';

/**
 * Converts a 6-character hex color (with or without #) to normalized [0.0..1.0] RGB values.
 */
export function hexToRgbNormalized(hex: string): RGBColor {
  const clean = hex.replace('#', '').trim();
  const num = parseInt(clean, 16);
  const r = ((num >> 16) & 255) / 255.0;
  const g = ((num >> 8) & 255) / 255.0;
  const b = (num & 255) / 255.0;
  return [r, g, b];
}

/**
 * Converts normalized [0.0..1.0] RGB values to an uppercase 6-character hex string with leading #.
 */
export function rgbNormalizedToHex(rgb: RGBColor): string {
  const r = Math.round(Math.min(1.0, Math.max(0.0, rgb[0])) * 255);
  const g = Math.round(Math.min(1.0, Math.max(0.0, rgb[1])) * 255);
  const b = Math.round(Math.min(1.0, Math.max(0.0, rgb[2])) * 255);
  const hex = ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
  return `#${hex}`;
}

/**
 * Converts HSL color values to normalized [0.0..1.0] RGB floats.
 *
 * @param h Hue in degrees [0..360]
 * @param s Saturation in [0.0..1.0]
 * @param l Lightness in [0.0..1.0]
 */
export function hslToRgbNormalized(h: number, s: number, l: number): RGBColor {
  const normH = ((h % 360) + 360) % 360;
  const normS = Math.min(1.0, Math.max(0.0, s));
  const normL = Math.min(1.0, Math.max(0.0, l));

  const c = (1 - Math.abs(2 * normL - 1)) * normS;
  const hPrime = normH / 60;
  const x = c * (1 - Math.abs((hPrime % 2) - 1));

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (hPrime >= 0 && hPrime < 1) {
    r1 = c;
    g1 = x;
    b1 = 0;
  } else if (hPrime >= 1 && hPrime < 2) {
    r1 = x;
    g1 = c;
    b1 = 0;
  } else if (hPrime >= 2 && hPrime < 3) {
    r1 = 0;
    g1 = c;
    b1 = x;
  } else if (hPrime >= 3 && hPrime < 4) {
    r1 = 0;
    g1 = x;
    b1 = c;
  } else if (hPrime >= 4 && hPrime < 5) {
    r1 = x;
    g1 = 0;
    b1 = c;
  } else if (hPrime >= 5 && hPrime <= 6) {
    r1 = c;
    g1 = 0;
    b1 = x;
  }

  const m = normL - c / 2;
  return [
    Math.min(1.0, Math.max(0.0, r1 + m)),
    Math.min(1.0, Math.max(0.0, g1 + m)),
    Math.min(1.0, Math.max(0.0, b1 + m)),
  ];
}

/**
 * Procedurally generates a custom TintDefinition derived from Hue, Depth, and Warmth.
 *
 * Replicates authentic photographic toning:
 * - Shadow: Richer saturation (35–45% at default warmth) and deep lightness (10–15% at default depth).
 * - Highlight: Desaturated tone (10–20% saturation) and luminous lightness (88–94%).
 * - Sensibly clamps at 0% / 100% extremes to prevent oversaturation or NaN values.
 */
export function createCustomTintDefinition(
  custom: CustomTintValues = DEFAULT_CUSTOM_TINT
): TintDefinition {
  const h = ((custom.hue % 360) + 360) % 360;
  const d = Math.min(100, Math.max(0, custom.depth ?? DEFAULT_CUSTOM_TINT.depth)) / 100;
  const w = Math.min(100, Math.max(0, custom.warmth ?? DEFAULT_CUSTOM_TINT.warmth)) / 100;

  // Shadow HSL derivation
  const shadowSat = Math.min(0.85, Math.max(0.0, w * 0.80));
  const shadowLight = Math.min(0.30, Math.max(0.03, 0.24 - d * 0.19));
  const shadowColor = hslToRgbNormalized(h, shadowSat, shadowLight);
  const shadowHex = rgbNormalizedToHex(shadowColor);

  // Highlight HSL derivation (desaturated compared to shadow)
  const highlightSat = Math.min(0.40, Math.max(0.0, w * 0.30));
  const highlightLight = Math.min(0.98, Math.max(0.85, 0.96 - d * 0.06));
  const highlightColor = hslToRgbNormalized(h, highlightSat, highlightLight);
  const highlightHex = rgbNormalizedToHex(highlightColor);

  return {
    id: 'custom',
    label: 'CUSTOM',
    shadowHex,
    highlightHex,
    shadowColor,
    highlightColor,
    description: `Custom tone (Hue ${Math.round(h)}°, Depth ${Math.round(d * 100)}%, Warmth ${Math.round(w * 100)}%)`,
  };
}

/**
 * Darkroom Tone & Chemical Toning Presets.
 *
 * Each preset defines shadowColor (darkest tone) and highlightColor (lightest tone)
 * sharing a single consistent hue family to replicate authentic photographic print toning.
 */
export const TINT_REGISTRY: readonly TintDefinition[] = [
  {
    id: 'neutral',
    label: 'NEUTRAL',
    shadowHex: '#0A0A0A',
    highlightHex: '#F5F5F0',
    shadowColor: hexToRgbNormalized('#0A0A0A'),
    highlightColor: hexToRgbNormalized('#F5F5F0'),
    description: 'Classic black & white with neutral monochrome balance.',
  },
  {
    id: 'sepia',
    label: 'SEPIA',
    shadowHex: '#2B1B0E',
    highlightHex: '#E4D2A8',
    shadowColor: hexToRgbNormalized('#2B1B0E'),
    highlightColor: hexToRgbNormalized('#E4D2A8'),
    description: 'Classic warm brown archival look.',
  },
  {
    id: 'van-dyke',
    label: 'VAN DYKE',
    shadowHex: '#241206',
    highlightHex: '#D9B98A',
    shadowColor: hexToRgbNormalized('#241206'),
    highlightColor: hexToRgbNormalized('#D9B98A'),
    description: 'Deeper, richer brown than Sepia, less yellow.',
  },
  {
    id: 'cyanotype',
    label: 'CYANOTYPE',
    shadowHex: '#0B1B33',
    highlightHex: '#C9DCEF',
    shadowColor: hexToRgbNormalized('#0B1B33'),
    highlightColor: hexToRgbNormalized('#C9DCEF'),
    description: 'Deep Prussian blue through pale ice blue.',
  },
  {
    id: 'selenium',
    label: 'SELENIUM',
    shadowHex: '#221420',
    highlightHex: '#E4D3E0',
    shadowColor: hexToRgbNormalized('#221420'),
    highlightColor: hexToRgbNormalized('#E4D3E0'),
    description: 'Aubergine/plum through pale mauve — the classic selenium-toner shift.',
  },
  {
    id: 'slate',
    label: 'SLATE',
    shadowHex: '#10161C',
    highlightHex: '#D6DEE4',
    shadowColor: hexToRgbNormalized('#10161C'),
    highlightColor: hexToRgbNormalized('#D6DEE4'),
    description: 'Cool blue-gray, neutral and modern rather than vintage.',
  },
  {
    id: 'platinum',
    label: 'PLATINUM',
    shadowHex: '#1C1916',
    highlightHex: '#F2ECE0',
    shadowColor: hexToRgbNormalized('#1C1916'),
    highlightColor: hexToRgbNormalized('#F2ECE0'),
    description: 'Very subtle warm neutral matching platinum/palladium prints.',
  },
] as const;

export const DEFAULT_TINT_ID = 'neutral';

/**
 * Resolves a tint definition by ID or label, including procedural custom tint support,
 * safely falling back to NEUTRAL.
 */
export function getTintById(id: string, customValues?: CustomTintValues): TintDefinition {
  const normalizedId = (id || '').toLowerCase().trim();

  if (normalizedId === 'custom') {
    return createCustomTintDefinition(customValues);
  }

  const tint = TINT_REGISTRY.find(
    (t) => t.id === normalizedId || t.label.toLowerCase() === normalizedId
  );
  return tint || TINT_REGISTRY[0]; // Fallback to NEUTRAL
}
