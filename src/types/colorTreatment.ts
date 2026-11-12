import { RGBColor } from './filter';

export type { RGBColor };

/**
 * High-level Color Treatment type.
 * - 'none': Bypasses treatment; retains Look/Tone color or neutral monochrome.
 * - 'monochrome': Converts image to luminance, preserves dynamic range, applies single tint.
 * - 'duotone': Maps shadows to one color and highlights to another, blended across midpoint.
 */
export type ColorTreatmentType = 'none' | 'monochrome' | 'duotone';

/**
 * Settings for single-tint Monochrome treatment.
 */
export interface MonochromeSettings {
  /** 6-digit hex color (e.g. '#E4D2A8') or empty string '' for neutral grayscale */
  color: string;
  /** Tint blend strength [0.0..1.0]. 0.0 yields neutral grayscale */
  strength: number;
  /** Contrast multiplier [0.5..2.0], centered at 0.5 midpoint. Baseline: 1.0 */
  contrast: number;
  /** Black clipping / remapping point [0.0..1.0]. Baseline: 0.0 */
  blackPoint: number;
  /** White clipping / remapping point [0.0..1.0]. Baseline: 1.0 */
  whitePoint: number;
}

/**
 * Settings for dual-color Duotone treatment.
 */
export interface DuotoneSettings {
  /** Shadow anchor color as 6-digit hex (e.g. '#1A1829') */
  shadowColor: string;
  /** Highlight anchor color as 6-digit hex (e.g. '#F4E8D0') */
  highlightColor: string;
  /** Duotone blend strength [0.0..1.0]. 0.0 retains underlying Look color */
  strength: number;
  /** Luminance midpoint where shadow and highlight blend 50/50 [0.01..0.99]. Baseline: 0.5 */
  midpoint: number;
  /** Contrast multiplier [0.0..2.0], centered at 0.5 midpoint. Baseline: 1.0 */
  contrast: number;
  /** Black clipping / remapping point [0.0..1.0]. Baseline: 0.0 */
  blackPoint: number;
  /** White clipping / remapping point [0.0..1.0]. Baseline: 1.0 */
  whitePoint: number;
}

/**
 * User-saved or curated color swatch for quick access.
 */
export interface ColorSwatch {
  id: string;
  hex: string;
  label?: string;
  createdAt: number;
}

/**
 * User-saved custom paired Duotone combination.
 */
export interface CustomDuotonePair {
  id: string;
  shadowColor: string;
  highlightColor: string;
  label?: string;
  createdAt: number;
}

/**
 * Complete serializable Color Treatment state.
 */
export interface ColorTreatmentState {
  activeColorTreatment: ColorTreatmentType;
  monochromeSettings: MonochromeSettings;
  duotoneSettings: DuotoneSettings;
  savedSwatches: ColorSwatch[];
  savedDuotonePairs?: CustomDuotonePair[];
  recentColors: string[];
  favoriteColors: string[];
}

export const DEFAULT_FAVORITE_COLORS: readonly string[] = [
  '#829CB8', // Steely slate
  '#D97706', // Rich amber
  '#0B1B33', // Deep Prussian blue
  '#E4D2A8', // Archival cream
  '#064E3B', // Deep emerald
  '#831843', // Deep ruby plum
] as const;

export const DEFAULT_MONOCHROME_SETTINGS: MonochromeSettings = {
  color: '', // Neutral grayscale by default
  strength: 1.0,
  contrast: 1.0,
  blackPoint: 0.0,
  whitePoint: 1.0,
};

export const DEFAULT_DUOTONE_SETTINGS: DuotoneSettings = {
  shadowColor: '#1A1829',    // Deep obsidian violet
  highlightColor: '#F4E8D0', // Warm archival cream
  strength: 1.0,
  midpoint: 0.5,
  contrast: 1.0,
  blackPoint: 0.0,
  whitePoint: 1.0,
};

/**
 * Curated initial swatches inspired by classic darkroom and alternative photographic processes.
 */
export const CURATED_SWATCHES: readonly ColorSwatch[] = [
  { id: 'sepia-warm', hex: '#2B1B0E', label: 'Raw Umber', createdAt: 0 },
  { id: 'sepia-light', hex: '#E4D2A8', label: 'Archival Cream', createdAt: 0 },
  { id: 'cyanotype-deep', hex: '#0B1B33', label: 'Prussian Blue', createdAt: 0 },
  { id: 'cyanotype-ice', hex: '#C9DCEF', label: 'Ice Blue', createdAt: 0 },
  { id: 'selenium-plum', hex: '#221420', label: 'Selenium Plum', createdAt: 0 },
  { id: 'selenium-tint', hex: '#E4D3E0', label: 'Pale Mauve', createdAt: 0 },
  { id: 'slate-deep', hex: '#10161C', label: 'Slate Charcoal', createdAt: 0 },
  { id: 'slate-cool', hex: '#D6DEE4', label: 'Cool Silver', createdAt: 0 },
  { id: 'platinum-base', hex: '#1C1916', label: 'Warm Charcoal', createdAt: 0 },
  { id: 'platinum-high', hex: '#F2ECE0', label: 'Platinum Cream', createdAt: 0 },
  { id: 'amber-rich', hex: '#D97706', label: 'Rich Amber', createdAt: 0 },
  { id: 'emerald-deep', hex: '#064E3B', label: 'Deep Emerald', createdAt: 0 },
] as const;
