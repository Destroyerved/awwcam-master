import { create } from 'zustand';
import { DigicamProfile } from '../digicams/types';
import { getDigicamById, CCD_03_POCKET } from '../digicams/registry';
import { useCaptureStore } from './captureStore';

export interface DigicamSettings {
  color: number;            // 0.0 to 2.0 (color saturation/balance multiplier, baseline 1.0)
  sharpness: number;        // 0.0 to 1.0 (unsharp mask edge enhancement)
  noise: number;            // 0.0 to 0.5 (sensor noise / chromatic grain)
  exposureResponse: number; // 0.5 to 1.5 (dynamic range response curve)
  flashSimulation: number;  // 0.0 to 1.0 (direct flash look strength)
  dateStamp: boolean;       // boolean toggle for authentic amber LCD date stamp
  // Advanced parameters
  lensDistortion: number;   // 0.0 to 0.1 (barrel distortion)
  chromaticAberration: number; // 0.0 to 0.01
  jpegStrength: number;     // 0.0 to 1.0 (compression artifacting)
}

export function getInitialSettingsForProfile(profile: DigicamProfile): DigicamSettings {
  return {
    color: 1.0,
    sharpness: profile.sharpening,
    noise: profile.noise,
    exposureResponse: 1.0,
    flashSimulation: profile.flashProfile,
    dateStamp: profile.dateStampSupport ?? true,
    lensDistortion: profile.lensDistortion,
    chromaticAberration: profile.chromaticAberration,
    jpegStrength: profile.jpegStrength,
  };
}

export interface DigicamState {
  activeDigicamId: string;
  activeDigicam: DigicamProfile;
  digicamSettings: DigicamSettings;
  isDigicamSidebarOpen: boolean;

  setActiveDigicamId: (id: string) => void;
  setActiveDigicam: (profile: DigicamProfile) => void;
  setDigicamSidebarOpen: (isOpen: boolean) => void;
  toggleDigicamSidebar: () => void;
  setDigicamSetting: <K extends keyof DigicamSettings>(key: K, value: DigicamSettings[K]) => void;
  resetDigicamSettings: () => void;
}

export const useDigicamStore = create<DigicamState>((set, get) => {
  const defaultProfile = CCD_03_POCKET;
  return {
    activeDigicamId: defaultProfile.id,
    activeDigicam: defaultProfile,
    digicamSettings: getInitialSettingsForProfile(defaultProfile),
    isDigicamSidebarOpen: false,

    setActiveDigicamId: (id: string) => {
      const profile = getDigicamById(id);
      set({
        activeDigicamId: profile.id,
        activeDigicam: profile,
        digicamSettings: getInitialSettingsForProfile(profile),
      });

      // Digicam compatibility: 4:3 is the default for Digicam profiles,
      // but never silently override a manually locked aspect ratio.
      try {
        const captureStore = useCaptureStore.getState();
        if (!captureStore.isFormatLocked) {
          captureStore.setAspectRatio('4:3', false);
        }
      } catch {
        // Safe fallback in isolated store contexts
      }
    },

    setActiveDigicam: (profile: DigicamProfile) => {
      set({
        activeDigicamId: profile.id,
        activeDigicam: profile,
        digicamSettings: getInitialSettingsForProfile(profile),
      });

      try {
        const captureStore = useCaptureStore.getState();
        if (!captureStore.isFormatLocked) {
          captureStore.setAspectRatio('4:3', false);
        }
      } catch {
        // Safe fallback
      }
    },

    setDigicamSidebarOpen: (isOpen: boolean) => set({ isDigicamSidebarOpen: isOpen }),
    toggleDigicamSidebar: () => set((state) => ({ isDigicamSidebarOpen: !state.isDigicamSidebarOpen })),

    setDigicamSetting: (key, value) => {
      set((state) => ({
        digicamSettings: {
          ...state.digicamSettings,
          [key]: value,
        },
      }));
    },

    resetDigicamSettings: () => {
      const active = get().activeDigicam;
      set({
        digicamSettings: getInitialSettingsForProfile(active),
      });
    },
  };
});
