import { describe, it, expect } from 'vitest';
import { applyAdjustments } from './applyAdjustments';
import { FILTER_REGISTRY } from './registry';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';

describe('applyAdjustments pure function', () => {
  const classic = FILTER_REGISTRY[0]; // CLASSIC: blackPoint: 0.03, whitePoint: 0.97, gamma: 1.0, contrast: 1.05, grain: 0.02, vignette: 0.05

  it('produces matching base parameters when adjustments are at default values', () => {
    const result = applyAdjustments(classic, DEFAULT_ADJUSTMENT_VALUES);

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
    expect(applyAdjustments(classic, { sharpness: 0 }).sharpness).toBe(0.0);
    expect(applyAdjustments(classic, { sharpness: 50 }).sharpness).toBe(0.5);
    expect(applyAdjustments(classic, { sharpness: 100 }).sharpness).toBe(1.0);
  });
});
