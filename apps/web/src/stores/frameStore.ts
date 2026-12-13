import { create } from 'zustand';
import { FrameId, GuideId, FrameSettings } from '../types/frame';
import { DEFAULT_FRAME_SETTINGS, getFrameDefinition } from '../frames/frameRegistry';

export interface FrameState {
  settings: FrameSettings;
  exportWithFrame: boolean;

  // Actions
  setFrameId: (id: FrameId) => void;
  updateSettings: (updates: Partial<FrameSettings>) => void;
  setActiveGuideId: (guideId: GuideId) => void;
  setBakeGuideIntoExport: (bake: boolean) => void;
  setExportWithFrame: (exportWithFrame: boolean) => void;
  resetSettings: () => void;
}

export const useFrameStore = create<FrameState>((set, get) => ({
  settings: { ...DEFAULT_FRAME_SETTINGS },
  exportWithFrame: true,

  setFrameId: (frameId: FrameId) => {
    const def = getFrameDefinition(frameId);
    set((state) => ({
      settings: {
        ...state.settings,
        frameId,
        ...def.defaultSettings,
      },
    }));
  },

  updateSettings: (updates: Partial<FrameSettings>) => {
    set((state) => ({
      settings: {
        ...state.settings,
        ...updates,
      },
    }));
  },

  setActiveGuideId: (activeGuideId: GuideId) => {
    set((state) => ({
      settings: {
        ...state.settings,
        activeGuideId,
      },
    }));
  },

  setBakeGuideIntoExport: (bakeGuideIntoExport: boolean) => {
    set((state) => ({
      settings: {
        ...state.settings,
        bakeGuideIntoExport,
      },
    }));
  },

  setExportWithFrame: (exportWithFrame: boolean) => {
    set({ exportWithFrame });
  },

  resetSettings: () => {
    const currentFrameId = get().settings.frameId;
    const def = getFrameDefinition(currentFrameId);
    set({
      settings: {
        ...DEFAULT_FRAME_SETTINGS,
        frameId: currentFrameId,
        ...def.defaultSettings,
      },
    });
  },
}));
