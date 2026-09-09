import { create } from 'zustand';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { DEFAULT_FILTER_ID } from '../filters/registry';
import {
  DEFAULT_TINT_ID,
  CustomTintValues,
  DEFAULT_CUSTOM_TINT,
} from '../filters/tints';

export interface FilterState {
  activeFilterId: string;
  adjustmentOverrides: AdjustmentValues;
  activeTintId: string;
  tintIntensity: number; // 0.0 to 1.0
  customTint: CustomTintValues;

  // Actions
  setActiveFilterId: (id: string) => void;
  setActiveTintId: (id: string) => void;
  setTintIntensity: (intensity: number) => void;
  setCustomTint: (custom: Partial<CustomTintValues>) => void;
  setCustomHue: (hue: number) => void;
  setCustomDepth: (depth: number) => void;
  setCustomWarmth: (warmth: number) => void;
  setAdjustmentOverride: <K extends keyof AdjustmentValues>(
    key: K,
    value: AdjustmentValues[K]
  ) => void;
  setAdjustmentOverrides: (overrides: Partial<AdjustmentValues>) => void;
  resetAdjustments: () => void;
  resetTint: () => void;
  resetFilter: () => void;
}

const initialState = {
  activeFilterId: DEFAULT_FILTER_ID,
  adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
  activeTintId: DEFAULT_TINT_ID,
  tintIntensity: 1.0,
  customTint: { ...DEFAULT_CUSTOM_TINT },
};

export const useFilterStore = create<FilterState>((set) => ({
  ...initialState,

  // Switching filters resets adjustments to defaults while preserving independent tint
  setActiveFilterId: (activeFilterId) =>
    set({
      activeFilterId,
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    }),

  setActiveTintId: (activeTintId) =>
    set({
      activeTintId,
    }),

  setTintIntensity: (tintIntensity) =>
    set({
      tintIntensity: Math.min(Math.max(tintIntensity, 0.0), 1.0),
    }),

  setCustomTint: (custom) =>
    set((state) => ({
      customTint: {
        ...state.customTint,
        ...custom,
      },
    })),

  setCustomHue: (hue) =>
    set((state) => ({
      customTint: {
        ...state.customTint,
        hue: ((hue % 360) + 360) % 360,
      },
    })),

  setCustomDepth: (depth) =>
    set((state) => ({
      customTint: {
        ...state.customTint,
        depth: Math.min(100, Math.max(0, depth)),
      },
    })),

  setCustomWarmth: (warmth) =>
    set((state) => ({
      customTint: {
        ...state.customTint,
        warmth: Math.min(100, Math.max(0, warmth)),
      },
    })),

  setAdjustmentOverride: (key, value) =>
    set((state) => ({
      adjustmentOverrides: {
        ...state.adjustmentOverrides,
        [key]: value,
      },
    })),

  setAdjustmentOverrides: (overrides) =>
    set((state) => ({
      adjustmentOverrides: {
        ...state.adjustmentOverrides,
        ...overrides,
      },
    })),

  // Reset adjustments to current filter defaults (resets both tiers together)
  resetAdjustments: () =>
    set({
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
      tintIntensity: 1.0,
      customTint: { ...DEFAULT_CUSTOM_TINT },
    }),

  resetTint: () =>
    set({
      activeTintId: DEFAULT_TINT_ID,
      tintIntensity: 1.0,
    }),

  resetFilter: () => set(initialState),
}));

/**
 * Dedicated tintStore accessor hook for components focusing exclusively on darkroom toning.
 */
export const useTintStore = useFilterStore;
