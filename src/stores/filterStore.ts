import { create } from 'zustand';
import { AdjustmentValues } from '../types/filter';

export interface FilterState {
  activeFilterId: string;
  adjustmentOverrides: Partial<AdjustmentValues>;

  // Actions
  setActiveFilterId: (id: string) => void;
  setAdjustmentOverride: <K extends keyof AdjustmentValues>(
    key: K,
    value: AdjustmentValues[K]
  ) => void;
  setAdjustmentOverrides: (overrides: Partial<AdjustmentValues>) => void;
  resetAdjustmentOverrides: () => void;
  resetFilter: () => void;
}

const initialState = {
  activeFilterId: 'standard',
  adjustmentOverrides: {},
};

export const useFilterStore = create<FilterState>((set) => ({
  ...initialState,

  setActiveFilterId: (activeFilterId) => set({ activeFilterId }),
  setAdjustmentOverride: (key, value) =>
    set((state) => ({
      adjustmentOverrides: {
        ...state.adjustmentOverrides,
        [key]: value,
      },
    })),
  setAdjustmentOverrides: (adjustmentOverrides) =>
    set({ adjustmentOverrides }),
  resetAdjustmentOverrides: () => set({ adjustmentOverrides: {} }),
  resetFilter: () => set(initialState),
}));
