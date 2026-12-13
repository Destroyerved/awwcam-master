import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ALL_FILM_PROFILES,
  FILM_CATEGORIES,
  filterFilmProfiles,
  createCustomProfileVariation,
  getDigicamById,
} from './registry';
import { useDigicamStore } from '../stores/digicamStore';
import { WebGL2Renderer } from '../rendering/WebGL2Renderer';

describe('@awwcam/film-profiles Catalog Integration & WebGL2 Film Uniforms', () => {
  beforeEach(() => {
    useDigicamStore.setState({
      favoriteProfileIds: [],
      customProfiles: [],
      activeCategoryFilter: 'all',
    });
  });

  it('loads all 18 profiles across all 8 categories from @awwcam/film-profiles', () => {
    expect(ALL_FILM_PROFILES).toHaveLength(18);
    expect(FILM_CATEGORIES).toHaveLength(8);

    for (const cat of FILM_CATEGORIES) {
      const inCat = filterFilmProfiles(cat);
      expect(inCat.length).toBeGreaterThan(0);
    }

    const triMono = getDigicamById('film-13');
    expect(triMono.monochrome).toBe(true);
    expect(triMono.saturation).toBe(0);
    expect(triMono.filmCategory).toBe('black-and-white');

    const prism = getDigicamById('film-18');
    expect(prism.filmCategory).toBe('experimental');
    expect(prism.bloom?.strength).toBeGreaterThan(0);
  });

  it('supports favorites and custom variations in digicamStore and filterFilmProfiles', () => {
    const store = useDigicamStore.getState();
    store.toggleFavoriteProfile('film-16');
    expect(useDigicamStore.getState().favoriteProfileIds).toContain('film-16');

    const favs = filterFilmProfiles('favorites', {
      favoriteIds: useDigicamStore.getState().favoriteProfileIds,
    });
    expect(favs.map((p) => p.id)).toEqual(['film-16']);

    const custom = createCustomProfileVariation({
      baseProfile: getDigicamById('film-11'),
      name: 'Slide Bloom Plus',
      bloomStrength: 0.45,
      defaultStrength: 0.8,
    });
    store.addCustomProfile(custom);

    const customs = filterFilmProfiles('custom', {
      customProfiles: useDigicamStore.getState().customProfiles,
    });
    expect(customs).toHaveLength(1);
    expect(customs[0].bloom?.strength).toBe(0.45);
  });

  it('uploads u_filmBloom, u_filmStrength, u_filmMonochrome, and column-major transposed colorMatrix in WebGL2Renderer', () => {
    const mockGl: Record<string, ReturnType<typeof vi.fn>> = {
      createShader: vi.fn().mockReturnValue({}),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn().mockReturnValue(true),
      getShaderInfoLog: vi.fn().mockReturnValue(''),
      deleteShader: vi.fn(),
      createProgram: vi.fn().mockReturnValue({}),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: vi.fn().mockReturnValue(true),
      getProgramInfoLog: vi.fn().mockReturnValue(''),
      deleteProgram: vi.fn(),
      useProgram: vi.fn(),
      getUniformLocation: vi.fn().mockImplementation((_p, name: string) => ({ name })),
      getAttribLocation: vi.fn().mockReturnValue(0),
      createVertexArray: vi.fn().mockReturnValue({}),
      bindVertexArray: vi.fn(),
      deleteVertexArray: vi.fn(),
      createBuffer: vi.fn().mockReturnValue({}),
      bindBuffer: vi.fn(),
      bufferData: vi.fn(),
      deleteBuffer: vi.fn(),
      enableVertexAttribArray: vi.fn(),
      vertexAttribPointer: vi.fn(),
      createTexture: vi.fn().mockReturnValue({}),
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      texSubImage2D: vi.fn(),
      copyTexSubImage2D: vi.fn(),
      deleteTexture: vi.fn(),
      activeTexture: vi.fn(),
      uniform1i: vi.fn(),
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      uniform3f: vi.fn(),
      uniform3fv: vi.fn(),
      uniformMatrix3fv: vi.fn(),
      drawArrays: vi.fn(),
      viewport: vi.fn(),
    };

    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
      return null;
    });

    const renderer = new WebGL2Renderer(canvas);
    const mockVideo = { readyState: 4, videoWidth: 1280, videoHeight: 720 } as unknown as HTMLVideoElement;

    const prism = getDigicamById('film-18');
    renderer.setDigicamProfile('film-18', { filmStrength: 0.72, bloomStrength: 0.4 });
    renderer.render(mockVideo);

    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_filmStrength' }, 0.72);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_filmBloom' }, 0.4);

    // Verify row-major colorMatrix was transposed to column-major for GLSL mat3
    const m = prism.colorMatrix;
    const expectedColMajor = new Float32Array([
      m[0], m[3], m[6],
      m[1], m[4], m[7],
      m[2], m[5], m[8],
    ]);
    expect(mockGl.uniformMatrix3fv).toHaveBeenCalledWith(
      { name: 'u_digicamColorMatrix' },
      false,
      expectedColMajor
    );

    mockGl.uniform1f.mockClear();
    renderer.setDigicamProfile('film-13', { filmStrength: 1.0 });
    renderer.render(mockVideo);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_filmMonochrome' }, 1.0);
  });
});
