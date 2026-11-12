import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
  ColorTreatmentType,
  MonochromeSettings,
  DuotoneSettings,
  ColorSwatch,
  CustomDuotonePair,
  DEFAULT_MONOCHROME_SETTINGS,
  DEFAULT_DUOTONE_SETTINGS,
  DEFAULT_FAVORITE_COLORS,
  CURATED_SWATCHES,
} from '../types/colorTreatment';

export interface ColorTreatmentStoreState {
  activeColorTreatment: ColorTreatmentType;
  monochromeSettings: MonochromeSettings;
  duotoneSettings: DuotoneSettings;
  savedSwatches: ColorSwatch[];
  savedDuotonePairs: CustomDuotonePair[];
  recentColors: string[];
  favoriteColors: string[];

  // Actions
  setActiveColorTreatment: (type: ColorTreatmentType) => void;
  setMonochromeSettings: (settings: Partial<MonochromeSettings>) => void;
  setMonochromeColor: (color: string) => void;
  setMonochromeStrength: (strength: number) => void;
  setDuotoneSettings: (settings: Partial<DuotoneSettings>) => void;
  setDuotoneShadowColor: (shadowColor: string) => void;
  setDuotoneHighlightColor: (highlightColor: string) => void;
  setDuotoneMidpoint: (midpoint: number) => void;
  setDuotoneStrength: (strength: number) => void;
  swapDuotoneColors: () => void;

  // Swatches, Recents & Favorites
  saveSwatch: (hex: string, label?: string) => void;
  removeSwatch: (id: string) => void;
  saveDuotonePair: (shadowColor: string, highlightColor: string, label?: string) => void;
  removeDuotonePair: (id: string) => void;
  addRecentColor: (hex: string) => void;
  removeRecentColor: (hex: string) => void;
  clearRecentColors: () => void;
  addFavoriteColor: (hex: string) => void;
  removeFavoriteColor: (hex: string) => void;
  toggleFavoriteColor: (hex: string) => void;

  // Granular Resets
  resetMonochromeSettings: () => void;
  resetDuotoneSettings: () => void;
  resetColorTreatment: () => void;
}

const initialState = {
  activeColorTreatment: 'none' as ColorTreatmentType,
  monochromeSettings: { ...DEFAULT_MONOCHROME_SETTINGS },
  duotoneSettings: { ...DEFAULT_DUOTONE_SETTINGS },
  savedSwatches: [...CURATED_SWATCHES],
  savedDuotonePairs: [] as CustomDuotonePair[],
  recentColors: [] as string[],
  favoriteColors: [...DEFAULT_FAVORITE_COLORS] as string[],
};

// Safe fallback storage for environments lacking full window.localStorage (e.g. Node, SSR, basic test setups)
const memoryStorage: Record<string, string> = {};
const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.getItem === 'function') {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Ignore security errors in restricted iframes
    }
    return memoryStorage[key] ?? null;
  },
  setItem: (key: string, value: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(key, value);
        return;
      }
    } catch {
      // Ignore quota/security errors
    }
    memoryStorage[key] = value;
  },
  removeItem: (key: string): void => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.removeItem === 'function') {
        window.localStorage.removeItem(key);
        return;
      }
    } catch {
      // Ignore
    }
    delete memoryStorage[key];
  },
};

