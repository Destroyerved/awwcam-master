import { describe, expect, it } from 'vitest';
import { favoritesFirst, lookName, lookPicture, lookTitle, requestedLook, scenePicture } from './looks';
import { ALL_FILM_PROFILES } from './registry';
import type { DigicamProfile } from './types';

const look = (id: string) => ALL_FILM_PROFILES.find((profile) => profile.id === id) as DigicamProfile;
const mine: DigicamProfile = { ...look('film-07'), id: 'custom-1', baseProfileId: 'film-07', name: 'MIAMI nights', isCustom: true };

describe('looks', () => {
  it('has its own picture for every look', () => {
    const pictures = ALL_FILM_PROFILES.map(lookPicture);
    expect(pictures.every(Boolean)).toBe(true);
    expect(new Set(pictures).size).toBe(ALL_FILM_PROFILES.length);
    expect(pictures).not.toContain(scenePicture());
  });

  it('shows a look of your own with the picture of the look it started from', () => {
    expect(lookPicture(mine)).toBe(lookPicture(look('film-07')));
  });

  it('writes names the way people read them', () => {
    expect(lookTitle('POCKET COLOR')).toBe('Pocket Color');
    expect(lookTitle('COOL CCD')).toBe('Cool CCD');
    expect(lookTitle('TRI-MONO 400')).toBe('Tri-Mono 400');
    expect(lookName(mine)).toBe('MIAMI nights');
  });

  it('puts favorites first and keeps the order otherwise', () => {
    const sorted = favoritesFirst([...ALL_FILM_PROFILES], ['film-09', 'ccd-04']).map((profile) => profile.id);
    expect(sorted.slice(0, 3)).toEqual(['ccd-04', 'film-09', 'ccd-01']);
    expect(sorted).toHaveLength(ALL_FILM_PROFILES.length);
  });

  it('opens with the look of a link, if there is such a look', () => {
    expect(requestedLook('?demo=1&look=film-08')).toBe('film-08');
    expect(requestedLook('?look=nonsense')).toBeNull();
    expect(requestedLook('')).toBeNull();
  });
});
