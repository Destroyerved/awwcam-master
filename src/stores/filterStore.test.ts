import { describe, it, expect, beforeEach } from 'vitest';
import { useFilterStore } from './filterStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { DEFAULT_TINT_ID } from '../filters/tints';

describe('filterStore, adjustment, and tone lifecycle', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
  });

  it('initializes with classic default filter, default adjustments, and neutral tint', () => {
    expect(useFilterStore.getState().activeFilterId).toBe('classic');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
    expect(useFilterStore.getState().activeTintId).toBe(DEFAULT_TINT_ID);
    expect(useFilterStore.getState().tintIntensity).toBe(1.0);
  });

  it('updates specific adjustment override', () => {
    useFilterStore.getState().setAdjustmentOverride('exposure', 0.5);
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.5);
    expect(useFilterStore.getState().adjustmentOverrides.intensity).toBe(100);
  });

  it('updates active tint and tint intensity independently from look filters', () => {
    useFilterStore.getState().setActiveTintId('sepia');
    useFilterStore.getState().setTintIntensity(0.65);

    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(useFilterStore.getState().tintIntensity).toBe(0.65);

    // Switching Look filter preserves the active Tone/Tint
    useFilterStore.getState().setActiveFilterId('noir');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(useFilterStore.getState().tintIntensity).toBe(0.65);
  });

  it('automatically resets adjustments to defaults when switching filters', () => {
    useFilterStore.getState().setAdjustmentOverrides({
      intensity: 30,
      exposure: -0.5,
      contrast: 40,
      sharpness: 60,
    });

    expect(useFilterStore.getState().adjustmentOverrides.intensity).toBe(30);

    // Switch filter to noir
    useFilterStore.getState().setActiveFilterId('noir');

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('resets adjustments when calling resetAdjustments()', () => {
    useFilterStore.getState().setAdjustmentOverrides({
      intensity: 20,
      grain: 0,
      vignette: 0,
    });

    useFilterStore.getState().resetAdjustments();

    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('resets tint when calling resetTint()', () => {
    useFilterStore.getState().setActiveTintId('cyanotype');
    useFilterStore.getState().setTintIntensity(0.5);

    useFilterStore.getState().resetTint();

    expect(useFilterStore.getState().activeTintId).toBe(DEFAULT_TINT_ID);
    expect(useFilterStore.getState().tintIntensity).toBe(1.0);
  });
});
