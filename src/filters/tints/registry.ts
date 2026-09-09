import {
  RGBColor,
  HslColor,
  CustomPaletteValues,
  TintDefinition,
  PaletteDefinition,
} from '../../types/filter';

export type { RGBColor, HslColor, CustomPaletteValues, TintDefinition, PaletteDefinition };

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

export const DEFAULT_CUSTOM_PALETTE: CustomPaletteValues = {
  shadow: { hue: 280, saturation: 65, lightness: 12 }, // Deep violet-magenta shadow
  midtone: { hue: 195, saturation: 75, lightness: 35 }, // Teal-cyan midtone
  highlight: { hue: 180, saturation: 90, lightness: 88 }, // Crisp cyan highlight
};

export const CUSTOM_PALETTE_ID = 'custom-palette';

/**
 * Converts a 6-character hex color (with or without #) to normalized [0.0..1.0] RGB values.
 */
export function hexToRgbNormalized(hex: string): RGBColor {
  const clean = hex.replace('#', '').trim();
  const num = parseInt(clean, 16);
  if (isNaN(num)) return [0.0, 0.0, 0.0];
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
 * @param s Saturation in [0.0..1.0] or [0..100] (auto-normalized)
 * @param l Lightness in [0.0..1.0] or [0..100] (auto-normalized)
 */
export function hslToRgbNormalized(h: number, s: number, l: number): RGBColor {
  const normH = ((h % 360) + 360) % 360;
  const normS = Math.min(1.0, Math.max(0.0, s > 1.0 ? s / 100 : s));
  const normL = Math.min(1.0, Math.max(0.0, l > 1.0 ? l / 100 : l));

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
 * Converts normalized [0..1] RGB color values to HSL integer/percentage values.
 */
export function rgbNormalizedToHsl(rgb: RGBColor): HslColor {
  const r = Math.min(1.0, Math.max(0.0, rgb[0]));
  const g = Math.min(1.0, Math.max(0.0, rgb[1]));
  const b = Math.min(1.0, Math.max(0.0, rgb[2]));

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / delta + 2) * 60;
        break;
      case b:
        h = ((r - g) / delta + 4) * 60;
        break;
    }
  }

  return {
    hue: Math.round(((h % 360) + 360) % 360),
    saturation: Math.round(s * 100),
    lightness: Math.round(l * 100),
  };
}

/**
 * Converts a hex string into an HslColor object.
 */
export function hexToHsl(hex: string): HslColor {
  const rgb = hexToRgbNormalized(hex);
  return rgbNormalizedToHsl(rgb);
}

/**
 * Converts HslColor values (or individual h, s, l) to a 6-character hex string.
 */
export function hslToHex(h: number, s: number, l: number): string {
  const rgb = hslToRgbNormalized(h, s, l);
  return rgbNormalizedToHex(rgb);
}

/**
 * Computes midtone RGB color for duotone presets by blending shadow and highlight.
 */
function computeMidtoneRgb(shadow: RGBColor, highlight: RGBColor): RGBColor {
  return [
    (shadow[0] + highlight[0]) * 0.5,
    (shadow[1] + highlight[1]) * 0.5,
    (shadow[2] + highlight[2]) * 0.5,
  ];
}

/**
 * Procedurally generates a custom TintDefinition derived from Hue, Depth, and Warmth.
 */
export function createCustomTintDefinition(
  custom: CustomTintValues = DEFAULT_CUSTOM_TINT
): TintDefinition {
  const h = ((custom.hue % 360) + 360) % 360;
  const d = Math.min(100, Math.max(0, custom.depth ?? DEFAULT_CUSTOM_TINT.depth)) / 100;
  const w = Math.min(100, Math.max(0, custom.warmth ?? DEFAULT_CUSTOM_TINT.warmth)) / 100;

  // Shadow HSL derivation
  const shadowSat = Math.min(0.85, Math.max(0.0, w * 0.8));
  const shadowLight = Math.min(0.3, Math.max(0.03, 0.24 - d * 0.19));
  const shadowColor = hslToRgbNormalized(h, shadowSat, shadowLight);
  const shadowHex = rgbNormalizedToHex(shadowColor);

  // Highlight HSL derivation
  const highlightSat = Math.min(0.4, Math.max(0.0, w * 0.3));
  const highlightLight = Math.min(0.98, Math.max(0.85, 0.96 - d * 0.06));
  const highlightColor = hslToRgbNormalized(h, highlightSat, highlightLight);
  const highlightHex = rgbNormalizedToHex(highlightColor);

  const midtoneColor = computeMidtoneRgb(shadowColor, highlightColor);
  const midtoneHex = rgbNormalizedToHex(midtoneColor);

  return {
    id: 'custom',
    label: 'CUSTOM',
    shadowHex,
    highlightHex,
    midtoneHex,
    shadowColor,
    highlightColor,
    midtoneColor,
    description: `Custom tone (Hue ${Math.round(h)}°, Depth ${Math.round(d * 100)}%, Warmth ${Math.round(w * 100)}%)`,
  };
}

