import { describe, it, expect, beforeEach } from 'vitest';
import { FILM_STOCKS } from './filmStocks';
import { DIGICAM_REGISTRY, getDigicamById } from './registry';
import { baseFragmentShader } from '../rendering/shaders/base.frag';
import { useDigicamStore } from '../stores/digicamStore';
import { useFilterStore } from '../stores/filterStore';
import { useCaptureStore } from '../stores/captureStore';

describe('film stocks', () => {
  it('registers six film cameras after the CCD profiles', () => {
    expect(FILM_STOCKS).toHaveLength(6);
    const ids = DIGICAM_REGISTRY.map((profile) => profile.id);
    expect(ids.slice(-6)).toEqual(['film-07', 'film-08', 'film-09', 'film-10', 'film-11', 'film-12']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every stock a film look, a preview swatch and a capture format', () => {
    for (const stock of FILM_STOCKS) {
      expect(stock.category).toBe('film');
      expect(stock.film).toBeDefined();
      expect(stock.swatch?.label).toBeTruthy();
      expect(stock.format).toBeTruthy();
      expect(getDigicamById(stock.id)).toBe(stock);
    }
  });

  it('keeps film parameters in the ranges the shader expects', () => {
    for (const { film } of FILM_STOCKS) {
      expect(film?.fade ?? 0).toBeGreaterThanOrEqual(0);
      expect(film?.fade ?? 0).toBeLessThanOrEqual(0.25);
      for (const value of [film?.halation, film?.lightLeak, film?.vignette]) {
        expect(value ?? 0).toBeGreaterThanOrEqual(0);
        expect(value ?? 0).toBeLessThanOrEqual(1);
      }
    }
  });

  it('declares every film uniform the renderer binds', () => {
    for (const uniform of [
      'uniform float u_filmFade;',
      'uniform float u_filmHalation;',
      'uniform float u_filmLightLeak;',
      'uniform vec3 u_filmLeakColor;',
      'uniform vec2 u_filmLeakOrigin;',
      'uniform float u_filmVignette;',
      'uniform vec3 u_filmShadowTint;',
      'uniform vec3 u_filmHighlightTint;',
    ]) {
      expect(baseFragmentShader).toContain(uniform);
    }
  });
});

describe('picking a film camera', () => {
  beforeEach(() => {
    useCaptureStore.setState({ aspectRatio: '4:3', isFormatLocked: false });
    useFilterStore.getState().setActiveFilterId('noir');
    useDigicamStore.getState().setActiveDigicamId('ccd-03');
  });

  it('switches to the stock format and drops monochrome filters so the color shows', () => {
    useDigicamStore.getState().setActiveDigicamId('film-09');

    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
    expect(useFilterStore.getState().activeFilterId).toBe('none');
  });

  it('keeps a format the user locked by hand', () => {
    useCaptureStore.getState().setAspectRatio('9:16', true);
    useDigicamStore.getState().setActiveDigicamId('film-10');

    expect(useCaptureStore.getState().aspectRatio).toBe('9:16');
  });

  it('leaves monochrome filters alone for CCD profiles', () => {
    useDigicamStore.getState().setActiveDigicamId('ccd-01');

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useCaptureStore.getState().aspectRatio).toBe('4:3');
  });
});
