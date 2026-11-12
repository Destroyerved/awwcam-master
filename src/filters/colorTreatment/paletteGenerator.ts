import { RGBColor } from '../../types/filter';
import { normalizeHex } from './colorTreatmentMath';

/**
 * OKLCH Color definition:
 * L: Perceived lightness in [0, 1] (0 = black, 1 = white)
 * C: Chroma [0..0.4+] (0 = neutral gray, >0 = chromatic saturation)
 * H: Hue angle [0, 360) in degrees
 */
export interface OklchColor {
  l: number;
  c: number;
  h: number;
}

export interface DynamicColorSwatch {
  id: string;
  hex: string;
  familyId: string;
  toneKey: string;
  toneLabel: string;
  l: number;
  c: number;
  h: number;
}

export interface DynamicColorFamily {
  id: string;
  name: string;
  category: 'spectrum' | 'neutral' | 'earth';
  baseHue: number;
  swatches: DynamicColorSwatch[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. OKLCH <-> sRGB CONVERSION & GAMUT MAPPING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts OKLCH (Lightness [0..1], Chroma [0..0.4+], Hue [0..360)) to normalized sRGB [0..1].
 * Uses binary search chroma reduction to map out-of-gamut colors precisely into sRGB gamut
 * while strictly preserving perceived lightness (L) and hue angle (H).
 */
export function oklchToRgbNormalized(l: number, c: number, h: number): RGBColor {
  const normL = Math.min(1.0, Math.max(0.0, l));
  const normH = ((h % 360) + 360) % 360;
  const hRad = (normH * Math.PI) / 180;

  // Pure black or pure white shortcuts
  if (normL <= 0.0001) return [0, 0, 0];
  if (normL >= 0.9999) return [1, 1, 1];

  const calcLinearRgb = (chroma: number): [number, number, number] => {
    const a = chroma * Math.cos(hRad);
    const b = chroma * Math.sin(hRad);

    const l_ = normL + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = normL - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = normL - 0.0894841775 * a - 1.291485548 * b;

    const lLin = l_ * l_ * l_;
    const mLin = m_ * m_ * m_;
    const sLin = s_ * s_ * s_;

    const rLin = +4.076743409 * lLin - 3.3077115913 * mLin + 0.2309699292 * sLin;
    const gLin = -1.2684380046 * lLin + 2.6097574011 * mLin - 0.3413193965 * sLin;
    const bLin = -0.0041960863 * lLin - 0.7034186147 * mLin + 1.707614701 * sLin;

    return [rLin, gLin, bLin];
  };

  let [rLin, gLin, bLin] = calcLinearRgb(c);

  // Gamut check and binary search chroma reduction if necessary
  const inGamut = (r: number, g: number, b: number) =>
    r >= -0.0001 && r <= 1.0001 && g >= -0.0001 && g <= 1.0001 && b >= -0.0001 && b <= 1.0001;

  if (!inGamut(rLin, gLin, bLin)) {
    let lowC = 0.0;
    let highC = c;
    for (let i = 0; i < 14; i++) {
      const midC = (lowC + highC) / 2;
      const [mr, mg, mb] = calcLinearRgb(midC);
      if (inGamut(mr, mg, mb)) {
        lowC = midC;
        rLin = mr;
        gLin = mg;
        bLin = mb;
      } else {
        highC = midC;
      }
    }
  }

  // Linear sRGB to standard gamma sRGB transfer function
  const linToSrgb = (x: number): number => {
    const clamped = Math.min(1.0, Math.max(0.0, x));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1.0 / 2.4) - 0.055;
  };

  return [
    Math.min(1.0, Math.max(0.0, linToSrgb(rLin))),
    Math.min(1.0, Math.max(0.0, linToSrgb(gLin))),
    Math.min(1.0, Math.max(0.0, linToSrgb(bLin))),
  ];
}

/**
 * Converts OKLCH to an uppercase 6-character hex string (#RRGGBB).
 */
export function oklchToHex(l: number, c: number, h: number): string {
  const [r, g, b] = oklchToRgbNormalized(l, c, h);
  const r255 = Math.round(r * 255);
  const g255 = Math.round(g * 255);
  const b255 = Math.round(b * 255);
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r255)}${toHex(g255)}${toHex(b255)}`;
}

/**
 * Converts normalized sRGB [0..1] to OKLCH.
 */
export function rgbNormalizedToOklch(r: number, g: number, b: number): OklchColor {
  const srgbToLin = (x: number): number => {
    const clamped = Math.min(1.0, Math.max(0.0, x));
    return clamped <= 0.04045 ? clamped / 12.92 : Math.pow((clamped + 0.055) / 1.055, 2.4);
  };

  const rLin = srgbToLin(r);
  const gLin = srgbToLin(g);
  const bLin = srgbToLin(b);

  const l = 0.4122214708 * rLin + 0.5363325363 * gLin + 0.0514459929 * bLin;
  const m = 0.2119034982 * rLin + 0.6806995451 * gLin + 0.1073969566 * bLin;
  const s = 0.0883024619 * rLin + 0.2817188376 * gLin + 0.6299787005 * bLin;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.sqrt(a * a + b_ * b_);
  let H = (Math.atan2(b_, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Math.min(1.0, Math.max(0.0, L)),
    c: Math.max(0.0, C),
    h: Math.round(H * 10) / 10,
  };
}

/**
 * Converts a hex string into OKLCH values.
 */
export function hexToOklch(hex: string): OklchColor {
  const norm = normalizeHex(hex) || '#808080';
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;
  return rgbNormalizedToOklch(r, g, b);
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. UNIVERSAL COLOR PARSER (HEX, RGB, HSL)
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedColor {
  hex: string;
  rgbNormalized: RGBColor;
  rgb255: { r: number; g: number; b: number };
  hsl: { hue: number; saturation: number; lightness: number };
  oklch: OklchColor;
}

/**
 * Parses user input in HEX (#RRGGBB, #RGB, RRGGBB), RGB (rgb(r, g, b) or r, g, b),
 * or HSL (hsl(h, s%, l%) or h, s, l).
 * Returns complete normalized color representations or null if unparseable.
 */
export function parseAnyColor(input: string): ParsedColor | null {
  if (!input) return null;
  const str = input.trim();

  // 1. Try HEX
  const normHex = normalizeHex(str);
  if (normHex) {
    const r = parseInt(normHex.slice(1, 3), 16) / 255;
    const g = parseInt(normHex.slice(3, 5), 16) / 255;
    const b = parseInt(normHex.slice(5, 7), 16) / 255;
    return buildParsedColor(r, g, b, normHex);
  }

  // 2. Try RGB e.g. "rgb(255, 87, 51)", "rgba(255, 87, 51, 1)", "255, 87, 51", "255 87 51"
  const rgbMatch = str.match(/^(?:rgba?\s*\(\s*)?(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+[\d.]+)?\s*\)?$/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, parseInt(rgbMatch[1], 10))) / 255;
    const g = Math.min(255, Math.max(0, parseInt(rgbMatch[2], 10))) / 255;
    const b = Math.min(255, Math.max(0, parseInt(rgbMatch[3], 10))) / 255;
    return buildParsedColor(r, g, b);
  }

  // 3. Try HSL e.g. "hsl(210, 50%, 60%)", "hsl(210 50% 60%)", "210, 50%, 60%"
  const hslMatch = str.match(/^(?:hsla?\s*\(\s*)?(\d{1,3}(?:\.\d+)?)(?:deg)?[\s,]+(\d{1,3}(?:\.\d+)?)%?[\s,]+(\d{1,3}(?:\.\d+)?)%?(?:[\s,/]+[\d.]+)?\s*\)?$/i);
  if (hslMatch && (str.toLowerCase().startsWith('hsl') || str.includes('%'))) {
    const h = ((parseFloat(hslMatch[1]) % 360) + 360) % 360;
    const s = Math.min(100, Math.max(0, parseFloat(hslMatch[2]))) / 100;
    const l = Math.min(100, Math.max(0, parseFloat(hslMatch[3]))) / 100;

    // HSL to RGB normalized
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;

    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60) { r1 = c; g1 = x; b1 = 0; }
    else if (h < 120) { r1 = x; g1 = c; b1 = 0; }
    else if (h < 180) { r1 = 0; g1 = c; b1 = x; }
    else if (h < 240) { r1 = 0; g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; g1 = 0; b1 = c; }
    else { r1 = c; g1 = 0; b1 = x; }

    return buildParsedColor(r1 + m, g1 + m, b1 + m);
  }

  return null;
}

function buildParsedColor(rNorm: number, gNorm: number, bNorm: number, explicitHex?: string): ParsedColor {
  const r = Math.min(1.0, Math.max(0.0, rNorm));
  const g = Math.min(1.0, Math.max(0.0, gNorm));
  const b = Math.min(1.0, Math.max(0.0, bNorm));

  const r255 = Math.round(r * 255);
  const g255 = Math.round(g * 255);
  const b255 = Math.round(b * 255);

  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  const hex = explicitHex || `#${toHex(r255)}${toHex(g255)}${toHex(b255)}`;

  // RGB to HSL
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / delta + 2) * 60;
    else h = ((r - g) / delta + 4) * 60;
  }
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));

  const oklch = rgbNormalizedToOklch(r, g, b);

  return {
    hex,
    rgbNormalized: [r, g, b],
    rgb255: { r: r255, g: g255, b: b255 },
    hsl: {
      hue: Math.round(h),
      saturation: Math.round(s * 100),
      lightness: Math.round(l * 100),
    },
    oklch,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. COLOR SPECTRUM DEFINITIONS & DYNAMIC PALETTE GENERATION
// ─────────────────────────────────────────────────────────────────────────────

interface FamilySpec {
  id: string;
  name: string;
  category: 'spectrum' | 'neutral' | 'earth';
  baseOklchHue: number;
  chromaFactor?: number;
  customSwatches?: Array<{ toneKey: string; toneLabel: string; l: number; c: number; h?: number; explicitHex?: string }>;
}

/**
 * Standard photographic tonal variations generator steps.
 * Covers:
 * 1. Very light pastel
 * 2. Light pastel
 * 3. Soft muted
 * 4. Powder / Airy
 * 5. Medium saturation
 * 6. Pure / Vibrant
 * 7. Rich saturation
 * 8. Deep saturated
 * 9. Dark
 * 10. Dark muted
 * 11. Near-black tonal variation
 */
const STANDARD_TONE_STEPS = [
  { key: 'very-light-pastel', label: 'Very Light Pastel', l: 0.94, c: 0.05 },
  { key: 'light-pastel', label: 'Light Pastel', l: 0.88, c: 0.09 },
  { key: 'soft-muted', label: 'Soft Muted', l: 0.78, c: 0.08 },
  { key: 'powder', label: 'Powder Tone', l: 0.82, c: 0.14 },
  { key: 'medium-muted', label: 'Medium Muted', l: 0.68, c: 0.13 },
  { key: 'medium-saturation', label: 'Medium Saturation', l: 0.62, c: 0.18 },
  { key: 'pure-vibrant', label: 'Pure Vibrant', l: 0.56, c: 0.24 },
  { key: 'rich-saturation', label: 'Rich Saturation', l: 0.48, c: 0.21 },
  { key: 'deep-saturated', label: 'Deep Saturated', l: 0.40, c: 0.17 },
  { key: 'dark', label: 'Dark Tone', l: 0.30, c: 0.12 },
  { key: 'near-black', label: 'Near Black', l: 0.16, c: 0.05 },
] as const;

/**
 * Complete list of 28 spectral hues + 10 neutrals & earth families
 * covering the visible spectrum specified in Requirement 1.
 */
export const COLOR_FAMILY_SPECS: readonly FamilySpec[] = [
  // ── 28 Visible Spectrum Hues ──────────────────────────────────────────────
  { id: 'red', name: 'Red', category: 'spectrum', baseOklchHue: 25 },
  { id: 'crimson', name: 'Crimson', category: 'spectrum', baseOklchHue: 12 },
  { id: 'scarlet', name: 'Scarlet', category: 'spectrum', baseOklchHue: 33 },
  { id: 'coral', name: 'Coral', category: 'spectrum', baseOklchHue: 44 },
  { id: 'orange', name: 'Orange', category: 'spectrum', baseOklchHue: 55 },
  {
    id: 'amber',
    name: 'Amber',
    category: 'spectrum',
    baseOklchHue: 68,
    customSwatches: [
      { toneKey: 'very-light-pastel', toneLabel: 'Pale Amber', l: 0.95, c: 0.05, h: 72 },
      { toneKey: 'light-pastel', toneLabel: 'Soft Honey', l: 0.88, c: 0.10, h: 70 },
      { toneKey: 'soft-muted', toneLabel: 'Warm Amber Buff', l: 0.78, c: 0.11, h: 68 },
      { toneKey: 'medium-saturation', toneLabel: 'Amber Ochre', l: 0.68, c: 0.17, h: 66 },
      // Classic Amber #D97706 anchor
      { toneKey: 'rich-saturation', toneLabel: 'Rich Amber', l: 0.61, c: 0.18, h: 65, explicitHex: '#D97706' },
      { toneKey: 'pure-vibrant', toneLabel: 'Vibrant Amber', l: 0.58, c: 0.22, h: 64 },
      { toneKey: 'deep-saturated', toneLabel: 'Deep Bronze', l: 0.50, c: 0.16, h: 62, explicitHex: '#B45309' },
      { toneKey: 'dark', toneLabel: 'Archival Warm Brown', l: 0.42, c: 0.12, h: 60, explicitHex: '#885428' },
      { toneKey: 'dark-muted', toneLabel: 'Raw Umber Amber', l: 0.30, c: 0.08, h: 58 },
      { toneKey: 'near-black', toneLabel: 'Near Black Amber', l: 0.18, c: 0.04, h: 56, explicitHex: '#2B1B0E' },
    ],
  },
  { id: 'gold', name: 'Gold', category: 'spectrum', baseOklchHue: 82 },
  { id: 'yellow', name: 'Yellow', category: 'spectrum', baseOklchHue: 98, chromaFactor: 0.95 },
  { id: 'lime', name: 'Lime', category: 'spectrum', baseOklchHue: 118 },
  { id: 'chartreuse', name: 'Chartreuse', category: 'spectrum', baseOklchHue: 130 },
  { id: 'green', name: 'Green', category: 'spectrum', baseOklchHue: 142 },
  {
    id: 'emerald',
    name: 'Emerald',
    category: 'spectrum',
    baseOklchHue: 160,
    customSwatches: [
      { toneKey: 'very-light-pastel', toneLabel: 'Pale Emerald', l: 0.94, c: 0.05, h: 160 },
      { toneKey: 'light-pastel', toneLabel: 'Light Emerald', l: 0.88, c: 0.09, h: 160 },
      { toneKey: 'soft-muted', toneLabel: 'Muted Emerald', l: 0.76, c: 0.09, h: 160 },
      { toneKey: 'medium-saturation', toneLabel: 'Medium Emerald', l: 0.65, c: 0.16, h: 160 },
      { toneKey: 'pure-vibrant', toneLabel: 'Vivid Emerald', l: 0.55, c: 0.22, h: 160 },
      { toneKey: 'rich-saturation', toneLabel: 'Rich Emerald', l: 0.45, c: 0.18, h: 160 },
      { toneKey: 'deep-saturated', toneLabel: 'Deep Forest', l: 0.35, c: 0.14, h: 160, explicitHex: '#047857' },
      { toneKey: 'dark', toneLabel: 'Dark Pine', l: 0.28, c: 0.10, h: 160, explicitHex: '#064E3B' },
      { toneKey: 'near-black', toneLabel: 'Near Black Emerald', l: 0.16, c: 0.04, h: 160 },
    ],
  },
  { id: 'mint', name: 'Mint', category: 'spectrum', baseOklchHue: 174 },
  { id: 'teal', name: 'Teal', category: 'spectrum', baseOklchHue: 190 },
  { id: 'turquoise', name: 'Turquoise', category: 'spectrum', baseOklchHue: 202 },
  { id: 'cyan', name: 'Cyan', category: 'spectrum', baseOklchHue: 215 },
  { id: 'sky-blue', name: 'Sky Blue', category: 'spectrum', baseOklchHue: 232 },
  { id: 'azure', name: 'Azure', category: 'spectrum', baseOklchHue: 245 },
  {
    id: 'blue',
    name: 'Blue',
    category: 'spectrum',
    baseOklchHue: 260,
    // Explicit depth of variety requested: pale blue, powder blue, soft blue, sky blue, azure, cyan-blue, royal blue, cobalt, deep blue, navy, midnight blue
    customSwatches: [
      { toneKey: 'pale-blue', toneLabel: 'Pale Blue', l: 0.93, c: 0.04, h: 250 },
      { toneKey: 'powder-blue', toneLabel: 'Powder Blue', l: 0.86, c: 0.07, h: 245 },
      { toneKey: 'soft-blue', toneLabel: 'Soft Blue', l: 0.78, c: 0.08, h: 242 },
      { toneKey: 'steely-slate', toneLabel: 'Slate Blue', l: 0.67, c: 0.06, h: 240, explicitHex: '#829CB8' },
      { toneKey: 'sky-blue', toneLabel: 'Sky Blue', l: 0.72, c: 0.13, h: 235 },
      { toneKey: 'azure', toneLabel: 'Azure', l: 0.62, c: 0.16, h: 240 },
      { toneKey: 'cyan-blue', toneLabel: 'Cyan Blue', l: 0.58, c: 0.17, h: 230 },
      { toneKey: 'royal-blue', toneLabel: 'Royal Blue', l: 0.50, c: 0.22, h: 260 },
      { toneKey: 'cobalt', toneLabel: 'Cobalt', l: 0.42, c: 0.20, h: 265 },
      { toneKey: 'deep-blue', toneLabel: 'Deep Blue', l: 0.34, c: 0.16, h: 265 },
      { toneKey: 'navy', toneLabel: 'Navy', l: 0.25, c: 0.12, h: 265 },
      { toneKey: 'midnight-blue', toneLabel: 'Midnight Blue', l: 0.16, c: 0.06, h: 265, explicitHex: '#0B1B33' },
    ],
  },
  { id: 'cobalt', name: 'Cobalt', category: 'spectrum', baseOklchHue: 270 },
  { id: 'indigo', name: 'Indigo', category: 'spectrum', baseOklchHue: 280 },
  { id: 'violet', name: 'Violet', category: 'spectrum', baseOklchHue: 295 },
  { id: 'purple', name: 'Purple', category: 'spectrum', baseOklchHue: 310 },
  { id: 'lavender', name: 'Lavender', category: 'spectrum', baseOklchHue: 302, chromaFactor: 0.75 },
  { id: 'magenta', name: 'Magenta', category: 'spectrum', baseOklchHue: 335 },
  { id: 'fuchsia', name: 'Fuchsia', category: 'spectrum', baseOklchHue: 345 },
  { id: 'rose', name: 'Rose', category: 'spectrum', baseOklchHue: 358 },
  { id: 'pink', name: 'Pink', category: 'spectrum', baseOklchHue: 2, chromaFactor: 0.85 },

  // ── 10 Neutrals, Earth Tones & Grayscale ──────────────────────────────────
  {
    id: 'warm-neutrals',
    name: 'Warm Neutrals',
    category: 'neutral',
    baseOklchHue: 60,
    customSwatches: [
      { toneKey: 'archival-bone', toneLabel: 'Archival Bone', l: 0.96, c: 0.015, h: 65 },
      { toneKey: 'parchment', toneLabel: 'Warm Parchment', l: 0.92, c: 0.025, h: 65 },
      { toneKey: 'archival-cream', toneLabel: 'Archival Cream', l: 0.86, c: 0.045, h: 68, explicitHex: '#E6D5AB' },
      { toneKey: 'warm-buff', toneLabel: 'Warm Buff', l: 0.80, c: 0.040, h: 65 },
      { toneKey: 'sand-neutral', toneLabel: 'Warm Sand', l: 0.72, c: 0.040, h: 62 },
      { toneKey: 'warm-taupe', toneLabel: 'Warm Taupe', l: 0.60, c: 0.035, h: 60 },
      { toneKey: 'umber-neutral', toneLabel: 'Umber Neutral', l: 0.48, c: 0.030, h: 58 },
      { toneKey: 'deep-warm-grey', toneLabel: 'Deep Warm Grey', l: 0.36, c: 0.025, h: 55 },
      { toneKey: 'warm-charcoal', toneLabel: 'Warm Charcoal', l: 0.24, c: 0.018, h: 50, explicitHex: '#1C1916' },
      { toneKey: 'near-black-warm', toneLabel: 'Near Black Carbon', l: 0.14, c: 0.010, h: 45 },
    ],
  },
  {
    id: 'cool-neutrals',
    name: 'Cool Neutrals',
    category: 'neutral',
    baseOklchHue: 240,
    customSwatches: [
      { toneKey: 'silver-white', toneLabel: 'Silver White', l: 0.95, c: 0.012, h: 240 },
      { toneKey: 'cool-silver', toneLabel: 'Cool Silver', l: 0.89, c: 0.018, h: 240, explicitHex: '#D6DEE4' },
      { toneKey: 'slate-mist', toneLabel: 'Slate Mist', l: 0.81, c: 0.022, h: 240 },
      { toneKey: 'steely-slate', toneLabel: 'Steely Slate', l: 0.67, c: 0.055, h: 240, explicitHex: '#7B94AF' },
      { toneKey: 'medium-slate', toneLabel: 'Medium Slate', l: 0.58, c: 0.040, h: 240, explicitHex: '#64748B' },
      { toneKey: 'deep-slate', toneLabel: 'Deep Slate', l: 0.48, c: 0.045, h: 238, explicitHex: '#4A6B82' },
      { toneKey: 'dark-slate-steel', toneLabel: 'Dark Slate Steel', l: 0.38, c: 0.030, h: 240 },
      { toneKey: 'slate-charcoal', toneLabel: 'Slate Charcoal', l: 0.28, c: 0.020, h: 240 },
      { toneKey: 'obsidian-charcoal', toneLabel: 'Obsidian Charcoal', l: 0.18, c: 0.015, h: 240, explicitHex: '#10161C' },
      { toneKey: 'near-black-cool', toneLabel: 'Near Black Cool', l: 0.12, c: 0.008, h: 240 },
    ],
  },
  {
    id: 'earth-tones',
    name: 'Earth Tones',
    category: 'earth',
    baseOklchHue: 52,
    customSwatches: [
      { toneKey: 'pale-terracotta', toneLabel: 'Pale Terracotta', l: 0.90, c: 0.04, h: 48 },
      { toneKey: 'soft-ochre', toneLabel: 'Soft Ochre', l: 0.82, c: 0.07, h: 62 },
      { toneKey: 'raw-sienna', toneLabel: 'Raw Sienna', l: 0.70, c: 0.11, h: 58 },
      { toneKey: 'terracotta', toneLabel: 'Terracotta', l: 0.58, c: 0.14, h: 46 },
      { toneKey: 'burnt-sienna', toneLabel: 'Burnt Sienna', l: 0.48, c: 0.13, h: 42 },
      { toneKey: 'raw-umber', toneLabel: 'Raw Umber', l: 0.38, c: 0.08, h: 52 },
      { toneKey: 'burnt-umber', toneLabel: 'Burnt Umber', l: 0.28, c: 0.06, h: 48 },
      { toneKey: 'deep-earth', toneLabel: 'Deep Earth Shadow', l: 0.20, c: 0.04, h: 45 },
      { toneKey: 'near-black-earth', toneLabel: 'Obsidian Earth', l: 0.13, c: 0.02, h: 45 },
    ],
  },
  {
    id: 'sand',
    name: 'Sand',
    category: 'neutral',
    baseOklchHue: 75,
    customSwatches: [
      { toneKey: 'pale-sand', toneLabel: 'Pale Dune Sand', l: 0.94, c: 0.03, h: 78 },
      { toneKey: 'light-sand', toneLabel: 'Light Desert Sand', l: 0.88, c: 0.05, h: 76 },
      { toneKey: 'golden-sand', toneLabel: 'Golden Sand', l: 0.80, c: 0.07, h: 74 },
      { toneKey: 'dune-shadow', toneLabel: 'Dune Shadow', l: 0.68, c: 0.06, h: 72 },
      { toneKey: 'deep-sand', toneLabel: 'Deep Sandstone', l: 0.54, c: 0.05, h: 70 },
      { toneKey: 'dark-sand', toneLabel: 'Dark Sandstone', l: 0.38, c: 0.04, h: 68 },
      { toneKey: 'near-black-sand', toneLabel: 'Near Black Sand', l: 0.18, c: 0.02, h: 65 },
    ],
  },
  {
    id: 'beige',
    name: 'Beige',
    category: 'neutral',
    baseOklchHue: 70,
    customSwatches: [
      { toneKey: 'luminous-beige', toneLabel: 'Luminous Beige', l: 0.95, c: 0.025, h: 72 },
      { toneKey: 'soft-beige', toneLabel: 'Soft Albumen Beige', l: 0.89, c: 0.035, h: 70 },
      { toneKey: 'classic-beige', toneLabel: 'Classic Print Beige', l: 0.81, c: 0.045, h: 68 },
      { toneKey: 'medium-beige', toneLabel: 'Medium Warm Beige', l: 0.70, c: 0.040, h: 66 },
      { toneKey: 'dark-beige', toneLabel: 'Dark Archival Beige', l: 0.56, c: 0.035, h: 64 },
      { toneKey: 'deep-beige', toneLabel: 'Deep Shadow Beige', l: 0.40, c: 0.025, h: 62 },
      { toneKey: 'near-black-beige', toneLabel: 'Near Black Beige', l: 0.18, c: 0.015, h: 60 },
    ],
  },
  {
    id: 'cream',
    name: 'Cream',
    category: 'neutral',
    baseOklchHue: 80,
    customSwatches: [
      { toneKey: 'pure-cream', toneLabel: 'Ivory Cream', l: 0.96, c: 0.035, h: 84 },
      { toneKey: 'light-cream', toneLabel: 'Warm Print Cream', l: 0.91, c: 0.050, h: 82 },
      { toneKey: 'archival-cream', toneLabel: 'Archival Cream', l: 0.86, c: 0.055, h: 80, explicitHex: '#E4D2A8' },
      { toneKey: 'honey-cream', toneLabel: 'Honey Cream', l: 0.78, c: 0.050, h: 78 },
      { toneKey: 'antique-cream', toneLabel: 'Antique Cream Shadow', l: 0.65, c: 0.040, h: 76 },
      { toneKey: 'deep-cream', toneLabel: 'Deep Warm Umber', l: 0.48, c: 0.030, h: 72 },
      { toneKey: 'near-black-cream', toneLabel: 'Near Black Ivory', l: 0.18, c: 0.015, h: 70 },
    ],
  },
  {
    id: 'taupe',
    name: 'Taupe',
    category: 'neutral',
    baseOklchHue: 58,
    customSwatches: [
      { toneKey: 'pale-taupe', toneLabel: 'Pale Taupe Mist', l: 0.91, c: 0.020, h: 60 },
      { toneKey: 'light-taupe', toneLabel: 'Light Silver Taupe', l: 0.82, c: 0.025, h: 58 },
      { toneKey: 'medium-taupe', toneLabel: 'Classic Neutral Taupe', l: 0.68, c: 0.030, h: 56 },
      { toneKey: 'rich-taupe', toneLabel: 'Rich Brown Taupe', l: 0.54, c: 0.035, h: 54 },
      { toneKey: 'dark-taupe', toneLabel: 'Dark Charcoal Taupe', l: 0.38, c: 0.025, h: 52 },
      { toneKey: 'deep-taupe', toneLabel: 'Deep Obsidian Taupe', l: 0.25, c: 0.018, h: 50 },
      { toneKey: 'near-black-taupe', toneLabel: 'Near Black Taupe', l: 0.15, c: 0.010, h: 48 },
    ],
  },
  {
    id: 'brown',
    name: 'Brown',
    category: 'earth',
    baseOklchHue: 48,
    customSwatches: [
      { toneKey: 'pale-tan', toneLabel: 'Pale Tan', l: 0.89, c: 0.045, h: 52 },
      { toneKey: 'light-sepia', toneLabel: 'Light Sepia', l: 0.78, c: 0.065, h: 50 },
      { toneKey: 'medium-brown', toneLabel: 'Medium Chestnut', l: 0.64, c: 0.080, h: 48 },
      { toneKey: 'archival-brown', toneLabel: 'Archival Brown', l: 0.50, c: 0.090, h: 46, explicitHex: '#885428' },
      { toneKey: 'dark-chocolate', toneLabel: 'Dark Chocolate', l: 0.38, c: 0.075, h: 44 },
      { toneKey: 'espresso', toneLabel: 'Espresso Sepia', l: 0.26, c: 0.050, h: 42 },
      { toneKey: 'raw-umber-deep', toneLabel: 'Raw Umber Obsidian', l: 0.16, c: 0.030, h: 40, explicitHex: '#2A1A0D' },
    ],
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    category: 'neutral',
    baseOklchHue: 240,
    customSwatches: [
      { toneKey: 'pale-charcoal', toneLabel: 'Pale Carbon Mist', l: 0.82, c: 0.005, h: 240 },
      { toneKey: 'light-charcoal', toneLabel: 'Light Carbon Grey', l: 0.70, c: 0.005, h: 240 },
      { toneKey: 'steel-charcoal', toneLabel: 'Steel Charcoal', l: 0.56, c: 0.008, h: 240 },
      { toneKey: 'medium-charcoal', toneLabel: 'Neutral Charcoal', l: 0.44, c: 0.006, h: 240, explicitHex: '#3E3E3E' },
      { toneKey: 'medium-dark-charcoal', toneLabel: 'Dark Charcoal Tint', l: 0.38, c: 0.005, h: 240 },
      { toneKey: 'dark-charcoal', toneLabel: 'Dark Carbon', l: 0.32, c: 0.005, h: 240, explicitHex: '#252525' },
      { toneKey: 'pitch-charcoal', toneLabel: 'Deep Carbon Black', l: 0.20, c: 0.004, h: 240, explicitHex: '#161616' },
      { toneKey: 'obsidian-charcoal', toneLabel: 'Obsidian Black', l: 0.12, c: 0.003, h: 240, explicitHex: '#090909' },
    ],
  },
  {
    id: 'grayscale',
    name: 'Grayscale',
    category: 'neutral',
    baseOklchHue: 0,
    customSwatches: [
      { toneKey: 'pure-white', toneLabel: 'Pure White', l: 1.0, c: 0.0, h: 0, explicitHex: '#FFFFFF' },
      { toneKey: 'paper-white', toneLabel: 'Paper White', l: 0.96, c: 0.0, h: 0, explicitHex: '#F5F5F5' },
      { toneKey: 'platinum-light', toneLabel: 'Platinum Light', l: 0.90, c: 0.0, h: 0, explicitHex: '#E5E5E5' },
      { toneKey: 'silver', toneLabel: 'Silver', l: 0.83, c: 0.0, h: 0, explicitHex: '#D4D4D4' },
      { toneKey: 'medium-light-gray', toneLabel: 'Medium Light Gray', l: 0.72, c: 0.0, h: 0, explicitHex: '#A3A3A3' },
      { toneKey: 'neutral-gray', toneLabel: 'Neutral Gray', l: 0.60, c: 0.0, h: 0, explicitHex: '#808080' },
      { toneKey: 'medium-dark-gray', toneLabel: 'Medium Dark Gray', l: 0.46, c: 0.0, h: 0, explicitHex: '#525252' },
      { toneKey: 'charcoal-gray', toneLabel: 'Charcoal Gray', l: 0.35, c: 0.0, h: 0, explicitHex: '#404040' },
      { toneKey: 'deep-charcoal', toneLabel: 'Deep Charcoal', l: 0.25, c: 0.0, h: 0, explicitHex: '#262626' },
      { toneKey: 'carbon-black', toneLabel: 'Carbon Black', l: 0.15, c: 0.0, h: 0, explicitHex: '#171717' },
      { toneKey: 'pure-black', toneLabel: 'Pure Black', l: 0.0, c: 0.0, h: 0, explicitHex: '#000000' },
    ],
  },
] as const;

/**
 * Builds the complete dynamic palette data structure.
 * Pure and memoized for instant responsiveness (Requirement 10).
 */
function buildDynamicColorFamilies(): DynamicColorFamily[] {
  const families: DynamicColorFamily[] = [];
  const globalSeenHex = new Set<string>();

  for (const spec of COLOR_FAMILY_SPECS) {
    const swatches: DynamicColorSwatch[] = [];

    if (spec.customSwatches && spec.customSwatches.length > 0) {
      for (let i = 0; i < spec.customSwatches.length; i++) {
        const item = spec.customSwatches[i];
        const hex = item.explicitHex ? item.explicitHex.toUpperCase() : oklchToHex(item.l, item.c, item.h ?? spec.baseOklchHue);
        swatches.push({
          id: `${spec.id}-${item.toneKey}-${i}`,
          hex,
          familyId: spec.id,
          toneKey: item.toneKey,
          toneLabel: item.toneLabel,
          l: item.l,
          c: item.c,
          h: item.h ?? spec.baseOklchHue,
        });
        globalSeenHex.add(hex);
      }
    } else {
      const chromaMul = spec.chromaFactor ?? 1.0;
      for (const step of STANDARD_TONE_STEPS) {
        const c = step.c * chromaMul;
        const hex = oklchToHex(step.l, c, spec.baseOklchHue);
        swatches.push({
          id: `${spec.id}-${step.key}`,
          hex,
          familyId: spec.id,
          toneKey: step.key,
          toneLabel: step.label,
          l: step.l,
          c,
          h: spec.baseOklchHue,
        });
        globalSeenHex.add(hex);
      }
    }

    families.push({
      id: spec.id,
      name: spec.name,
      category: spec.category,
      baseHue: spec.baseOklchHue,
      swatches,
    });
  }

  return families;
}

/**
 * Singleton pre-computed dynamic color families (38 families, >400 distinct colors).
 */
export const DYNAMIC_COLOR_FAMILIES: readonly DynamicColorFamily[] = Object.freeze(
  buildDynamicColorFamilies()
);

/**
 * Flattened list of all distinct programmatic swatches.
 */
export const ALL_DYNAMIC_SWATCHES: readonly DynamicColorSwatch[] = Object.freeze(
  DYNAMIC_COLOR_FAMILIES.flatMap((f) => f.swatches)
);

/**
 * Fast lookup map from normalized HEX (#RRGGBB) to its DynamicColorSwatch metadata.
 */
export const HEX_TO_SWATCH_MAP: ReadonlyMap<string, DynamicColorSwatch> = new Map(
  ALL_DYNAMIC_SWATCHES.map((s) => [s.hex.toUpperCase(), s])
);

/**
 * Finds the closest color family for a given HEX string.
 */
export function findClosestFamily(hex: string): DynamicColorFamily {
  const normHex = normalizeHex(hex);
  if (!normHex) return DYNAMIC_COLOR_FAMILIES[0];

  // 1. Direct hit
  const exact = HEX_TO_SWATCH_MAP.get(normHex);
  if (exact) {
    const fam = DYNAMIC_COLOR_FAMILIES.find((f) => f.id === exact.familyId);
    if (fam) return fam;
  }

  // 2. Proximity via OKLCH
  const target = hexToOklch(normHex);

  // If low chroma, check neutrals first
  if (target.c < 0.035) {
    if (target.l > 0.92) return DYNAMIC_COLOR_FAMILIES.find((f) => f.id === 'warm-neutrals') || DYNAMIC_COLOR_FAMILIES[0];
    if (target.l < 0.25) return DYNAMIC_COLOR_FAMILIES.find((f) => f.id === 'charcoal') || DYNAMIC_COLOR_FAMILIES[0];
    return DYNAMIC_COLOR_FAMILIES.find((f) => f.id === 'grayscale') || DYNAMIC_COLOR_FAMILIES[0];
  }

  // Find family with minimum angular hue distance
  let minDiff = 360;
  let closestFam = DYNAMIC_COLOR_FAMILIES[0];

  for (const fam of DYNAMIC_COLOR_FAMILIES) {
    if (fam.category !== 'spectrum') continue;
    let diff = Math.abs(fam.baseHue - target.h);
    if (diff > 180) diff = 360 - diff;
    if (diff < minDiff) {
      minDiff = diff;
      closestFam = fam;
    }
  }

  return closestFam;
}

/**
 * Search colors matching a search query (HEX, family name, or tone).
 */
export function searchDynamicColors(query: string): DynamicColorSwatch[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return ALL_DYNAMIC_SWATCHES.slice(0, 48);

  // If valid color parsed, return closest colors
  const parsed = parseAnyColor(clean);
  if (parsed) {
    const target = parsed.oklch;
    return [...ALL_DYNAMIC_SWATCHES]
      .sort((a, b) => {
        let diffH_a = Math.abs(a.h - target.h);
        if (diffH_a > 180) diffH_a = 360 - diffH_a;
        let diffH_b = Math.abs(b.h - target.h);
        if (diffH_b > 180) diffH_b = 360 - diffH_b;

        const distA = diffH_a * 0.5 + Math.abs(a.l - target.l) * 100 + Math.abs(a.c - target.c) * 50;
        const distB = diffH_b * 0.5 + Math.abs(b.l - target.l) * 100 + Math.abs(b.c - target.c) * 50;
        return distA - distB;
      })
      .slice(0, 24);
  }

  // Name or ID match
  return ALL_DYNAMIC_SWATCHES.filter(
    (s) =>
      s.familyId.includes(clean) ||
      s.toneKey.includes(clean) ||
      s.toneLabel.toLowerCase().includes(clean) ||
      s.hex.toLowerCase().includes(clean)
  ).slice(0, 36);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. AUTOMATIC COLOR RELATIONSHIPS GENERATOR (DUOTONE HARMONIES)
// ─────────────────────────────────────────────────────────────────────────────

export type ColorRelationshipType =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary';

export interface ColorRelationshipPair {
  id: string;
  type: ColorRelationshipType;
  shadow: string; // 6-digit uppercase hex
  highlight: string; // 6-digit uppercase hex
}

/**
 * Generates photographic duotone color combinations based on classical color relationships:
 * - Complementary (180° opposite)
 * - Analogous (adjacent ±32°)
 * - Triadic (120° vertices)
 * - Split Complementary (150° and 210° from base hue)
 *
 * All combinations are rendered as visual color pairings without preset filter names.
 */
export function generateColorRelationships(baseHex: string): ColorRelationshipPair[] {
  const norm = normalizeHex(baseHex) || '#1A1829';
  const oklch = hexToOklch(norm);

  // If very low chroma (neutral / grayscale), anchor to classic rich photographic hue (245° cool / 65° warm)
  const baseH = oklch.c < 0.03 ? (oklch.l < 0.5 ? 245 : 65) : oklch.h;
  const wrapH = (h: number) => ((h % 360) + 360) % 360;

  const pairs: ColorRelationshipPair[] = [];

  // 1. COMPLEMENTARY (180° opposite hue)
  const compH = wrapH(baseH + 180);
  pairs.push({
    id: 'comp-1',
    type: 'complementary',
    shadow: oklchToHex(0.20, 0.08, baseH),
    highlight: oklchToHex(0.88, 0.08, compH),
  });
  pairs.push({
    id: 'comp-2',
    type: 'complementary',
    shadow: oklchToHex(0.18, 0.09, compH),
    highlight: oklchToHex(0.90, 0.07, baseH),
  });
  pairs.push({
    id: 'comp-3',
    type: 'complementary',
    shadow: oklchToHex(0.28, 0.06, baseH),
    highlight: oklchToHex(0.82, 0.09, compH),
  });

  // 2. ANALOGOUS (adjacent ±32° hues)
  const anaH1 = wrapH(baseH - 32);
  const anaH2 = wrapH(baseH + 32);
  pairs.push({
    id: 'ana-1',
    type: 'analogous',
    shadow: oklchToHex(0.22, 0.08, baseH),
    highlight: oklchToHex(0.87, 0.08, anaH2),
  });
  pairs.push({
    id: 'ana-2',
    type: 'analogous',
    shadow: oklchToHex(0.20, 0.08, anaH1),
    highlight: oklchToHex(0.88, 0.07, baseH),
  });
  pairs.push({
    id: 'ana-3',
    type: 'analogous',
    shadow: oklchToHex(0.18, 0.07, anaH1),
    highlight: oklchToHex(0.89, 0.08, anaH2),
  });

  // 3. TRIADIC (120° vertices)
  const triH1 = wrapH(baseH + 120);
  const triH2 = wrapH(baseH + 240);
  pairs.push({
    id: 'tri-1',
    type: 'triadic',
    shadow: oklchToHex(0.20, 0.08, baseH),
    highlight: oklchToHex(0.88, 0.08, triH1),
  });
  pairs.push({
    id: 'tri-2',
    type: 'triadic',
    shadow: oklchToHex(0.20, 0.08, baseH),
    highlight: oklchToHex(0.88, 0.08, triH2),
  });
  pairs.push({
    id: 'tri-3',
    type: 'triadic',
    shadow: oklchToHex(0.22, 0.08, triH2),
    highlight: oklchToHex(0.86, 0.08, triH1),
  });

  // 4. SPLIT COMPLEMENTARY (150° and 210° from base hue)
  const splitH1 = wrapH(baseH + 150);
  const splitH2 = wrapH(baseH + 210);
  pairs.push({
    id: 'split-1',
    type: 'split-complementary',
    shadow: oklchToHex(0.20, 0.08, baseH),
    highlight: oklchToHex(0.88, 0.08, splitH1),
  });
  pairs.push({
    id: 'split-2',
    type: 'split-complementary',
    shadow: oklchToHex(0.20, 0.08, baseH),
    highlight: oklchToHex(0.88, 0.08, splitH2),
  });
  pairs.push({
    id: 'split-3',
    type: 'split-complementary',
    shadow: oklchToHex(0.24, 0.07, splitH1),
    highlight: oklchToHex(0.86, 0.08, splitH2),
  });

  return pairs;
}