/**
 * Procedurally generates a custom 3-way PaletteDefinition derived from independent
 * Shadow, Midtone, and Highlight HSL values.
 */
export function createCustomPaletteDefinition(
  custom: CustomPaletteValues = DEFAULT_CUSTOM_PALETTE
): PaletteDefinition {
  const shadow = custom.shadow ?? DEFAULT_CUSTOM_PALETTE.shadow;
  const midtone = custom.midtone ?? DEFAULT_CUSTOM_PALETTE.midtone;
  const highlight = custom.highlight ?? DEFAULT_CUSTOM_PALETTE.highlight;

  const shadowColor = hslToRgbNormalized(shadow.hue, shadow.saturation, shadow.lightness);
  const midtoneColor = hslToRgbNormalized(midtone.hue, midtone.saturation, midtone.lightness);
  const highlightColor = hslToRgbNormalized(highlight.hue, highlight.saturation, highlight.lightness);

  const shadowHex = rgbNormalizedToHex(shadowColor);
  const midtoneHex = rgbNormalizedToHex(midtoneColor);
  const highlightHex = rgbNormalizedToHex(highlightColor);

  return {
    id: CUSTOM_PALETTE_ID,
    label: 'CUSTOM PALETTE',
    shadowHex,
    midtoneHex,
    highlightHex,
    shadowColor,
    midtoneColor,
    highlightColor,
    description: `Custom 3-way balance (S: ${shadowHex}, M: ${midtoneHex}, H: ${highlightHex})`,
  };
}

/**
 * Darkroom Tone & Chemical Toning Presets (Classic Duotones).
 */
