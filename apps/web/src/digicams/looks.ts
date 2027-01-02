import { findDigicamById } from './registry';
import type { DigicamProfile } from './types';

/**
 * Shared with the Android app: the same scene in every look, a model of every camera, and the photo
 * that camera takes of the scene.
 */
const PICTURES = import.meta.glob<string>('../../../../packages/film-profiles/pictures/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

function picture(id: string, kind: 'looks' | 'cameras' | 'shots' = 'looks'): string | undefined {
  return PICTURES[`../../../../packages/film-profiles/pictures/${kind}/${id}.webp`];
}

/** The model of a camera. */
export function cameraPicture(camera: DigicamProfile): string | undefined {
  return picture(camera.id, 'cameras');
}

/** A photo taken with the camera. */
export function cameraShot(camera: DigicamProfile): string | undefined {
  return picture(camera.id, 'shots');
}

/** A small picture that shows what the look does. A look you saved uses the one it is based on. */
export function lookPicture(look: DigicamProfile): string | undefined {
  const base = look.baseProfileId ?? 'none';
  return picture(look.id) ?? picture(base) ?? picture(base, 'shots') ?? picture('none');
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

/** The look or camera that a link asks for, such as `?look=film-08`. The website opens the app this way. */
export function requestedLook(search = typeof window === 'undefined' ? '' : window.location.search): string | null {
  const id = new URLSearchParams(search).get('look');
  return id && findDigicamById(id, []) ? id : null;
}
