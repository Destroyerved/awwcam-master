import { create } from 'zustand';
import { DigicamProfile } from '../digicams/types';
import {
  getDigicamById,
  CCD_03_POCKET,
  registerCustomProfilesLookup,
  type FilmProfileFilter,
} from '../digicams/registry';
import { useCaptureStore } from './captureStore';
import { useFilterStore } from './filterStore';
import { formatForScreen } from '../capture/formatPresets';
import { DEFAULT_FILTER_ID, getFilterById } from '../filters/registry';

/**
 * Side effects of picking a camera: switch to its native format, turned the way the screen is held
 * (never overriding a locked one)
 * and, for color film stocks, leave any monochrome filter so the film color actually shows.
 */
function applyProfileDefaults(profile: DigicamProfile): void {
  try {
    const captureStore = useCaptureStore.getState();
    if (!captureStore.isFormatLocked) {
      const screen = { width: window.innerWidth, height: window.innerHeight };
      captureStore.setAspectRatio(formatForScreen(profile.format ?? '4:3', screen), false);
    }
  } catch {
    // Safe fallback in isolated store contexts
  }

  if (profile.category === 'film') {
    try {
      const filterStore = useFilterStore.getState();
      if (getFilterById(filterStore.activeFilterId).monochrome) {
        filterStore.setActiveFilterId(DEFAULT_FILTER_ID, true);
      }
    } catch {
      // Safe fallback in isolated store contexts
    }
  }
}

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
  // Film engine extensions
  filmStrength?: number;    // 0.0 to 1.0 (intensity mix for film/CCD profile)
  bloomStrength?: number;   // 0.0 to 1.0 (override bloom intensity)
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
    filmStrength: profile.defaultStrength ?? 1.0,
    bloomStrength: profile.film?.bloom ?? profile.bloom?.strength ?? 0.0,
  };
}

export interface DigicamState {
  activeDigicamId: string;
  activeDigicam: DigicamProfile;
  digicamSettings: DigicamSettings;
  /** The look in use before a camera was picked up, for putting the camera away again */
  lastLookId: string;
  /** Your choice for the date on photos and videos; null leaves it to the camera */
  dateStampChoice: boolean | null;
  /** Whether cameras that print on paper do so */
  cameraPaper: boolean;
  isDigicamSidebarOpen: boolean;
  favoriteProfileIds: string[];
  customProfiles: DigicamProfile[];
  activeCategoryFilter: FilmProfileFilter;

  setActiveDigicamId: (id: string) => void;
  setActiveDigicam: (profile: DigicamProfile) => void;
  /** Restores a saved camera without the format/filter side effects of picking one by hand. */
  hydrateDigicamId: (id: string) => void;
  /** Goes back from a camera to the look from before. */
  putCameraAway: () => void;
  setDateStampChoice: (choice: boolean | null) => void;
  setCameraPaper: (on: boolean) => void;
  setDigicamSidebarOpen: (isOpen: boolean) => void;
  toggleDigicamSidebar: () => void;
  setDigicamSetting: <K extends keyof DigicamSettings>(key: K, value: DigicamSettings[K]) => void;
  resetDigicamSettings: () => void;
  setFavoriteProfileIds: (ids: string[]) => void;
  toggleFavoriteProfile: (id: string) => void;
  setCustomProfiles: (profiles: DigicamProfile[]) => void;
  addCustomProfile: (profile: DigicamProfile) => void;
  removeCustomProfile: (id: string) => void;
  setActiveCategoryFilter: (filter: FilmProfileFilter) => void;
}

export const useDigicamStore = create<DigicamState>((set, get) => {
  const defaultProfile = CCD_03_POCKET;
  /** Everything that changes with another look or camera. The date stays the way you chose it. */
  const use = (profile: DigicamProfile) => {
    const { activeDigicam, lastLookId, dateStampChoice } = get();
    const settings = getInitialSettingsForProfile(profile);
    return {
      activeDigicamId: profile.id,
      activeDigicam: profile,
      digicamSettings: { ...settings, dateStamp: dateStampChoice ?? settings.dateStamp },
      lastLookId: profile.camera && !activeDigicam.camera ? activeDigicam.id : lastLookId,
    };
  };
  return {
    activeDigicamId: defaultProfile.id,
    activeDigicam: defaultProfile,
    digicamSettings: getInitialSettingsForProfile(defaultProfile),
    lastLookId: defaultProfile.id,
    dateStampChoice: null,
    cameraPaper: true,
    isDigicamSidebarOpen: false,
    favoriteProfileIds: [],
    customProfiles: [],
    activeCategoryFilter: 'all',

    setActiveDigicamId: (id: string) => {
      const profile = getDigicamById(id, get().customProfiles);
      set(use(profile));
      applyProfileDefaults(profile);
    },

    hydrateDigicamId: (id: string) => set(use(getDigicamById(id, get().customProfiles))),

    setActiveDigicam: (profile: DigicamProfile) => {
      set(use(profile));
      applyProfileDefaults(profile);
    },

    putCameraAway: () => {
      if (get().activeDigicam.camera) get().setActiveDigicamId(get().lastLookId);
    },

    setDateStampChoice: (dateStampChoice) => {
      const { activeDigicam, digicamSettings } = get();
      const dateStamp = dateStampChoice ?? getInitialSettingsForProfile(activeDigicam).dateStamp;
      set({ dateStampChoice, digicamSettings: { ...digicamSettings, dateStamp } });
    },

    setCameraPaper: (cameraPaper) => set({ cameraPaper }),

    setDigicamSidebarOpen: (isOpen: boolean) => set({ isDigicamSidebarOpen: isOpen }),
    toggleDigicamSidebar: () => set((state) => ({ isDigicamSidebarOpen: !state.isDigicamSidebarOpen })),

    setDigicamSetting: (key, value) => {
      set((state) => ({
        digicamSettings: {
          ...state.digicamSettings,
          [key]: value,
        },
        // The next look or camera keeps the date on or off as well
        ...(key === 'dateStamp' ? { dateStampChoice: value as boolean } : {}),
      }));
    },

    resetDigicamSettings: () => {
      set(use(get().activeDigicam));
    },

    setFavoriteProfileIds: (favoriteProfileIds) => set({ favoriteProfileIds }),

    toggleFavoriteProfile: (id: string) => {
      set((state) => {
        const exists = state.favoriteProfileIds.includes(id);
        return {
          favoriteProfileIds: exists
            ? state.favoriteProfileIds.filter((f) => f !== id)
            : [...state.favoriteProfileIds, id],
        };
      });
    },

    setCustomProfiles: (customProfiles) => set({ customProfiles }),

    addCustomProfile: (profile: DigicamProfile) => {
      set((state) => ({
        customProfiles: [
          profile,
          ...state.customProfiles.filter((p) => p.id !== profile.id),
        ],
      }));
    },

    removeCustomProfile: (id: string) => {
      set((state) => ({
        customProfiles: state.customProfiles.filter((p) => p.id !== id),
        ...(state.activeDigicamId === id
          ? use(CCD_03_POCKET)
          : {}),
      }));
    },

    setActiveCategoryFilter: (activeCategoryFilter) => set({ activeCategoryFilter }),
  };
});

registerCustomProfilesLookup(() => useDigicamStore.getState().customProfiles);
