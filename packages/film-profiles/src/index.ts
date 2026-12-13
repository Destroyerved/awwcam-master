import type { FilmProfile, FilmProfileCatalog, FilmCategory } from './schema.js';
import { validateFilmProfileCatalog, FILM_CATEGORIES, FILM_PROCESSING_STAGES } from './schema.js';
import rawCatalog from '../data/profiles.json' with { type: 'json' };

export * from './schema.js';

export const FILM_PROFILE_CATALOG: FilmProfileCatalog = validateFilmProfileCatalog(rawCatalog);
export const FILM_PROFILES: readonly FilmProfile[] = FILM_PROFILE_CATALOG.profiles;

export function getFilmProfileById(id: string): FilmProfile {
  return FILM_PROFILES.find((p) => p.id === id) ?? FILM_PROFILES[0];
}

export function getFilmProfilesByCategory(category: FilmCategory): FilmProfile[] {
  return FILM_PROFILES.filter((p) => p.category === category);
}

export { FILM_CATEGORIES, FILM_PROCESSING_STAGES };
