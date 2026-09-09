import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES, FilterDefinition } from '../types/filter';
import { ToneParameters } from '../rendering/WebGL2Renderer';

/**
 * Pure function merging an active FilterDefinition with user AdjustmentValues
 * into final numerical shader uniforms.
 *
 * Ranges:
 * - intensity: 0–100% (mixes neutral Rec.709 L vs full-filter L in shader)
 * - exposure: ±1.0 EV
 * - contrast: ±50
 * - highlights: ±50
 * - shadows: ±50
 * - blacks: ±50
 * - whites: ±50
 * - grain: 0–100% (multiplies filter base grain)
 * - vignette: 0–100% (multiplies filter base vignette)
 * - sharpness: 0–100%
 */
export function applyAdjustments(
  filter: FilterDefinition,
  adjustments: Partial<AdjustmentValues> = {}
): ToneParameters {
  const merged: AdjustmentValues = {
    ...DEFAULT_ADJUSTMENT_VALUES,
    ...adjustments,
  };

  // 1. Intensity: 0–100% mapped to 0.0–1.0 in-shader mix factor
  const intensity = Math.min(Math.max(merged.intensity / 100.0, 0.0), 1.0);

  // 2. Exposure: ±1.0 EV
  const baseExposure = filter.exposure ?? 0.0;
  const exposureDelta = Math.min(Math.max(merged.exposure, -1.0), 1.0);
  const exposure = baseExposure + exposureDelta;

  // 3. Contrast: ±50
  const contrastDelta = (Math.min(Math.max(merged.contrast, -50), 50) / 50.0) * 0.4;
  const contrast = Math.max(filter.contrast + contrastDelta, 0.1);

  // 4. Highlights & Shadows: ±50
  const highlightsDelta = Math.min(Math.max(merged.highlights, -50), 50) / 50.0;
  const highlights = (filter.highlights ?? 0.0) + highlightsDelta;

  const shadowsDelta = Math.min(Math.max(merged.shadows, -50), 50) / 50.0;
  const shadows = (filter.shadows ?? 0.0) + shadowsDelta;

  // 5. Blacks & Whites Extremes Trim: ±50
  const blacksDelta = Math.min(Math.max(merged.blacks, -50), 50) / 50.0;
  const blacksTrim = (filter.blacksTrim ?? 0.0) + blacksDelta;

  const whitesDelta = Math.min(Math.max(merged.whites, -50), 50) / 50.0;
  const whitesTrim = (filter.whitesTrim ?? 0.0) + whitesDelta;

  // 6. Grain: 0–100% multiplying filter base
  const baseGrain = filter.grainAmount ?? filter.grain ?? 0.02;
  const grainMultiplier = Math.max(Math.min(merged.grain, 100), 0) / 100.0;
  const grainAmount = baseGrain * grainMultiplier;

  // 7. Vignette: 0–100% multiplying filter base
  const baseVignette = filter.vignetteStrength ?? filter.vignette ?? 0.05;
  const vignetteMultiplier = Math.max(Math.min(merged.vignette, 100), 0) / 100.0;
  const vignetteStrength = baseVignette * vignetteMultiplier;

  // 8. Sharpness: 0–100%
  const sharpnessDelta = Math.max(Math.min(merged.sharpness, 100), 0) / 100.0;
  const sharpness = (filter.sharpness ?? 0.0) + sharpnessDelta;

  return {
    intensity,
    exposure,
    blackPoint: filter.blackPoint,
    whitePoint: filter.whitePoint,
    gamma: filter.gamma,
    contrast,
    shadows,
    highlights,
    blacksTrim,
    whitesTrim,
    vignetteStrength,
    grainAmount,
    grainSize: filter.grainSize ?? 1.0,
    sharpness,
  };
}

/**
 * Linearly interpolates (blends) between two ToneParameters objects
 * given a blend factor alpha in [0.0, 1.0].
 * alpha = 0.0 -> returns a
 * alpha = 1.0 -> returns b
 */
export function blendToneParameters(
  a: ToneParameters,
  b: ToneParameters,
  alpha: number
): ToneParameters {
  const t = Math.max(0, Math.min(1, alpha));
  const invT = 1.0 - t;

  return {
    intensity: a.intensity * invT + b.intensity * t,
    exposure: a.exposure * invT + b.exposure * t,
    blackPoint: a.blackPoint * invT + b.blackPoint * t,
    whitePoint: a.whitePoint * invT + b.whitePoint * t,
    gamma: a.gamma * invT + b.gamma * t,
    contrast: a.contrast * invT + b.contrast * t,
    shadows: a.shadows * invT + b.shadows * t,
    highlights: a.highlights * invT + b.highlights * t,
    blacksTrim: a.blacksTrim * invT + b.blacksTrim * t,
    whitesTrim: a.whitesTrim * invT + b.whitesTrim * t,
    vignetteStrength: a.vignetteStrength * invT + b.vignetteStrength * t,
    grainAmount: a.grainAmount * invT + b.grainAmount * t,
    grainSize: a.grainSize * invT + b.grainSize * t,
    sharpness: a.sharpness * invT + b.sharpness * t,
  };
}
