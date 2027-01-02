import { describe, expect, it } from 'vitest';
import { LIVE_DETAIL, WHOLE_CANVAS, blurWeights, developSize, needsFilmStage } from './filmStage';
import { CAMERAS, getDigicamById } from '../digicams/registry';

describe('film stage', () => {
  it('is for the cameras and the detailed looks', () => {
    expect(CAMERAS.every(needsFilmStage)).toBe(true);
    expect(needsFilmStage(getDigicamById('film-26'))).toBe(true);
    expect(needsFilmStage(getDigicamById('ccd-03'))).toBe(false);
    expect(needsFilmStage(null)).toBe(false);
  });

  it('develops with as many pixels as the camera had', () => {
    expect(developSize(3000, 4000, WHOLE_CANVAS, 1000, false)).toEqual({ width: 1000, height: 1333, scale: 1 });
    // A phone with fewer pixels than the camera: nothing is enlarged, the effects get smaller
    expect(developSize(750, 1000, WHOLE_CANVAS, 1500, false)).toEqual({ width: 750, height: 1000, scale: 0.5 });
  });

  it('counts only the pixels inside the photo', () => {
    const square = { x: 0, y: 0.125, width: 1, height: 0.75 };
    expect(developSize(3000, 4000, square, 1500, false).width).toBe(1500);
    const strip = { x: 0, y: 0.4, width: 1, height: 0.2 };
    expect(developSize(3000, 4000, strip, 400, false)).toMatchObject({ width: 1500, height: 2000 });
  });

  it('keeps the viewfinder small enough to be smooth', () => {
    const { width, scale } = developSize(3000, 4000, WHOLE_CANVAS, 2400, true);
    expect(width).toBe(LIVE_DETAIL);
    expect(scale).toBeCloseTo(LIVE_DETAIL / 2400);
  });

  it('blurs without making the picture brighter or darker', () => {
    for (const radius of [0.2, 1, 7, 24, 90]) {
      const { taps, weights } = blurWeights(radius);
      const sum = weights.reduce((total, weight, i) => total + (i > 0 && i <= taps ? weight * 2 : i === 0 ? weight : 0), 0);
      expect(sum, String(radius)).toBeCloseTo(1, 5);
    }
  });
});
