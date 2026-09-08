import { describe, it, expect, beforeEach } from 'vitest';
import { useFilterStore } from './filterStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';

describe('filterStore and adjustment lifecycle', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
  });

  it('initializes with classic default filter and default adjustments', () => {
    expect(useFilterStore.getState().activeFilterId).toBe('classic');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('updates specific adjustment override', () => {
    useFilterStore.getState().setAdjustmentOverride('exposure', 0.5);
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.5);
    expect(useFilterStore.getState().adjustmentOverrides.intensity).toBe(100);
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
});
