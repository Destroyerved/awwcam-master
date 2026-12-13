import { describe, it, expect } from 'vitest';
import { applyAdjustments, blendToneParameters } from './applyAdjustments';
import { FILTER_REGISTRY } from './registry';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { getTintById, getPaletteById } from './tints';

describe('applyAdjustments pure function', () => {
  const original = FILTER_REGISTRY[0]; // ORIGINAL (none): monochrome: false, blackPoint: 0, whitePoint: 1, gamma: 1, contrast: 1
  const classic = FILTER_REGISTRY[1]; // CLASSIC: monochrome: true, blackPoint: 0.03, whitePoint: 0.97, gamma: 1.0, contrast: 1.05, grain: 0.02, vignette: 0.05

  it('produces pass-through parameters with monochrome = 0.0 for ORIGINAL filter', () => {
    const result = applyAdjustments(original, DEFAULT_ADJUSTMENT_VALUES);

    expect(result.monochrome).toBe(0.0);
    expect(result.intensity).toBe(1.0);
    expect(result.exposure).toBe(0.0);
    expect(result.blackPoint).toBe(0.0);
    expect(result.whitePoint).toBe(1.0);
    expect(result.gamma).toBe(1.0);
    expect(result.contrast).toBe(1.0);
    expect(result.grainAmount).toBe(0.0);
    expect(result.vignetteStrength).toBe(0.0);
  });

  it('produces matching base parameters with monochrome = 1.0 when adjustments are at default values for CLASSIC', () => {
    const result = applyAdjustments(classic, DEFAULT_ADJUSTMENT_VALUES);

    expect(result.monochrome).toBe(1.0);
    expect(result.intensity).toBe(1.0);
    expect(result.exposure).toBe(0.0);
    expect(result.blackPoint).toBe(0.03);
    expect(result.whitePoint).toBe(0.97);
    expect(result.gamma).toBe(1.0);
    expect(result.contrast).toBe(1.05);
    expect(result.shadows).toBe(0.0);
    expect(result.highlights).toBe(0.0);
    expect(result.blacksTrim).toBe(0.0);
    expect(result.whitesTrim).toBe(0.0);
    expect(result.grainAmount).toBeCloseTo(0.02);
    expect(result.vignetteStrength).toBeCloseTo(0.05);
    expect(result.sharpness).toBe(0.0);
    // Default neutral tone verification
    expect(result.shadowColor).toEqual([0.0, 0.0, 0.0]);
    expect(result.highlightColor).toEqual([1.0, 1.0, 1.0]);
    expect(result.tintIntensity).toBe(0.0);
  });

  it('scales intensity from 0% to 100% for in-shader mixing', () => {
    expect(applyAdjustments(classic, { intensity: 0 }).intensity).toBe(0.0);
    expect(applyAdjustments(classic, { intensity: 50 }).intensity).toBe(0.5);
    expect(applyAdjustments(classic, { intensity: 100 }).intensity).toBe(1.0);
    // Clamping checks
    expect(applyAdjustments(classic, { intensity: -10 }).intensity).toBe(0.0);
    expect(applyAdjustments(classic, { intensity: 120 }).intensity).toBe(1.0);
  });

  it('adjusts exposure within ±1.0 EV', () => {
    expect(applyAdjustments(classic, { exposure: 0.5 }).exposure).toBe(0.5);
    expect(applyAdjustments(classic, { exposure: -0.75 }).exposure).toBe(-0.75);
    expect(applyAdjustments(classic, { exposure: 2.0 }).exposure).toBe(1.0); // clamped to +1.0
  });

  it('adjusts contrast, highlights, shadows, blacks, whites with ±50 scale', () => {
    const adjusted = applyAdjustments(classic, {
      contrast: 25,
      highlights: 50,
      shadows: -50,
      blacks: 25,
      whites: -25,
    });

    expect(adjusted.contrast).toBeCloseTo(1.05 + 0.2);
    expect(adjusted.highlights).toBe(1.0);
    expect(adjusted.shadows).toBe(-1.0);
    expect(adjusted.blacksTrim).toBe(0.5);
    expect(adjusted.whitesTrim).toBe(-0.5);
  });

  it('multiplies filter base grain by 0–100% grain adjustment', () => {
    // base grain is 0.02
    expect(applyAdjustments(classic, { grain: 100 }).grainAmount).toBeCloseTo(0.02);
    expect(applyAdjustments(classic, { grain: 50 }).grainAmount).toBeCloseTo(0.01);
    expect(applyAdjustments(classic, { grain: 0 }).grainAmount).toBe(0.0);
  });

  it('multiplies filter base vignette by 0–100% vignette adjustment', () => {
    // base vignette is 0.05
    expect(applyAdjustments(classic, { vignette: 100 }).vignetteStrength).toBeCloseTo(0.05);
    expect(applyAdjustments(classic, { vignette: 50 }).vignetteStrength).toBeCloseTo(0.025);
    expect(applyAdjustments(classic, { vignette: 0 }).vignetteStrength).toBe(0.0);
  });

  it('scales sharpness from 0 to 1.0', () => {
    expect(applyAdjustments(classic, { sharpness: 100 }).sharpness).toBe(1.0);
    expect(applyAdjustments(classic, { sharpness: 50 }).sharpness).toBe(0.5);
    expect(applyAdjustments(classic, { sharpness: 150 }).sharpness).toBe(1.0); // clamped
  });

  it('populates shadowColor, highlightColor, and tintIntensity from TintDefinition', () => {
    const sepia = getTintById('sepia');
    const cyanotype = getTintById('cyanotype');

    const sepiaResult = applyAdjustments(classic, {}, sepia, 0.75);
    expect(sepiaResult.shadowColor).toEqual(sepia.shadowColor);
    expect(sepiaResult.highlightColor).toEqual(sepia.highlightColor);
    expect(sepiaResult.tintIntensity).toBe(0.75);

    const cyanResult = applyAdjustments(classic, {}, cyanotype, 1.0);
    expect(cyanResult.shadowColor).toEqual(cyanotype.shadowColor);
    expect(cyanResult.highlightColor).toEqual(cyanotype.highlightColor);
    expect(cyanResult.tintIntensity).toBe(1.0);
  });

  describe('blendToneParameters helper', () => {
    it('returns first params when alpha is 0.0', () => {
      const a = applyAdjustments(FILTER_REGISTRY[0], {}, getTintById('sepia'), 0.8);
      const b = applyAdjustments(FILTER_REGISTRY[1], {}, getTintById('cyanotype'), 0.4);
      const blended = blendToneParameters(a, b, 0.0);

      expect(blended.exposure).toBeCloseTo(a.exposure);
      expect(blended.contrast).toBeCloseTo(a.contrast);
      expect(blended.gamma).toBeCloseTo(a.gamma);
      expect(blended.shadowColor).toEqual(a.shadowColor);
      expect(blended.highlightColor).toEqual(a.highlightColor);
      expect(blended.tintIntensity).toBeCloseTo(0.8);
    });

    it('returns second params when alpha is 1.0', () => {
      const a = applyAdjustments(FILTER_REGISTRY[0], {}, getTintById('sepia'), 0.8);
      const b = applyAdjustments(FILTER_REGISTRY[1], {}, getTintById('cyanotype'), 0.4);
      const blended = blendToneParameters(a, b, 1.0);

      expect(blended.exposure).toBeCloseTo(b.exposure);
      expect(blended.contrast).toBeCloseTo(b.contrast);
      expect(blended.gamma).toBeCloseTo(b.gamma);
      expect(blended.shadowColor).toEqual(b.shadowColor);
      expect(blended.highlightColor).toEqual(b.highlightColor);
      expect(blended.tintIntensity).toBeCloseTo(0.4);
    });

    it('interpolates linearly when alpha is 0.5', () => {
      const a = applyAdjustments(FILTER_REGISTRY[0], {}, getTintById('sepia'), 1.0);
      const b = applyAdjustments(FILTER_REGISTRY[1], {}, getTintById('neutral'), 0.0);
      const blended = blendToneParameters(a, b, 0.5);

      expect(blended.exposure).toBeCloseTo((a.exposure + b.exposure) / 2);
      expect(blended.contrast).toBeCloseTo((a.contrast + b.contrast) / 2);
      expect(blended.gamma).toBeCloseTo((a.gamma + b.gamma) / 2);
      expect(blended.blackPoint).toBeCloseTo((a.blackPoint + b.blackPoint) / 2);
      expect(blended.whitePoint).toBeCloseTo((a.whitePoint + b.whitePoint) / 2);
      expect(blended.tintIntensity).toBeCloseTo(0.5);
      expect(blended.shadowColor[0]).toBeCloseTo((a.shadowColor[0] + b.shadowColor[0]) / 2);
    });
  });

  describe('monochrome and tint intensity across all filter registry presets', () => {
    it('sets monochrome = 0.0 for none (ORIGINAL) and monochrome = 1.0 for the other 8 looks', () => {
      FILTER_REGISTRY.forEach((filter) => {
        const params = applyAdjustments(filter);
        if (filter.id === 'none') {
          expect(params.monochrome).toBe(0.0);
        } else {
          expect(params.monochrome).toBe(1.0);
        }
      });
    });

    it('sets tintIntensity = 0.0 for neutral tint and retains intensity for active tints', () => {
      const neutralParams = applyAdjustments(original, {}, getTintById('neutral'), 1.0);
      expect(neutralParams.tintIntensity).toBe(0.0);

      const sepiaParams = applyAdjustments(original, {}, getTintById('sepia'), 0.8);
      expect(sepiaParams.tintIntensity).toBe(0.8);
    });
  });

  describe('3-way color balance palette integration', () => {
    it('populates shadowTintColor, midtoneTintColor, highlightTintColor, and paletteStrength from PaletteDefinition', () => {
      const cp = getPaletteById('cyberpunk');
      const result = applyAdjustments(original, {}, null, 1.0, cp, 0.85);

      expect(result.shadowTintColor).toEqual(cp.shadowColor);
      expect(result.midtoneTintColor).toEqual(cp.midtoneColor);
      expect(result.highlightTintColor).toEqual(cp.highlightColor);
      expect(result.paletteStrength).toBe(0.85);
      expect(result.monochrome).toBe(0.0);
    });

    it('sets paletteStrength = 0.0 for none palette preset', () => {
      const nonePalette = getPaletteById('none');
      const result = applyAdjustments(original, {}, null, 1.0, nonePalette, 1.0);

      expect(result.paletteStrength).toBe(0.0);
    });
  });

  describe('ditherMode parameter mapping', () => {
    it('maps ditherMode correctly: none -> 0.0, bayer4x4 -> 1.0, bayer8x8 -> 2.0', () => {
      const ditherFilter = FILTER_REGISTRY.find((f) => f.id === 'dither-1bit')!;
      expect(ditherFilter).toBeDefined();
      const params = applyAdjustments(ditherFilter);
      expect(params.ditherMode).toBe(1.0);

      const noneParams = applyAdjustments(original);
      expect(noneParams.ditherMode).toBe(0.0);

      const bayer8Filter = { ...ditherFilter, ditherMode: 'bayer8x8' as const };
      const bayer8Params = applyAdjustments(bayer8Filter);
      expect(bayer8Params.ditherMode).toBe(2.0);
    });

    it('interpolates ditherMode step-wise in blendToneParameters', () => {
      const a = applyAdjustments(original); // 0.0
      const ditherFilter = FILTER_REGISTRY.find((f) => f.id === 'dither-1bit')!;
      const b = applyAdjustments(ditherFilter); // 1.0

      expect(blendToneParameters(a, b, 0.4).ditherMode).toBe(0.0);
      expect(blendToneParameters(a, b, 0.6).ditherMode).toBe(1.0);
    });
  });

  describe('Color Treatment parameter mapping', () => {
    it('defaults to colorTreatmentType 0.0 when none is provided', () => {
      const params = applyAdjustments(original);
      expect(params.colorTreatmentType).toBe(0.0);
      expect(params.monoHasTint).toBe(0.0);
    });

    it('maps monochrome treatment correctly', () => {
      const params = applyAdjustments(original, {}, null, 1.0, null, 1.0, {
        type: 'monochrome',
        monochrome: {
          color: '#829CB8',
          strength: 0.8,
          contrast: 1.25,
          blackPoint: 0.05,
          whitePoint: 0.95,
        },
      });

      expect(params.colorTreatmentType).toBe(1.0);
      expect(params.monoHasTint).toBe(1.0);
      expect(params.monoStrength).toBeCloseTo(0.8);
      expect(params.monoContrast).toBeCloseTo(1.25);
      expect(params.monoBlackPoint).toBeCloseTo(0.05);
      expect(params.monoWhitePoint).toBeCloseTo(0.95);
      // #829CB8 -> 130/255, 156/255, 184/255
      expect(params.monoColor![0]).toBeCloseTo(130 / 255);
      expect(params.monoColor![1]).toBeCloseTo(156 / 255);
      expect(params.monoColor![2]).toBeCloseTo(184 / 255);
    });

    it('handles neutral monochrome with no tint', () => {
      const params = applyAdjustments(original, {}, null, 1.0, null, 1.0, {
        type: 'monochrome',
        monochrome: {
          color: '',
          strength: 1.0,
        },
      });

      expect(params.colorTreatmentType).toBe(1.0);
      expect(params.monoHasTint).toBe(0.0);
    });
  });
});
