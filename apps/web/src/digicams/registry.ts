import { FILM_CATEGORIES, FILM_PROFILES, type FilmCategory } from '@awwcam/film-profiles';
import {
  ADDITIONAL_FILM_STOCKS,
  FILM_STOCKS,
} from './filmStocks';
import {
  FILM_CATEGORY_LABELS,
  mapFilmProfileToDigicam,
  mustMapFilmProfile,
} from './filmProfileAdapter';
import type { DigicamProfile } from './types';

export const CCD_01_COOL: DigicamProfile = mustMapFilmProfile('ccd-01');
export const CCD_02_FLASH: DigicamProfile = mustMapFilmProfile('ccd-02');
export const CCD_03_POCKET: DigicamProfile = mustMapFilmProfile('ccd-03');
export const CCD_04_LOWLIGHT: DigicamProfile = mustMapFilmProfile('ccd-04');
export const CCD_05_SUNNY: DigicamProfile = mustMapFilmProfile('ccd-05');
export const CCD_06_SNAP: DigicamProfile = mustMapFilmProfile('ccd-06');

/**
 * Legacy-ordered 12-camera registry (CCD 01..06 + FILM 07..12) preserved for
 * backward-compatible selectors and tests.
 */
export const DIGICAM_REGISTRY: DigicamProfile[] = [
  CCD_01_COOL,
  CCD_02_FLASH,
  CCD_03_POCKET,
  CCD_04_LOWLIGHT,
  CCD_05_SUNNY,
  CCD_06_SNAP,
  ...FILM_STOCKS,
];

const KNOWN_INSTANCES = new Map<string, DigicamProfile>(
  [...DIGICAM_REGISTRY, ...ADDITIONAL_FILM_STOCKS].map((p) => [p.id, p])
);

/**
 * Complete 18-profile catalog across all 8 categories backed by `@awwcam/film-profiles`.
 */
export const ALL_FILM_PROFILES: DigicamProfile[] = FILM_PROFILES.map(
  (p) => KNOWN_INSTANCES.get(p.id) ?? mapFilmProfileToDigicam(p)
);

export { FILM_CATEGORIES, FILM_CATEGORY_LABELS };
export type { FilmCategory };

let customProfilesLookup: () => DigicamProfile[] = () => [];

export function registerCustomProfilesLookup(fn: () => DigicamProfile[]): void {
  customProfilesLookup = fn;
}

export function findDigicamById(
  id: string,
  customProfiles: DigicamProfile[] = customProfilesLookup()
): DigicamProfile | undefined {
  return (
    customProfiles.find((c) => c.id === id) ??
    ALL_FILM_PROFILES.find((c) => c.id === id) ??
    DIGICAM_REGISTRY.find((c) => c.id === id)
  );
}

export function getDigicamById(
  id: string,
  customProfiles: DigicamProfile[] = customProfilesLookup()
): DigicamProfile {
  return findDigicamById(id, customProfiles) || CCD_03_POCKET;
}

export type FilmProfileFilter = FilmCategory | 'all' | 'favorites' | 'custom';

export function filterFilmProfiles(
  filter: FilmProfileFilter,
  options: {
    favoriteIds?: string[];
    customProfiles?: DigicamProfile[];
  } = {}
): DigicamProfile[] {
  const { favoriteIds = [], customProfiles = [] } = options;
  const combined = [...ALL_FILM_PROFILES, ...customProfiles];

  if (filter === 'all') return combined;
  if (filter === 'favorites') {
    const favSet = new Set(favoriteIds);
    return combined.filter((p) => favSet.has(p.id));
  }
  if (filter === 'custom') {
    return customProfiles;
  }
  return combined.filter((p) => p.filmCategory === filter);
}

export function createCustomProfileVariation(params: {
  baseProfile: DigicamProfile;
  name: string;
  description?: string;
  saturationMultiplier?: number;
  contrastMultiplier?: number;
  sharpness?: number;
  noise?: number;
  flashSimulation?: number;
  bloomStrength?: number;
  halationStrength?: number;
  fade?: number;
  vignetteStrength?: number;
  defaultStrength?: number;
}): DigicamProfile {
  const {
    baseProfile,
    name,
    description,
    saturationMultiplier = 1,
    contrastMultiplier = 1,
    sharpness,
    noise,
    flashSimulation,
    bloomStrength,
    halationStrength,
    fade,
    vignetteStrength,
    defaultStrength,
  } = params;

  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanName = name.trim().toUpperCase().slice(0, 40) || `${baseProfile.name} CUSTOM`;

  const baseFilm = baseProfile.film ?? {};
  const nextBloom = bloomStrength ?? baseFilm.bloom ?? baseProfile.bloom?.strength ?? 0;
  const nextHalation = halationStrength ?? baseFilm.halation ?? baseProfile.halation?.strength ?? 0;
  const nextFade = fade ?? baseFilm.fade ?? baseProfile.toneCurve?.fade ?? 0;
  const nextVignette = vignetteStrength ?? baseFilm.vignette ?? 0;

  return {
    ...baseProfile,
    id,
    code: 'CU',
    name: cleanName,
    title: `CUSTOM — ${cleanName}`,
    mark: `custom-${baseProfile.mark || baseProfile.id}`,
    description: description?.trim() || `Custom variation based on ${baseProfile.name}.`,
    icon: 'CUSTOM',
    saturation: Number((baseProfile.saturation * saturationMultiplier).toFixed(3)),
    contrast: Number((baseProfile.contrast * contrastMultiplier).toFixed(3)),
    sharpening: sharpness ?? baseProfile.sharpening,
    noise: noise ?? baseProfile.noise,
    flashProfile: flashSimulation ?? baseProfile.flashProfile,
    defaultStrength: defaultStrength ?? baseProfile.defaultStrength ?? 1.0,
    isCustom: true,
    baseProfileId: baseProfile.id,
    bloom: baseProfile.bloom
      ? { ...baseProfile.bloom, strength: nextBloom }
      : { strength: nextBloom, threshold: 0.78, radius: 12 },
    halation: baseProfile.halation
      ? { ...baseProfile.halation, strength: nextHalation }
      : { strength: nextHalation, threshold: 0.75, radius: 10, color: [1.0, 0.32, 0.12] },
    toneCurve: baseProfile.toneCurve
      ? { ...baseProfile.toneCurve, fade: nextFade }
      : {
          blackPoint: 0,
          whitePoint: 1,
          gamma: 1,
          shadows: 0,
          midtones: 0,
          highlights: 0,
          fade: nextFade,
        },
    film: {
      ...baseFilm,
      bloom: nextBloom,
      halation: nextHalation,
      fade: nextFade,
      vignette: nextVignette,
      toneCurve: baseProfile.toneCurve
        ? { ...baseProfile.toneCurve, fade: nextFade }
        : undefined,
      monochrome: baseProfile.monochrome,
    },
    swatch: baseProfile.swatch
      ? { ...baseProfile.swatch, label: cleanName.slice(0, 8) }
      : {
          background: 'linear-gradient(135deg, #27272A 0%, #E8492A 100%)',
          label: cleanName.slice(0, 8),
          ink: '#F5F5F0',
        },
  };
}
