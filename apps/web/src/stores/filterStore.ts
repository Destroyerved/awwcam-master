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
import { CrtPhosphorType, CRT_DEFAULTS } from '../photoModes/crt';
import {
  OneBitMatrixType,
  OneBitPaletteType,
  ONE_BIT_DEFAULTS,
} from '../photoModes/oneBit';
import { DepthRampType } from '../photoModes/depthMap';
import {
  NightVisionPhosphorType,
  NightVisionMaskType,
  DEFAULT_NIGHT_VISION_PHOSPHOR,
  DEFAULT_NIGHT_VISION_MASK,
} from '../photoModes/nightVision';
import { ReceiptPaperTone } from '../photoModes/receiptPaper';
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
  blobShowReticle: boolean; // default true
  blobShowTrails: boolean; // default true
  datamoshIntensity: number; // 0.0 to 1.0, default 0.50
  datamoshMotion: number; // 0.0 to 1.0, default 0.60
  datamoshBands: number; // 0.0 to 1.0, default 0.40
  datamoshChannels: boolean; // default true
  datamoshPersistence: number; // 0.0 to 1.0, default 0.70

  // Receipt Paper fine options
  receiptContrast: number; // 0.5 to 2.0, default 1.20
  receiptPaperTone: ReceiptPaperTone; // 'cream' | 'white' | 'aged', default 'cream'
  receiptTearAmount: number; // 0.0 to 1.0, default 0.30
  receiptDither: number; // 1 to 4, default 1
  receiptStamp: boolean; // default true

  // Depth Map fine options
  depthStrength: number; // 0.0 to 1.0, default 1.0
  depthEdge: number; // 0.0 to 1.0, default 0.40
  depthInvert: boolean; // default false

  // CRT fine options
  crtIntensity: number; // 0.0 to 1.0, default 1.0
  crtBarrelDistortion: number; // 0.0 to 0.20, default 0.08
  crtScanlineStrength: number; // 0.0 to 1.0, default 0.40
  crtScanlineDensity: number; // 0.2 to 2.0, default 1.0
  crtAberration: number; // 0.0 to 0.02, default 0.005
  crtBloom: number; // 0.0 to 1.0, default 0.30
  crtJitter: number; // 0.0 to 0.05, default 0.01
  crtEnableBloom: boolean; // legacy alias
  crtEnableAberration: boolean; // legacy alias

  // 1-BIT fine options
  oneBitThreshold: number; // 0.0 to 1.0, default 0.50
  oneBitContrast: number; // 0.5 to 2.0, default 1.20
  oneBitDitherSize: number; // 1 to 8, default 2
  oneBitMatrix: OneBitMatrixType; // '4x4' | '8x8', default '8x8'
  oneBitPalette: OneBitPaletteType; // 'mono' | 'newspaper' | 'gameboy' | 'amber' | 'cyan', default 'mono'
  oneBitIntensity: number; // 0.0 to 1.0, default 1.0

  // Night Vision fine options
  nightVisionGain: number; // 0.0 to 1.0, default 0.75
  nightVisionNoise: number; // 0.0 to 1.0, default 0.18
  nightVisionBloom: boolean; // default true
  nightVisionHexGrid: boolean; // default true

  // Actions
  setActiveFilterId: (id: string, preserveTone?: boolean) => void;
  resetLookPreset: () => void;
  setActivePhotoMode: (id: string) => void;
  setActivePhotoModeId: (id: string) => void;
  setCrtIntensity: (intensity: number) => void;
  setCrtBarrelDistortion: (distortion: number) => void;
  setCrtScanlineStrength: (strength: number) => void;
  setCrtScanlineDensity: (density: number) => void;
  setCrtAberration: (aberration: number) => void;
  setCrtBloom: (bloom: number) => void;
  setCrtJitter: (jitter: number) => void;
  setCrtPhosphor: (phosphor: CrtPhosphorType) => void;
  setCrtEnableBloom: (enable: boolean) => void;
  setCrtEnableAberration: (enable: boolean) => void;
  setOneBitThreshold: (threshold: number) => void;
  setOneBitContrast: (contrast: number) => void;
  setOneBitDitherSize: (size: number) => void;
  setOneBitMatrix: (matrix: OneBitMatrixType) => void;
  setOneBitPalette: (palette: OneBitPaletteType) => void;
  setOneBitIntensity: (intensity: number) => void;

  // Receipt actions
  setReceiptContrast: (contrast: number) => void;
  setReceiptPaperTone: (tone: ReceiptPaperTone) => void;
  setReceiptTearAmount: (amount: number) => void;
  setReceiptDither: (dither: number) => void;
  setReceiptStamp: (stamp: boolean) => void;

  // Depth actions
  setDepthRamp: (ramp: DepthRampType) => void;
  setDepthStrength: (strength: number) => void;
  setDepthEdge: (edge: number) => void;
  setDepthInvert: (invert: boolean) => void;

  // Night Vision actions
  setNightVisionPhosphor: (phosphor: NightVisionPhosphorType) => void;
  setNightVisionMask: (mask: NightVisionMaskType) => void;
  setNightVisionGain: (gain: number) => void;
  setNightVisionNoise: (noise: number) => void;
  setNightVisionBloom: (bloom: boolean) => void;
  setNightVisionHexGrid: (hexGrid: boolean) => void;

  // Blob Tracker actions
  setBlobSensitivity: (sensitivity: number) => void;
  setBlobMaxTargets: (maxTargets: number) => void;
  setBlobShowReticle: (show: boolean) => void;
  setBlobShowTrails: (show: boolean) => void;

  // Datamosh actions
  setDatamoshIntensity: (intensity: number) => void;
  setDatamoshMotion: (motion: number) => void;
  setDatamoshBands: (bands: number) => void;
  setDatamoshChannels: (channels: boolean) => void;
  setDatamoshPersistence: (persistence: number) => void;

  // Per-Mode Reset Actions (does NOT reset LOOK, PALETTE, or TONE)
  resetCrtSettings: () => void;
  resetOneBitSettings: () => void;
  resetNightVisionSettings: () => void;
  resetReceiptSettings: () => void;
  resetDepthSettings: () => void;
  resetBlobSettings: () => void;
  resetDatamoshSettings: () => void;
  resetCurrentPhotoModeSettings: () => void;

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
  setAdjustment: <K extends keyof AdjustmentValues>(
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
  crtPhosphor: CRT_DEFAULTS.phosphor as CrtPhosphorType,
  crtIntensity: CRT_DEFAULTS.intensity,
  crtBarrelDistortion: CRT_DEFAULTS.barrelDistortion,
  crtScanlineStrength: CRT_DEFAULTS.scanlineStrength,
  crtScanlineDensity: CRT_DEFAULTS.scanlineDensity,
  crtAberration: CRT_DEFAULTS.chromaticAberration,
  crtBloom: CRT_DEFAULTS.bloom,
  crtJitter: CRT_DEFAULTS.jitter,
  crtEnableBloom: CRT_DEFAULTS.bloom > 0,
  crtEnableAberration: CRT_DEFAULTS.chromaticAberration > 0,
  // 1-BIT fine options
  oneBitThreshold: ONE_BIT_DEFAULTS.threshold,
  oneBitContrast: ONE_BIT_DEFAULTS.contrast,
  oneBitDitherSize: ONE_BIT_DEFAULTS.ditherSize,
  oneBitMatrix: ONE_BIT_DEFAULTS.matrix as OneBitMatrixType,
  oneBitPalette: ONE_BIT_DEFAULTS.palette as OneBitPaletteType,
  oneBitIntensity: ONE_BIT_DEFAULTS.intensity,

  // Receipt fine options
  receiptContrast: 1.20,
  receiptPaperTone: 'cream' as ReceiptPaperTone,
  receiptTearAmount: 0.30,
  receiptDither: 1,
  receiptStamp: true,

  depthRamp: 'turbo' as DepthRampType,
  depthStrength: 1.0,
  depthEdge: 0.40,
  depthInvert: false,

  nightVisionPhosphor: DEFAULT_NIGHT_VISION_PHOSPHOR,
  nightVisionMask: DEFAULT_NIGHT_VISION_MASK,
  nightVisionGain: 0.75,
  nightVisionNoise: 0.18,
  nightVisionBloom: true,
  nightVisionHexGrid: true,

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
  blobShowReticle: true,
  blobShowTrails: true,

  datamoshIntensity: 0.50,
  datamoshMotion: 0.60,
  datamoshBands: 0.40,
  datamoshChannels: true,
  datamoshPersistence: 0.70,
};