export const TINT_REGISTRY: readonly TintDefinition[] = [
  {
    id: 'neutral',
    label: 'NEUTRAL',
    shadowHex: '#0A0A0A',
    highlightHex: '#F5F5F0',
    midtoneHex: '#80807D',
    shadowColor: hexToRgbNormalized('#0A0A0A'),
    highlightColor: hexToRgbNormalized('#F5F5F0'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#0A0A0A'), hexToRgbNormalized('#F5F5F0')),
    description: 'Classic black & white with neutral monochrome balance.',
  },
  {
    id: 'sepia',
    label: 'SEPIA',
    shadowHex: '#2B1B0E',
    highlightHex: '#E4D2A8',
    midtoneHex: '#88775B',
    shadowColor: hexToRgbNormalized('#2B1B0E'),
    highlightColor: hexToRgbNormalized('#E4D2A8'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#2B1B0E'), hexToRgbNormalized('#E4D2A8')),
    description: 'Classic warm brown archival look.',
  },
  {
    id: 'van-dyke',
    label: 'VAN DYKE',
    shadowHex: '#241206',
    highlightHex: '#D9B98A',
    midtoneHex: '#7F6648',
    shadowColor: hexToRgbNormalized('#241206'),
    highlightColor: hexToRgbNormalized('#D9B98A'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#241206'), hexToRgbNormalized('#D9B98A')),
    description: 'Deeper, richer brown than Sepia, less yellow.',
  },
  {
    id: 'cyanotype',
    label: 'CYANOTYPE',
    shadowHex: '#0B1B33',
    highlightHex: '#C9DCEF',
    midtoneHex: '#6A7C91',
    shadowColor: hexToRgbNormalized('#0B1B33'),
    highlightColor: hexToRgbNormalized('#C9DCEF'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#0B1B33'), hexToRgbNormalized('#C9DCEF')),
    description: 'Deep Prussian blue through pale ice blue.',
  },
  {
    id: 'selenium',
    label: 'SELENIUM',
    shadowHex: '#221420',
    highlightHex: '#E4D3E0',
    midtoneHex: '#837480',
    shadowColor: hexToRgbNormalized('#221420'),
    highlightColor: hexToRgbNormalized('#E4D3E0'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#221420'), hexToRgbNormalized('#E4D3E0')),
    description: 'Aubergine/plum through pale mauve — the classic selenium-toner shift.',
  },
  {
    id: 'slate',
    label: 'SLATE',
    shadowHex: '#10161C',
    highlightHex: '#D6DEE4',
    midtoneHex: '#737A80',
    shadowColor: hexToRgbNormalized('#10161C'),
    highlightColor: hexToRgbNormalized('#D6DEE4'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#10161C'), hexToRgbNormalized('#D6DEE4')),
    description: 'Cool blue-gray, neutral and modern rather than vintage.',
  },
  {
    id: 'platinum',
    label: 'PLATINUM',
    shadowHex: '#1C1916',
    highlightHex: '#F2ECE0',
    midtoneHex: '#87837B',
    shadowColor: hexToRgbNormalized('#1C1916'),
    highlightColor: hexToRgbNormalized('#F2ECE0'),
    midtoneColor: computeMidtoneRgb(hexToRgbNormalized('#1C1916'), hexToRgbNormalized('#F2ECE0')),
    description: 'Very subtle warm neutral matching platinum/palladium prints.',
  },
] as const;

export const DEFAULT_TINT_ID = 'neutral';

/**
 * 3-Way Color Grading Curated Palette Presets (Shadows, Midtones, Highlights).
 */
export const PALETTE_REGISTRY: readonly PaletteDefinition[] = [
  {
    id: 'cyberpunk',
    label: 'CYBERPUNK',
    shadowHex: '#1A0826',
    midtoneHex: '#0B4F6C',
    highlightHex: '#00F0FF',
    shadowColor: hexToRgbNormalized('#1A0826'),
    midtoneColor: hexToRgbNormalized('#0B4F6C'),
    highlightColor: hexToRgbNormalized('#00F0FF'),
    description: 'Magenta shadows, teal mids, and electric cyan highlights.',
  },
  {
    id: 'golden-hour',
    label: 'GOLDEN HOUR',
    shadowHex: '#1F1008',
    midtoneHex: '#B86B27',
    highlightHex: '#FFE8A3',
    shadowColor: hexToRgbNormalized('#1F1008'),
    midtoneColor: hexToRgbNormalized('#B86B27'),
    highlightColor: hexToRgbNormalized('#FFE8A3'),
    description: 'Warm amber shadows, golden ochre mids, and sunlit highlights.',
  },
  {
    id: 'teal-and-orange',
    label: 'TEAL & ORANGE',
    shadowHex: '#071E26',
    midtoneHex: '#7A4B28',
    highlightHex: '#FFA64D',
    shadowColor: hexToRgbNormalized('#071E26'),
    midtoneColor: hexToRgbNormalized('#7A4B28'),
    highlightColor: hexToRgbNormalized('#FFA64D'),
    description: 'Cinematic deep teal shadows, warm sienna mids, and vivid orange highlights.',
  },
  {
    id: 'pastel-dream',
    label: 'PASTEL DREAM',
    shadowHex: '#2C1E38',
    midtoneHex: '#D48BA8',
    highlightHex: '#E8F4EC',
    shadowColor: hexToRgbNormalized('#2C1E38'),
    midtoneColor: hexToRgbNormalized('#D48BA8'),
    highlightColor: hexToRgbNormalized('#E8F4EC'),
    description: 'Dusty lavender shadows, blush rose mids, and mint pearl highlights.',
  },
  {
    id: 'neon-noir',
    label: 'NEON NOIR',
    shadowHex: '#0C0414',
    midtoneHex: '#5E1248',
    highlightHex: '#38EF7D',
    shadowColor: hexToRgbNormalized('#0C0414'),
    midtoneColor: hexToRgbNormalized('#5E1248'),
    highlightColor: hexToRgbNormalized('#38EF7D'),
    description: 'Midnight indigo shadows, crimson violet mids, and luminous emerald highlights.',
  },
  {
    id: 'vaporwave',
    label: 'VAPORWAVE',
    shadowHex: '#180B2B',
    midtoneHex: '#9B30FF',
    highlightHex: '#FF99C8',
    shadowColor: hexToRgbNormalized('#180B2B'),
    midtoneColor: hexToRgbNormalized('#9B30FF'),
    highlightColor: hexToRgbNormalized('#FF99C8'),
    description: 'Deep violet shadows, vibrant purple mids, and neon flamingo pink highlights.',
  },
  {
    id: 'forest',
    label: 'FOREST',
    shadowHex: '#08140B',
    midtoneHex: '#2D5A27',
    highlightHex: '#D6E8B3',
    shadowColor: hexToRgbNormalized('#08140B'),
    midtoneColor: hexToRgbNormalized('#2D5A27'),
    highlightColor: hexToRgbNormalized('#D6E8B3'),
    description: 'Deep pine shadows, moss green mids, and pale sage highlights.',
  },
  {
    id: 'arctic',
    label: 'ARCTIC',
    shadowHex: '#081622',
    midtoneHex: '#3B7A9E',
    highlightHex: '#E8F6FA',
    shadowColor: hexToRgbNormalized('#081622'),
    midtoneColor: hexToRgbNormalized('#3B7A9E'),
    highlightColor: hexToRgbNormalized('#E8F6FA'),
    description: 'Glacial navy shadows, steel blue mids, and frosty polar white highlights.',
  },
  {
    id: 'sunset',
    label: 'SUNSET',
    shadowHex: '#200818',
    midtoneHex: '#BA2D42',
    highlightHex: '#FFC46B',
    shadowColor: hexToRgbNormalized('#200818'),
    midtoneColor: hexToRgbNormalized('#BA2D42'),
    highlightColor: hexToRgbNormalized('#FFC46B'),
    description: 'Dark plum shadows, rich coral red mids, and golden apricot highlights.',
  },
  {
    id: 'emerald-night',
    label: 'EMERALD NIGHT',
    shadowHex: '#051210',
    midtoneHex: '#0E6E55',
    highlightHex: '#7CFAC4',
    shadowColor: hexToRgbNormalized('#051210'),
    midtoneColor: hexToRgbNormalized('#0E6E55'),
    highlightColor: hexToRgbNormalized('#7CFAC4'),
    description: 'Abyssal emerald shadows, jade mids, and bright seafoam highlights.',
  },
  {
    id: 'tokyo-drift',
    label: 'TOKYO DRIFT',
    shadowHex: '#140510',
    midtoneHex: '#8C1D40',
    highlightHex: '#FFDF00',
    shadowColor: hexToRgbNormalized('#140510'),
    midtoneColor: hexToRgbNormalized('#8C1D40'),
    highlightColor: hexToRgbNormalized('#FFDF00'),
    description: 'Deep violet shadows, hot magenta mids, and electric yellow highlights.',
  },
  {
    id: 'monochrome-warm',
    label: 'WARM MONO',
    shadowHex: '#120E0A',
    midtoneHex: '#786C5E',
    highlightHex: '#F5F2EB',
    shadowColor: hexToRgbNormalized('#120E0A'),
    midtoneColor: hexToRgbNormalized('#786C5E'),
    highlightColor: hexToRgbNormalized('#F5F2EB'),
    description: 'Rich carbon shadows, warm gray mids, and soft warm silver highlights.',
  },
] as const;

export const DEFAULT_PALETTE_ID = 'cyberpunk';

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

/**
 * Resolves a 3-way color palette definition by ID or label, including procedural custom palette support,
 * safely falling back to CYBERPUNK.
 */
export function getPaletteById(id: string, customValues?: CustomPaletteValues): PaletteDefinition {
  const normalizedId = (id || '').toLowerCase().trim();

  if (normalizedId === CUSTOM_PALETTE_ID || normalizedId === 'custom') {
    return createCustomPaletteDefinition(customValues);
  }

  const palette = PALETTE_REGISTRY.find(
    (p) => p.id === normalizedId || p.label.toLowerCase() === normalizedId
  );
  return palette || PALETTE_REGISTRY[0]; // Fallback to CYBERPUNK
}
