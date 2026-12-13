import { create } from 'zustand';
import { GrainPresetId, GrainSettings } from '../types/texture';
import { DEFAULT_GRAIN_SETTINGS, getGrainPreset } from '../textures/grainPresets';

export interface TextureState {
  grainSettings: GrainSettings;
  isTextureSectionOpen: boolean;

  // Actions
  setPreset: (presetId: GrainPresetId) => void;
  updateGrainSettings: (updates: Partial<GrainSettings>) => void;
  setTextureSectionOpen: (open: boolean) => void;
  toggleTextureSection: () => void;
  resetTexture: () => void;
}

export const useTextureStore = create<TextureState>((set) => ({
  grainSettings: { ...DEFAULT_GRAIN_SETTINGS },
  isTextureSectionOpen: false,

  setPreset: (presetId: GrainPresetId) => {
    const preset = getGrainPreset(presetId);
    set((state) => ({
      grainSettings: {
        ...state.grainSettings,
        presetId,
        ...preset.settings,
      },
    }));
  },

  updateGrainSettings: (updates: Partial<GrainSettings>) => {
    set((state) => ({
      grainSettings: {
        ...state.grainSettings,
        ...updates,
      },
    }));
  },

  setTextureSectionOpen: (isTextureSectionOpen: boolean) => {
    set({ isTextureSectionOpen });
  },

  toggleTextureSection: () => {
    set((state) => ({ isTextureSectionOpen: !state.isTextureSectionOpen }));
  },

  resetTexture: () => {
    set({
      grainSettings: { ...DEFAULT_GRAIN_SETTINGS },
    });
  },
}));
