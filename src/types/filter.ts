export interface FilterDefinition {
  id: string;
  label: string;
  blackPoint: number;
  whitePoint: number;
  gamma: number;
  contrast: number;
  grainAmount: number;
  grainSize: number;
  vignetteStrength: number;
}

export interface AdjustmentValues {
  intensity: number;
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  blacks: number;
  whites: number;
  grain: number;
  vignette: number;
  sharpness: number;
}

export const DEFAULT_ADJUSTMENT_VALUES: AdjustmentValues = {
  intensity: 1.0,
  exposure: 0.0,
  contrast: 0.0,
  highlights: 0.0,
  shadows: 0.0,
  blacks: 0.0,
  whites: 0.0,
  grain: 0.0,
  vignette: 0.0,
  sharpness: 0.0,
};
