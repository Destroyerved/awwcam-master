import { describe, expect, it } from 'vitest';
import { cameraPicture, cameraShot, favoritesFirst, lookName, lookPicture, lookTitle, requestedLook, scenePicture } from './looks';
import { ALL_FILM_PROFILES, CAMERAS, createCustomProfileVariation } from './registry';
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

  it('has a model and a photo of its own for every camera', () => {
    for (const pictures of [CAMERAS.map(cameraPicture), CAMERAS.map(cameraShot)]) {
      expect(pictures.every(Boolean)).toBe(true);
      expect(new Set(pictures).size).toBe(CAMERAS.length);
    }
  });

  it('turns your version of a camera into a look with the picture of its photo', () => {
    const own = createCustomProfileVariation({ baseProfile: CAMERAS[0], name: 'Beach day' });
    expect(own.camera).toBeUndefined();
    expect(own.digital).toEqual(CAMERAS[0].digital);
    expect(lookPicture(own)).toBe(cameraShot(CAMERAS[0]));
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
    expect(requestedLook('?look=cam-steel-shot')).toBe('cam-steel-shot');
    expect(requestedLook('?look=nonsense')).toBeNull();
    expect(requestedLook('')).toBeNull();
  });
});
