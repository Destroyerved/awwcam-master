import { create } from 'zustand';
import {
  AdjustmentValues,
  DEFAULT_ADJUSTMENT_VALUES,
  CustomPaletteValues,
  HslColor,
} from '../types/filter';
import { DEFAULT_FILTER_ID } from '../filters/registry';
import {
  DEFAULT_TINT_ID,
  CustomTintValues,
  DEFAULT_CUSTOM_TINT,
  DEFAULT_PALETTE_ID,
  DEFAULT_CUSTOM_PALETTE,
  hexToHsl,
} from '../filters/tints';

import { DEFAULT_PHOTO_MODE_ID } from '../photoModes/registry';
import { CrtPhosphorType } from '../photoModes/crt';
import { DepthRampType } from '../photoModes/depthMap';
import {
  NightVisionPhosphorType,
  NightVisionMaskType,
  DEFAULT_NIGHT_VISION_PHOSPHOR,
  DEFAULT_NIGHT_VISION_MASK,
} from '../photoModes/nightVision';
import { useCaptureStore } from './captureStore';

export interface FilterState {
  activeFilterId: string;
  activePhotoModeId: string;
  crtPhosphor: CrtPhosphorType;
  depthRamp: DepthRampType;
  nightVisionPhosphor: NightVisionPhosphorType;
  nightVisionMask: NightVisionMaskType;
  adjustmentOverrides: AdjustmentValues;
  toneMode: 'tint' | 'palette';
  activeTintId: string;
  activePaletteId: string;
  tintIntensity: number; // 0.0 to 1.0
  paletteStrength: number; // 0.0 to 1.0
  customTint: CustomTintValues;
  customPalette: CustomPaletteValues;

  blobSensitivity: number; // 10 - 60, default 25
  blobMaxTargets: number; // 3, 5, 8, default 5
  datamoshIntensity: number; // 0.0 to 1.0, default 0.50

  // Actions
  setActiveFilterId: (id: string) => void;
  setActivePhotoMode: (id: string) => void;
  setActivePhotoModeId: (id: string) => void;
  setCrtPhosphor: (phosphor: CrtPhosphorType) => void;
  setDepthRamp: (ramp: DepthRampType) => void;
  setNightVisionPhosphor: (phosphor: NightVisionPhosphorType) => void;
  setNightVisionMask: (mask: NightVisionMaskType) => void;
  setBlobSensitivity: (sensitivity: number) => void;
  setBlobMaxTargets: (maxTargets: number) => void;
  setDatamoshIntensity: (intensity: number) => void;
  setToneMode: (mode: 'tint' | 'palette') => void;
  setActiveTintId: (id: string) => void;
  setActivePaletteId: (id: string) => void;
  setTintIntensity: (intensity: number) => void;
  setPaletteStrength: (strength: number) => void;
  setCustomTint: (custom: Partial<CustomTintValues>) => void;
  setCustomHue: (hue: number) => void;
  setCustomDepth: (depth: number) => void;
  setCustomWarmth: (warmth: number) => void;
  setCustomPalette: (custom: Partial<CustomPaletteValues>) => void;
  setCustomPaletteChannel: (
    channel: 'shadow' | 'midtone' | 'highlight',
    values: Partial<HslColor>
  ) => void;
  setCustomPaletteChannelHex: (
    channel: 'shadow' | 'midtone' | 'highlight',
    hex: string
  ) => void;
  setAdjustmentOverride: <K extends keyof AdjustmentValues>(
    key: K,
    value: AdjustmentValues[K]
  ) => void;
  setAdjustmentOverrides: (overrides: Partial<AdjustmentValues>) => void;
  resetAdjustments: () => void;
  resetTint: () => void;
  resetPalette: () => void;
  resetPhotoMode: () => void;
  resetFilter: () => void;
}

const initialState = {
  activeFilterId: DEFAULT_FILTER_ID,
  activePhotoModeId: DEFAULT_PHOTO_MODE_ID,
  crtPhosphor: 'white' as CrtPhosphorType,
  depthRamp: 'turbo' as DepthRampType,
  nightVisionPhosphor: DEFAULT_NIGHT_VISION_PHOSPHOR,
  nightVisionMask: DEFAULT_NIGHT_VISION_MASK,
  adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
  toneMode: 'tint' as 'tint' | 'palette',
  activeTintId: DEFAULT_TINT_ID,
  activePaletteId: DEFAULT_PALETTE_ID,
  tintIntensity: 1.0,
  paletteStrength: 1.0,
  customTint: { ...DEFAULT_CUSTOM_TINT },
  customPalette: { ...DEFAULT_CUSTOM_PALETTE },
  blobSensitivity: 25,
  blobMaxTargets: 5,
  datamoshIntensity: 0.50,
};

