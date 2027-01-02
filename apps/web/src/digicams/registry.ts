import {
  CAMERAS as CAMERA_DATA,
  DETAILED_LOOKS,
  FILM_CATEGORIES,
  FILM_PROFILES,
  type FilmCategory,
} from '@awwcam/film-profiles';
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
 * Every look across all 8 categories, the same 26 as in the Android app: digicams first, then film.
 */
export const ALL_FILM_PROFILES: DigicamProfile[] = (['ccd', 'film'] as const).flatMap((group) =>
  [...FILM_PROFILES, ...DETAILED_LOOKS]
    .filter((p) => p.engineGroup === group)
    .map((p) => KNOWN_INSTANCES.get(p.id) ?? mapFilmProfileToDigicam(p))
);

/** The old cameras. Each of them is a profile too, with a camera to show for it. */
export const CAMERAS: DigicamProfile[] = CAMERA_DATA.map(mapFilmProfileToDigicam);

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
    CAMERAS.find((c) => c.id === id)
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
  const cleanName = name.trim().slice(0, 40) || 'My look';

  const baseFilm = baseProfile.film ?? {};
  const nextBloom = bloomStrength ?? baseFilm.bloom ?? baseProfile.bloom?.strength ?? 0;
  const nextHalation = halationStrength ?? baseFilm.halation ?? baseProfile.halation?.strength ?? 0;
  const nextFade = fade ?? baseFilm.fade ?? baseProfile.toneCurve?.fade ?? 0;
  const nextVignette = vignetteStrength ?? baseFilm.vignette ?? 0;

  return {
    ...baseProfile,
    // Your version of a camera is a look: it keeps how the photos come out, without the camera
    camera: undefined,
    id,
    code: 'CU',
    name: cleanName,
    title: cleanName,
    mark: `custom-${baseProfile.mark || baseProfile.id}`,
    description: description?.trim() || 'Your own version of a look.',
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
          background: 'linear-gradient(135deg, #2B0716 0%, #FF2E7E 100%)',
          label: cleanName.slice(0, 8),
          ink: '#F5F5F0',
        },
  };
}
