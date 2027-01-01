import { ALL_FILM_PROFILES } from './registry';
import type { DigicamProfile } from './types';

/** Pictures of the same scene in every look, shared with the Android app. It has more looks than the web app. */
const PICTURES = import.meta.glob<string>(
  [
    '../../../../packages/film-profiles/pictures/looks/*.webp',
    '!../../../../packages/film-profiles/pictures/looks/{ccd-19,ccd-2*,film-25,film-26}.webp',
  ],
  {
    eager: true,
    query: '?url',
    import: 'default',
  }
);

function picture(id: string): string | undefined {
  return Object.entries(PICTURES).find(([path]) => path.endsWith(`/${id}.webp`))?.[1];
}

/** A small picture that shows what the look does. A look you saved uses the one it is based on. */
export function lookPicture(look: DigicamProfile): string | undefined {
  return picture(look.id) ?? picture(look.baseProfileId ?? 'none') ?? picture('none');
}

/** The scene without any look. */
export function scenePicture(): string | undefined {
  return picture('none');
}

const ACRONYMS = new Set(['CCD', 'JPEG']);

/** "POCKET COLOR" in the film data reads "Pocket Color" in the app. */
export function lookName(look: DigicamProfile): string {
  return look.isCustom ? look.name : lookTitle(look.name);
}

/** The same for a name saved with a photo. Names people typed themselves stay as they are. */
export function lookTitle(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name
    .split(' ')
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase().replace(/(^|-)[a-z]/g, (start) => start.toUpperCase())))
    .join(' ');
}

/** Favorites come first, like in the Android app. */
export function favoritesFirst(looks: DigicamProfile[], favoriteIds: string[]): DigicamProfile[] {
  const isFavorite = (look: DigicamProfile) => favoriteIds.includes(look.id);
  return [...looks.filter(isFavorite), ...looks.filter((look) => !isFavorite(look))];
}

/** The look that a link asks for, such as `?look=film-08`. The website opens the app this way. */
export function requestedLook(search = typeof window === 'undefined' ? '' : window.location.search): string | null {
  const id = new URLSearchParams(search).get('look');
  return ALL_FILM_PROFILES.some((look) => look.id === id) ? id : null;
}
