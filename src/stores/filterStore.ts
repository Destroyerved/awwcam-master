import { create } from 'zustand';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { DEFAULT_FILTER_ID } from '../filters/registry';

export interface FilterState {
  activeFilterId: string;
  adjustmentOverrides: AdjustmentValues;

  // Actions
  setActiveFilterId: (id: string) => void;
  setAdjustmentOverride: <K extends keyof AdjustmentValues>(
    key: K,
    value: AdjustmentValues[K]
  ) => void;
  setAdjustmentOverrides: (overrides: Partial<AdjustmentValues>) => void;
  resetAdjustments: () => void;
  resetFilter: () => void;
}

const initialState = {
  activeFilterId: DEFAULT_FILTER_ID,
  adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
};

export const useFilterStore = create<FilterState>((set) => ({
  ...initialState,

  // Switching filters also resets adjustments to defaults
  setActiveFilterId: (activeFilterId) =>
    set({
      activeFilterId,
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    }),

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

  // Reset to current filter defaults
  resetAdjustments: () =>
    set({
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    }),

  resetFilter: () => set(initialState),
}));