export const useFilterStore = create<FilterState>((set, get) => ({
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

  setCrtIntensity: (crtIntensity) =>
    set({
      crtIntensity: Math.min(1.0, Math.max(0.0, crtIntensity)),
    }),

  setCrtBarrelDistortion: (crtBarrelDistortion) =>
    set({
      crtBarrelDistortion: Math.min(0.20, Math.max(0.0, crtBarrelDistortion)),
    }),

  setCrtScanlineStrength: (crtScanlineStrength) =>
    set({
      crtScanlineStrength: Math.min(1.0, Math.max(0.0, crtScanlineStrength)),
    }),

  setCrtScanlineDensity: (crtScanlineDensity) =>
    set({
      crtScanlineDensity: Math.min(2.0, Math.max(0.2, crtScanlineDensity)),
    }),

  setCrtAberration: (crtAberration) =>
    set({
      crtAberration: Math.min(0.02, Math.max(0.0, crtAberration)),
      crtEnableAberration: crtAberration > 0.0001,
    }),

  setCrtBloom: (crtBloom) =>
    set({
      crtBloom: Math.min(1.0, Math.max(0.0, crtBloom)),
      crtEnableBloom: crtBloom > 0.001,
    }),

  setCrtJitter: (crtJitter) =>
    set({
      crtJitter: Math.min(0.05, Math.max(0.0, crtJitter)),
    }),

  setCrtPhosphor: (crtPhosphor) =>
    set({
      crtPhosphor,
    }),

  setCrtEnableBloom: (enable) =>
    set({
      crtEnableBloom: enable,
      crtBloom: enable ? 0.30 : 0.0,
    }),

  setCrtEnableAberration: (enable) =>
    set({
      crtEnableAberration: enable,
      crtAberration: enable ? 0.005 : 0.0,
    }),

  setOneBitThreshold: (oneBitThreshold) =>
    set({
      oneBitThreshold: Math.min(1.0, Math.max(0.0, oneBitThreshold)),
    }),

  setOneBitContrast: (oneBitContrast) =>
    set({
      oneBitContrast: Math.min(2.0, Math.max(0.5, oneBitContrast)),
    }),

  setOneBitDitherSize: (oneBitDitherSize) =>
    set({
      oneBitDitherSize: Math.min(8, Math.max(1, Math.round(oneBitDitherSize))),
    }),

  setOneBitMatrix: (oneBitMatrix) =>
    set({
      oneBitMatrix,
    }),

  setOneBitPalette: (oneBitPalette) =>
    set({
      oneBitPalette,
    }),

  setOneBitIntensity: (oneBitIntensity) =>
    set({
      oneBitIntensity: Math.min(1.0, Math.max(0.0, oneBitIntensity)),
    }),

  setReceiptContrast: (receiptContrast) =>
    set({
      receiptContrast: Math.min(2.0, Math.max(0.5, receiptContrast)),
    }),

  setReceiptPaperTone: (receiptPaperTone) =>
    set({
      receiptPaperTone,
    }),

  setReceiptTearAmount: (receiptTearAmount) =>
    set({
      receiptTearAmount: Math.min(1.0, Math.max(0.0, receiptTearAmount)),
    }),

  setReceiptDither: (receiptDither) =>
    set({
      receiptDither: Math.min(4, Math.max(1, receiptDither)),
    }),

  setReceiptStamp: (receiptStamp) =>
    set({
      receiptStamp,
    }),

  setDepthRamp: (depthRamp) =>
    set({
      depthRamp,
    }),

  setDepthStrength: (depthStrength) =>
    set({
      depthStrength: Math.min(1.0, Math.max(0.0, depthStrength)),
    }),

  setDepthEdge: (depthEdge) =>
    set({
      depthEdge: Math.min(1.0, Math.max(0.0, depthEdge)),
    }),

  setDepthInvert: (depthInvert) =>
    set({
      depthInvert,
    }),

  setNightVisionPhosphor: (nightVisionPhosphor) =>
    set({
      nightVisionPhosphor,
    }),

  setNightVisionMask: (nightVisionMask) =>
    set({
      nightVisionMask,
    }),

  setNightVisionGain: (nightVisionGain) =>
    set({
      nightVisionGain: Math.min(1.0, Math.max(0.0, nightVisionGain)),
    }),

  setNightVisionNoise: (nightVisionNoise) =>
    set({
      nightVisionNoise: Math.min(1.0, Math.max(0.0, nightVisionNoise)),
    }),

  setNightVisionBloom: (nightVisionBloom) =>
    set({
      nightVisionBloom,
    }),

  setNightVisionHexGrid: (nightVisionHexGrid) =>
    set({
      nightVisionHexGrid,
    }),

  setBlobSensitivity: (blobSensitivity) =>
    set({
      blobSensitivity: Math.min(60, Math.max(10, blobSensitivity)),
    }),

  setBlobMaxTargets: (blobMaxTargets) =>
    set({
      blobMaxTargets,
    }),

  setBlobShowReticle: (blobShowReticle) =>
    set({
      blobShowReticle,
    }),

  setBlobShowTrails: (blobShowTrails) =>
    set({
      blobShowTrails,
    }),

  setDatamoshIntensity: (datamoshIntensity) =>
    set({
      datamoshIntensity: Math.min(1.0, Math.max(0.0, datamoshIntensity)),
    }),

  setDatamoshMotion: (datamoshMotion) =>
    set({
      datamoshMotion: Math.min(1.0, Math.max(0.0, datamoshMotion)),
    }),

  setDatamoshBands: (datamoshBands) =>
    set({
      datamoshBands: Math.min(1.0, Math.max(0.0, datamoshBands)),
    }),

  setDatamoshChannels: (datamoshChannels) =>
    set({
      datamoshChannels,
    }),

  setDatamoshPersistence: (datamoshPersistence) =>
    set({
      datamoshPersistence: Math.min(1.0, Math.max(0.0, datamoshPersistence)),
    }),

  // Per-Mode Resets: Reset ONLY that mode's options to defaults without resetting LOOK/PALETTE/TONE
  resetCrtSettings: () =>
    set({
      crtPhosphor: CRT_DEFAULTS.phosphor as CrtPhosphorType,
      crtIntensity: CRT_DEFAULTS.intensity,
      crtBarrelDistortion: CRT_DEFAULTS.barrelDistortion,
      crtScanlineStrength: CRT_DEFAULTS.scanlineStrength,
      crtScanlineDensity: CRT_DEFAULTS.scanlineDensity,
      crtAberration: CRT_DEFAULTS.chromaticAberration,
      crtBloom: CRT_DEFAULTS.bloom,
      crtJitter: CRT_DEFAULTS.jitter,
      crtEnableBloom: CRT_DEFAULTS.bloom > 0,
      crtEnableAberration: CRT_DEFAULTS.chromaticAberration > 0,
    }),

  resetOneBitSettings: () =>
    set({
      oneBitThreshold: ONE_BIT_DEFAULTS.threshold,
      oneBitContrast: ONE_BIT_DEFAULTS.contrast,
      oneBitDitherSize: ONE_BIT_DEFAULTS.ditherSize,
      oneBitMatrix: ONE_BIT_DEFAULTS.matrix as OneBitMatrixType,
      oneBitPalette: ONE_BIT_DEFAULTS.palette as OneBitPaletteType,
      oneBitIntensity: ONE_BIT_DEFAULTS.intensity,
    }),

  resetNightVisionSettings: () =>
    set({
      nightVisionPhosphor: DEFAULT_NIGHT_VISION_PHOSPHOR,
      nightVisionMask: DEFAULT_NIGHT_VISION_MASK,
      nightVisionGain: 0.75,
      nightVisionNoise: 0.18,
      nightVisionBloom: true,
      nightVisionHexGrid: true,
    }),

  resetReceiptSettings: () =>
    set({
      receiptContrast: 1.20,
      receiptPaperTone: 'cream' as ReceiptPaperTone,
      receiptTearAmount: 0.30,
      receiptDither: 1,
      receiptStamp: true,
    }),

  resetDepthSettings: () =>
    set({
      depthRamp: 'turbo' as DepthRampType,
      depthStrength: 1.0,
      depthEdge: 0.40,
      depthInvert: false,
    }),

  resetBlobSettings: () =>
    set({
      blobSensitivity: 25,
      blobMaxTargets: 5,
      blobShowReticle: true,
      blobShowTrails: true,
    }),

  resetDatamoshSettings: () =>
    set({
      datamoshIntensity: 0.50,
      datamoshMotion: 0.60,
      datamoshBands: 0.40,
      datamoshChannels: true,
      datamoshPersistence: 0.70,
    }),

  resetCurrentPhotoModeSettings: () => {
    const mode = get().activePhotoModeId;
    switch (mode) {
      case 'crt':
        get().resetCrtSettings();
        break;
      case '1-bit':
        get().resetOneBitSettings();
        break;
      case 'night-vision':
      case 'night_vision':
        get().resetNightVisionSettings();
        break;
      case 'receipt':
        get().resetReceiptSettings();
        break;
      case 'depth-map':
        get().resetDepthSettings();
        break;
      case 'blob-tracking':
      case 'blob_tracking':
        get().resetBlobSettings();
        break;
      case 'datamosh':
        get().resetDatamoshSettings();
        break;
      default:
        break;
    }
  },

  // Switching filters sets active filter. If preserveTone is true, existing tone adjustments are retained.
  setActiveFilterId: (activeFilterId, preserveTone = false) =>
    set(() => ({
      activeFilterId,
      ...(!preserveTone ? { adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES } } : {}),
    })),

  // Subtle reset action restoring default LOOK preset without altering other camera systems
  resetLookPreset: () =>
    set({
      activeFilterId: DEFAULT_FILTER_ID,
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

  setAdjustment: (key, value) =>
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