export const useFilterStore = create<FilterState>((set) => ({
  ...initialState,

  setActivePhotoMode: (activePhotoModeId) => {
    if (activePhotoModeId === 'receipt' || activePhotoModeId === 'receipt-paper') {
      useCaptureStore.getState().lockAspectRatio('3:7');
    } else {
      const prevMode = useFilterStore.getState().activePhotoModeId;
      if (prevMode === 'receipt' || prevMode === 'receipt-paper') {
        useCaptureStore.getState().restoreAspectRatio();
      }
    }
    set({
      activePhotoModeId,
    });
  },

  setActivePhotoModeId: (activePhotoModeId) => {
    if (activePhotoModeId === 'receipt' || activePhotoModeId === 'receipt-paper') {
      useCaptureStore.getState().lockAspectRatio('3:7');
    } else {
      const prevMode = useFilterStore.getState().activePhotoModeId;
      if (prevMode === 'receipt' || prevMode === 'receipt-paper') {
        useCaptureStore.getState().restoreAspectRatio();
      }
    }
    set({
      activePhotoModeId,
    });
  },

  setCrtPhosphor: (crtPhosphor) =>
    set({
      crtPhosphor,
    }),

  setDepthRamp: (depthRamp) =>
    set({
      depthRamp,
    }),

  setNightVisionPhosphor: (nightVisionPhosphor) =>
    set({
      nightVisionPhosphor,
    }),

  setNightVisionMask: (nightVisionMask) =>
    set({
      nightVisionMask,
    }),

  setBlobSensitivity: (blobSensitivity) =>
    set({
      blobSensitivity: Math.min(60, Math.max(10, blobSensitivity)),
    }),

  setBlobMaxTargets: (blobMaxTargets) =>
    set({
      blobMaxTargets,
    }),

  setDatamoshIntensity: (datamoshIntensity) =>
    set({
      datamoshIntensity: Math.min(1.0, Math.max(0.0, datamoshIntensity)),
    }),

  // Switching filters resets adjustments to defaults while preserving independent tint/palette
  setActiveFilterId: (activeFilterId) =>
    set({
      activeFilterId,
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    }),

  setToneMode: (toneMode) =>
    set({
      toneMode,
    }),

  setActiveTintId: (activeTintId) =>
    set({
      activeTintId,
      toneMode: 'tint',
    }),

  setActivePaletteId: (activePaletteId) =>
    set({
      activePaletteId,
      toneMode: 'palette',
    }),

  setTintIntensity: (tintIntensity) =>
    set({
      tintIntensity: Math.min(Math.max(tintIntensity, 0.0), 1.0),
    }),

  setPaletteStrength: (paletteStrength) =>
    set({
      paletteStrength: Math.min(Math.max(paletteStrength, 0.0), 1.0),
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

  setCustomPalette: (custom) =>
    set((state) => ({
      customPalette: {
        ...state.customPalette,
        ...custom,
      },
    })),

  setCustomPaletteChannel: (channel, values) =>
    set((state) => ({
      customPalette: {
        ...state.customPalette,
        [channel]: {
          ...state.customPalette[channel],
          ...values,
          hue:
            values.hue !== undefined
              ? ((values.hue % 360) + 360) % 360
              : state.customPalette[channel].hue,
          saturation:
            values.saturation !== undefined
              ? Math.min(100, Math.max(0, values.saturation))
              : state.customPalette[channel].saturation,
          lightness:
            values.lightness !== undefined
              ? Math.min(100, Math.max(0, values.lightness))
              : state.customPalette[channel].lightness,
        },
      },
    })),

  setCustomPaletteChannelHex: (channel, hex) => {
    const hsl = hexToHsl(hex);
    set((state) => ({
      customPalette: {
        ...state.customPalette,
        [channel]: hsl,
      },
    }));
  },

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

  // Reset adjustments to current filter defaults (resets all tiers together)
  resetAdjustments: () =>
    set({
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
      tintIntensity: 1.0,
      paletteStrength: 1.0,
      customTint: { ...DEFAULT_CUSTOM_TINT },
      customPalette: { ...DEFAULT_CUSTOM_PALETTE },
    }),

  resetTint: () =>
    set({
      activeTintId: DEFAULT_TINT_ID,
      tintIntensity: 1.0,
      customTint: { ...DEFAULT_CUSTOM_TINT },
    }),

  resetPalette: () =>
    set({
      activePaletteId: DEFAULT_PALETTE_ID,
      paletteStrength: 1.0,
      customPalette: { ...DEFAULT_CUSTOM_PALETTE },
    }),

  resetPhotoMode: () => {
    const prevMode = useFilterStore.getState().activePhotoModeId;
    if (prevMode === 'receipt' || prevMode === 'receipt-paper') {
      useCaptureStore.getState().restoreAspectRatio();
    }
    set({
      activePhotoModeId: DEFAULT_PHOTO_MODE_ID,
    });
  },

  resetFilter: () => {
    const prevMode = useFilterStore.getState().activePhotoModeId;
    if (prevMode === 'receipt' || prevMode === 'receipt-paper') {
      useCaptureStore.getState().restoreAspectRatio();
    }
    set(initialState);
  },
}));

/**
 * Dedicated tintStore accessor hook for components focusing exclusively on darkroom toning.
 */
export const useTintStore = useFilterStore;
