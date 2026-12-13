import { FILM_PROFILES } from '@awwcam/film-profiles';
import { mapFilmProfileToDigicam, mustMapFilmProfile } from './filmProfileAdapter';
import type { DigicamProfile } from './types';

/**
 * Film stock profiles backed by the canonical `@awwcam/film-profiles` catalog.
 * FILM_STOCKS retains the original 6 stocks (`film-07`..`film-12`) for backward compatibility,
 * while EXTENDED_FILM_STOCKS includes all 12 film stocks (`film-07`..`film-18`).
 */

export const FILM_07_SUNDAY: DigicamProfile = mustMapFilmProfile('film-07');
export const FILM_08_PARTY_FLASH: DigicamProfile = mustMapFilmProfile('film-08');
export const FILM_09_MILKY_INSTANT: DigicamProfile = mustMapFilmProfile('film-09');
export const FILM_10_NEON_NIGHT: DigicamProfile = mustMapFilmProfile('film-10');
export const FILM_11_VIVID_SLIDE: DigicamProfile = mustMapFilmProfile('film-11');
export const FILM_12_LOST_ROLL: DigicamProfile = mustMapFilmProfile('film-12');

export const FILM_13_TRI_MONO: DigicamProfile = mustMapFilmProfile('film-13');
export const FILM_14_SILVER_NOCTURNE: DigicamProfile = mustMapFilmProfile('film-14');
export const FILM_15_DAYLIGHT_NATURAL: DigicamProfile = mustMapFilmProfile('film-15');
export const FILM_16_GOLDEN_70S: DigicamProfile = mustMapFilmProfile('film-16');
export const FILM_17_ANAMORPHIC_TEAL: DigicamProfile = mustMapFilmProfile('film-17');
export const FILM_18_PRISM_SHIFT: DigicamProfile = mustMapFilmProfile('film-18');

export const FILM_STOCKS: DigicamProfile[] = [
  FILM_07_SUNDAY,
  FILM_08_PARTY_FLASH,
  FILM_09_MILKY_INSTANT,
  FILM_10_NEON_NIGHT,
  FILM_11_VIVID_SLIDE,
  FILM_12_LOST_ROLL,
];

export const ADDITIONAL_FILM_STOCKS: DigicamProfile[] = [
  FILM_13_TRI_MONO,
  FILM_14_SILVER_NOCTURNE,
  FILM_15_DAYLIGHT_NATURAL,
  FILM_16_GOLDEN_70S,
  FILM_17_ANAMORPHIC_TEAL,
  FILM_18_PRISM_SHIFT,
];

export const EXTENDED_FILM_STOCKS: DigicamProfile[] = [
  ...FILM_STOCKS,
  ...ADDITIONAL_FILM_STOCKS,
];

export const CATALOG_FALLBACK_FILMS: DigicamProfile[] = FILM_PROFILES
  .filter((p) => p.engineGroup === 'film')
  .map((p) => {
    const existing = EXTENDED_FILM_STOCKS.find((s) => s.id === p.id);
    return existing ?? mapFilmProfileToDigicam(p);
  });
