import {
  AdjustmentValues,
  DEFAULT_ADJUSTMENT_VALUES,
  FilterDefinition,
  TintDefinition,
  PaletteDefinition,
} from '../types/filter';
import {
  ColorTreatmentType,
  MonochromeSettings,
  DuotoneSettings,
} from '../types/colorTreatment';
import { hexToRgbNormalized } from './tints';
import { ToneParameters } from '../rendering/WebGL2Renderer';

export interface ColorTreatmentParameters {
  type?: ColorTreatmentType;
  monochrome?: Partial<MonochromeSettings>;
  duotone?: Partial<DuotoneSettings>;
}

/**
 * Pure function merging an active FilterDefinition with user AdjustmentValues
 * and optional Darkroom TintDefinition or 3-Way PaletteDefinition into final numerical shader uniforms.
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
 * - tint: TintDefinition | PaletteDefinition (shadow, midtone, and highlight RGB colors)
 * - tintIntensity: 0–1.0 (blends between neutral monochrome and color graded output)
 * - palette: PaletteDefinition (shadow, midtone, and highlight RGB colors for 3-way balance)
 * - paletteStrength: 0–1.0 (strength of 3-way color balance grading)
 */
export function applyAdjustments(
  filter: FilterDefinition,
  adjustments: Partial<AdjustmentValues> = {},
  tint?: TintDefinition | PaletteDefinition | null,
  tintIntensity = 1.0,
  palette?: PaletteDefinition | null,
  paletteStrength = 1.0,
  colorTreatment?: ColorTreatmentParameters | null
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

  // Gamma: 0.5 to 1.5 or ±50
  const baseGamma = filter.gamma ?? 1.0;
  const gammaDelta = merged.gamma !== undefined && merged.gamma !== 1.0 && merged.gamma !== 0
    ? (merged.gamma >= 0.2 && merged.gamma <= 3.0 ? (merged.gamma - 1.0) : (merged.gamma / 50.0) * 0.4)
    : 0.0;
  const gamma = Math.max(baseGamma + gammaDelta, 0.1);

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

  // 9. Color vs Monochrome: false = 0.0 (full color pass-through), true/undefined = 1.0 (monochrome)
  const monochrome = filter.monochrome === false ? 0.0 : 1.0;

  // 10. Darkroom Duotone Tone Colors & Intensity (Used when monochrome = 1.0)
  const isNeutralTint = !tint || tint.id === 'neutral' || tint.id === 'none';
  const shadowColor: [number, number, number] = tint && tint.shadowColor
    ? [tint.shadowColor[0], tint.shadowColor[1], tint.shadowColor[2]]
    : [0.0, 0.0, 0.0];
  const highlightColor: [number, number, number] = tint && tint.highlightColor
    ? [tint.highlightColor[0], tint.highlightColor[1], tint.highlightColor[2]]
    : [1.0, 1.0, 1.0];
  const midtoneColor: [number, number, number] = tint && tint.midtoneColor
    ? [tint.midtoneColor[0], tint.midtoneColor[1], tint.midtoneColor[2]]
    : [
        (shadowColor[0] + highlightColor[0]) * 0.5,
        (shadowColor[1] + highlightColor[1]) * 0.5,
        (shadowColor[2] + highlightColor[2]) * 0.5,
      ];
  const clampedTintIntensity = isNeutralTint
    ? 0.0
    : Math.min(Math.max(tintIntensity, 0.0), 1.0);

  // 11. 3-Way Color Balance Palette Colors & Strength (Applied to color images)
  const effectivePalette = palette || (tint && 'midtoneHex' in tint && tint.id !== 'neutral' ? (tint as PaletteDefinition) : null);
  const isNonePalette = !effectivePalette || effectivePalette.id === 'none';
  const shadowTintColor: [number, number, number] = effectivePalette && effectivePalette.shadowColor
    ? [effectivePalette.shadowColor[0], effectivePalette.shadowColor[1], effectivePalette.shadowColor[2]]
    : [0.0, 0.0, 0.0];
  const midtoneTintColor: [number, number, number] = effectivePalette && effectivePalette.midtoneColor
    ? [effectivePalette.midtoneColor[0], effectivePalette.midtoneColor[1], effectivePalette.midtoneColor[2]]
    : [0.5, 0.5, 0.5];
  const highlightTintColor: [number, number, number] = effectivePalette && effectivePalette.highlightColor
    ? [effectivePalette.highlightColor[0], effectivePalette.highlightColor[1], effectivePalette.highlightColor[2]]
    : [1.0, 1.0, 1.0];
  const clampedPaletteStrength = isNonePalette
    ? 0.0
    : Math.min(Math.max(palette ? paletteStrength : tintIntensity, 0.0), 1.0);

  // 12. Dithering Mode: 'none' = 0.0, 'bayer4x4' = 1.0, 'bayer8x8' = 2.0
  const ditherMode =
    filter.ditherMode === 'bayer8x8'
      ? 2.0
      : filter.ditherMode === 'bayer4x4'
      ? 1.0
      : 0.0;

  // 13. Custom Color Treatment parameters (Monochrome & Duotone)
  const treatmentType = colorTreatment?.type || 'none';
  const colorTreatmentType =
    treatmentType === 'monochrome' ? 1.0 : treatmentType === 'duotone' ? 2.0 : 0.0;

  const monoHex = (colorTreatment?.monochrome?.color || '').trim();
  const monoColor = monoHex ? hexToRgbNormalized(monoHex) : [0.0, 0.0, 0.0] as [number, number, number];
  const monoHasTint = monoHex.length > 0 ? 1.0 : 0.0;
  const monoStrength = Math.min(1.0, Math.max(0.0, colorTreatment?.monochrome?.strength ?? 1.0));
  const monoContrast = Math.min(2.0, Math.max(0.5, colorTreatment?.monochrome?.contrast ?? 1.0));
  const monoBlackPoint = Math.min(1.0, Math.max(0.0, colorTreatment?.monochrome?.blackPoint ?? 0.0));
  const monoWhitePoint = Math.min(1.0, Math.max(0.0, colorTreatment?.monochrome?.whitePoint ?? 1.0));

  const duoShadowHex = (colorTreatment?.duotone?.shadowColor || '#1A1829').trim();
  const duoHighlightHex = (colorTreatment?.duotone?.highlightColor || '#F4E8D0').trim();
  const duoShadowColor = hexToRgbNormalized(duoShadowHex);
  const duoHighlightColor = hexToRgbNormalized(duoHighlightHex);
  const duoStrength = Math.min(1.0, Math.max(0.0, colorTreatment?.duotone?.strength ?? 1.0));
  const duoMidpoint = Math.min(0.99, Math.max(0.01, colorTreatment?.duotone?.midpoint ?? 0.5));
  const duoContrast = Math.min(2.0, Math.max(0.0, colorTreatment?.duotone?.contrast ?? 1.0));
  const duoBlackPoint = Math.min(1.0, Math.max(0.0, colorTreatment?.duotone?.blackPoint ?? 0.0));
  const duoWhitePoint = Math.min(1.0, Math.max(0.0, colorTreatment?.duotone?.whitePoint ?? 1.0));

  return {
    intensity,
    exposure,
    blackPoint: filter.blackPoint,
    whitePoint: filter.whitePoint,
    gamma,
    contrast,
    shadows,
    highlights,
    blacksTrim,
    whitesTrim,
    vignetteStrength,
    grainAmount,
    grainSize: filter.grainSize ?? 1.0,
    sharpness,
    monochrome,
    ditherMode,
    shadowColor,
    midtoneColor,
    highlightColor,
    tintIntensity: clampedTintIntensity,
    shadowTintColor,
    midtoneTintColor,
    highlightTintColor,
    paletteStrength: clampedPaletteStrength,
    colorTreatmentType,
    monoColor,
    monoHasTint,
    monoStrength,
    monoContrast,
    monoBlackPoint,
    monoWhitePoint,
    duoShadowColor,
    duoHighlightColor,
    duoStrength,
    duoMidpoint,
    duoContrast,
    duoBlackPoint,
    duoWhitePoint,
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
    monochrome: a.monochrome * invT + b.monochrome * t,
    ditherMode: alpha < 0.5 ? a.ditherMode : b.ditherMode,
    shadowColor: [
      a.shadowColor[0] * invT + b.shadowColor[0] * t,
      a.shadowColor[1] * invT + b.shadowColor[1] * t,
      a.shadowColor[2] * invT + b.shadowColor[2] * t,
    ],
    midtoneColor: [
      a.midtoneColor[0] * invT + b.midtoneColor[0] * t,
      a.midtoneColor[1] * invT + b.midtoneColor[1] * t,
      a.midtoneColor[2] * invT + b.midtoneColor[2] * t,
    ],
    highlightColor: [
      a.highlightColor[0] * invT + b.highlightColor[0] * t,
      a.highlightColor[1] * invT + b.highlightColor[1] * t,
      a.highlightColor[2] * invT + b.highlightColor[2] * t,
    ],
    tintIntensity: a.tintIntensity * invT + b.tintIntensity * t,
    shadowTintColor: [
      a.shadowTintColor[0] * invT + b.shadowTintColor[0] * t,
      a.shadowTintColor[1] * invT + b.shadowTintColor[1] * t,
      a.shadowTintColor[2] * invT + b.shadowTintColor[2] * t,
    ],
    midtoneTintColor: [
      a.midtoneTintColor[0] * invT + b.midtoneTintColor[0] * t,
      a.midtoneTintColor[1] * invT + b.midtoneTintColor[1] * t,
      a.midtoneTintColor[2] * invT + b.midtoneTintColor[2] * t,
    ],
    highlightTintColor: [
      a.highlightTintColor[0] * invT + b.highlightTintColor[0] * t,
      a.highlightTintColor[1] * invT + b.highlightTintColor[1] * t,
      a.highlightTintColor[2] * invT + b.highlightTintColor[2] * t,
    ],
    paletteStrength: a.paletteStrength * invT + b.paletteStrength * t,
    colorTreatmentType: alpha < 0.5 ? (a.colorTreatmentType ?? 0.0) : (b.colorTreatmentType ?? 0.0),
    monoColor: [
      (a.monoColor?.[0] ?? 0.0) * invT + (b.monoColor?.[0] ?? 0.0) * t,
      (a.monoColor?.[1] ?? 0.0) * invT + (b.monoColor?.[1] ?? 0.0) * t,
      (a.monoColor?.[2] ?? 0.0) * invT + (b.monoColor?.[2] ?? 0.0) * t,
    ],
    monoHasTint: alpha < 0.5 ? (a.monoHasTint ?? 0.0) : (b.monoHasTint ?? 0.0),
    monoStrength: (a.monoStrength ?? 1.0) * invT + (b.monoStrength ?? 1.0) * t,
    monoContrast: (a.monoContrast ?? 1.0) * invT + (b.monoContrast ?? 1.0) * t,
    monoBlackPoint: (a.monoBlackPoint ?? 0.0) * invT + (b.monoBlackPoint ?? 0.0) * t,
    monoWhitePoint: (a.monoWhitePoint ?? 1.0) * invT + (b.monoWhitePoint ?? 1.0) * t,
    duoShadowColor: [
      (a.duoShadowColor?.[0] ?? 0.0) * invT + (b.duoShadowColor?.[0] ?? 0.0) * t,
      (a.duoShadowColor?.[1] ?? 0.0) * invT + (b.duoShadowColor?.[1] ?? 0.0) * t,
      (a.duoShadowColor?.[2] ?? 0.0) * invT + (b.duoShadowColor?.[2] ?? 0.0) * t,
    ],
    duoHighlightColor: [
      (a.duoHighlightColor?.[0] ?? 1.0) * invT + (b.duoHighlightColor?.[0] ?? 1.0) * t,
      (a.duoHighlightColor?.[1] ?? 1.0) * invT + (b.duoHighlightColor?.[1] ?? 1.0) * t,
      (a.duoHighlightColor?.[2] ?? 1.0) * invT + (b.duoHighlightColor?.[2] ?? 1.0) * t,
    ],
    duoStrength: (a.duoStrength ?? 1.0) * invT + (b.duoStrength ?? 1.0) * t,
    duoMidpoint: (a.duoMidpoint ?? 0.5) * invT + (b.duoMidpoint ?? 0.5) * t,
    duoContrast: (a.duoContrast ?? 1.0) * invT + (b.duoContrast ?? 1.0) * t,
    duoBlackPoint: (a.duoBlackPoint ?? 0.0) * invT + (b.duoBlackPoint ?? 0.0) * t,
    duoWhitePoint: (a.duoWhitePoint ?? 1.0) * invT + (b.duoWhitePoint ?? 1.0) * t,
  };
}
