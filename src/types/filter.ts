export type RGBColor = [number, number, number];

export interface HslColor {
  hue: number; // 0–360°
  saturation: number; // 0–100%
  lightness: number; // 0–100%
}

export interface CustomPaletteValues {
  shadow: HslColor;
  midtone: HslColor;
  highlight: HslColor;
}

export interface TintDefinition {
  id: string;
  label: string;
  shadowColor: RGBColor;
  highlightColor: RGBColor;
  midtoneColor?: RGBColor;
  shadowHex?: string;
  highlightHex?: string;
  midtoneHex?: string;
  description?: string;
}

export interface PaletteDefinition {
  id: string;
  label: string;
  shadowHex: string;
  midtoneHex: string;
  highlightHex: string;
  shadowColor: RGBColor;
  midtoneColor: RGBColor;
  highlightColor: RGBColor;
  description?: string;
}

export interface FilterDefinition {
  id: string;
  label: string;
  monochrome?: boolean; // false = full color pass-through, true = monochrome/toned (default)
  ditherMode?: 'none' | 'bayer4x4' | 'bayer8x8'; // Ordered dithering mode
  blackPoint: number;
  whitePoint: number;
  gamma: number;
  contrast: number;
  exposure?: number;
  grain?: number;
  grainAmount?: number;
  grainSize?: number;
  vignette?: number;
  vignetteStrength?: number;
  shadows?: number;
  highlights?: number;
  blacksTrim?: number;
  whitesTrim?: number;
  sharpness?: number;
}

export interface AdjustmentValues {
  intensity: number; // 0 - 100%
  exposure: number; // -1.0 to +1.0
  contrast: number; // -50 to +50
  gamma?: number; // 0.5 to 1.5 (default 1.0)
  highlights: number; // -50 to +50
  shadows: number; // -50 to +50
  blacks: number; // -50 to +50
  whites: number; // -50 to +50
  grain: number; // 0 - 100% (multiplier of base)
  vignette: number; // 0 - 100% (multiplier of base)
  sharpness: number; // 0 - 100%
}

export const DEFAULT_ADJUSTMENT_VALUES: AdjustmentValues = {
  intensity: 100,
  exposure: 0.0,
  contrast: 0,
  gamma: 1.0,
  highlights: 0,
  shadows: 0,
  blacks: 0,
  whites: 0,
  grain: 100,
  vignette: 100,
  sharpness: 0,
};