export const useColorTreatmentStore = create<ColorTreatmentStoreState>()(
  persist(
    (set) => ({
      ...initialState,

      setActiveColorTreatment: (type) => set({ activeColorTreatment: type }),

      setMonochromeSettings: (settings) =>
        set((state) => ({
          monochromeSettings: {
            ...state.monochromeSettings,
            ...settings,
            strength:
              settings.strength !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.strength))
                : state.monochromeSettings.strength,
            contrast:
              settings.contrast !== undefined
                ? Math.min(2.0, Math.max(0.5, settings.contrast))
                : state.monochromeSettings.contrast,
            blackPoint:
              settings.blackPoint !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.blackPoint))
                : state.monochromeSettings.blackPoint,
            whitePoint:
              settings.whitePoint !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.whitePoint))
                : state.monochromeSettings.whitePoint,
          },
        })),

      setMonochromeColor: (color) =>
        set((state) => ({
          monochromeSettings: {
            ...state.monochromeSettings,
            color: color.trim(),
          },
        })),

      setMonochromeStrength: (strength) =>
        set((state) => ({
          monochromeSettings: {
            ...state.monochromeSettings,
            strength: Math.min(1.0, Math.max(0.0, strength)),
          },
        })),

      setDuotoneSettings: (settings) =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            ...settings,
            strength:
              settings.strength !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.strength))
                : state.duotoneSettings.strength,
            midpoint:
              settings.midpoint !== undefined
                ? Math.min(0.99, Math.max(0.01, settings.midpoint))
                : state.duotoneSettings.midpoint,
            contrast:
              settings.contrast !== undefined
                ? Math.min(2.0, Math.max(0.0, settings.contrast))
                : state.duotoneSettings.contrast,
            blackPoint:
              settings.blackPoint !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.blackPoint))
                : state.duotoneSettings.blackPoint,
            whitePoint:
              settings.whitePoint !== undefined
                ? Math.min(1.0, Math.max(0.0, settings.whitePoint))
                : state.duotoneSettings.whitePoint,
          },
        })),

      setDuotoneShadowColor: (shadowColor) =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            shadowColor: shadowColor.trim(),
          },
        })),

      setDuotoneHighlightColor: (highlightColor) =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            highlightColor: highlightColor.trim(),
          },
        })),

      setDuotoneMidpoint: (midpoint) =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            midpoint: Math.min(0.99, Math.max(0.01, midpoint)),
          },
        })),

      setDuotoneStrength: (strength) =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            strength: Math.min(1.0, Math.max(0.0, strength)),
          },
        })),

      swapDuotoneColors: () =>
        set((state) => ({
          duotoneSettings: {
            ...state.duotoneSettings,
            shadowColor: state.duotoneSettings.highlightColor,
            highlightColor: state.duotoneSettings.shadowColor,
          },
        })),

      saveSwatch: (hex, label) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;

        set((state) => {
          // Prevent exact duplicates
          if (state.savedSwatches.some((s) => s.hex.toUpperCase() === cleanHex)) {
            return state;
          }
          const newSwatch: ColorSwatch = {
            id: `swatch-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            hex: cleanHex,
            label: label?.trim() || cleanHex,
            createdAt: Date.now(),
          };
          return {
            savedSwatches: [newSwatch, ...state.savedSwatches],
          };
        });
      },

      removeSwatch: (id) =>
        set((state) => ({
          savedSwatches: state.savedSwatches.filter((s) => s.id !== id),
        })),

      saveDuotonePair: (shadowColor, highlightColor, label) => {
        const cleanShadow = shadowColor.trim().toUpperCase();
        const cleanHighlight = highlightColor.trim().toUpperCase();
        if (!cleanShadow || !cleanHighlight) return;

        set((state) => {
          // Prevent exact duplicate pairs
          if (
            state.savedDuotonePairs.some(
              (p) =>
                p.shadowColor.toUpperCase() === cleanShadow &&
                p.highlightColor.toUpperCase() === cleanHighlight
            )
          ) {
            return state;
          }
          const newPair: CustomDuotonePair = {
            id: `duo-pair-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            shadowColor: cleanShadow,
            highlightColor: cleanHighlight,
            label: label?.trim() || `${cleanShadow} / ${cleanHighlight}`,
            createdAt: Date.now(),
          };
          return {
            savedDuotonePairs: [newPair, ...state.savedDuotonePairs],
          };
        });
      },

      removeDuotonePair: (id) =>
        set((state) => ({
          savedDuotonePairs: state.savedDuotonePairs.filter((p) => p.id !== id),
        })),

      addRecentColor: (hex) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;

        set((state) => {
          const filtered = state.recentColors.filter((c) => c !== cleanHex);
          // Keep up to 12 recent colors
          return {
            recentColors: [cleanHex, ...filtered].slice(0, 12),
          };
        });
      },

      removeRecentColor: (hex) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;
        set((state) => ({
          recentColors: state.recentColors.filter((c) => c !== cleanHex),
        }));
      },

      clearRecentColors: () =>
        set({
          recentColors: [],
        }),

      addFavoriteColor: (hex) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;
        set((state) => {
          if (state.favoriteColors.includes(cleanHex)) return state;
          return {
            favoriteColors: [cleanHex, ...state.favoriteColors],
          };
        });
      },

      removeFavoriteColor: (hex) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;
        set((state) => ({
          favoriteColors: state.favoriteColors.filter((c) => c !== cleanHex),
        }));
      },

      toggleFavoriteColor: (hex) => {
        const cleanHex = hex.trim().toUpperCase();
        if (!cleanHex) return;
        set((state) => {
          const isFav = state.favoriteColors.includes(cleanHex);
          return {
            favoriteColors: isFav
              ? state.favoriteColors.filter((c) => c !== cleanHex)
              : [cleanHex, ...state.favoriteColors],
          };
        });
      },

      resetMonochromeSettings: () =>
        set({
          monochromeSettings: { ...DEFAULT_MONOCHROME_SETTINGS },
        }),

      resetDuotoneSettings: () =>
        set({
          duotoneSettings: { ...DEFAULT_DUOTONE_SETTINGS },
        }),

      resetColorTreatment: () =>
        set({
          activeColorTreatment: 'none',
          monochromeSettings: { ...DEFAULT_MONOCHROME_SETTINGS },
          duotoneSettings: { ...DEFAULT_DUOTONE_SETTINGS },
        }),
    }),
    {
      name: 'awwcam_color_treatment',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        activeColorTreatment: state.activeColorTreatment,
        monochromeSettings: state.monochromeSettings,
        duotoneSettings: state.duotoneSettings,
        savedSwatches: state.savedSwatches,
        savedDuotonePairs: state.savedDuotonePairs,
        recentColors: state.recentColors,
        favoriteColors: state.favoriteColors,
      }),
    }
  )
);
