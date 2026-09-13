import { describe, it, expect } from 'vitest';
import {
  CRT_DEFAULTS,
  CRT_CONTROL_LIMITS,
  CRT_PHOSPHOR_COLORS,
  CRT_PHOSPHOR_OPTIONS,
  crtFragmentShader,
} from './index';

describe('CRT Photo Mode Module', () => {
  it('exports valid GLSL ES 3.00 fragment shader with all required CRT tuning uniforms', () => {
    expect(crtFragmentShader).toContain('#version 300 es');
    expect(crtFragmentShader).toContain('uniform float u_crtIntensity;');
    expect(crtFragmentShader).toContain('uniform float u_crtBarrelDistortion;');
    expect(crtFragmentShader).toContain('uniform float u_crtScanlineStrength;');
    expect(crtFragmentShader).toContain('uniform float u_crtScanlineDensity;');
    expect(crtFragmentShader).toContain('uniform float u_crtAberration;');
    expect(crtFragmentShader).toContain('uniform float u_crtBloom;');
    expect(crtFragmentShader).toContain('uniform float u_crtJitter;');
    expect(crtFragmentShader).toContain('uniform vec3 u_phosphorColor;');
    expect(crtFragmentShader).toContain('uniform float u_isMonochromePhosphor;');
    expect(crtFragmentShader).toContain('uniform float u_noiseSeed;');
  });

  it('defines phosphor color presets for color (RGB), white, green, and amber', () => {
    expect(CRT_PHOSPHOR_COLORS.color).toEqual([1.0, 1.0, 1.0]);
    expect(CRT_PHOSPHOR_COLORS.white).toBeDefined();
    expect(CRT_PHOSPHOR_COLORS.green).toBeDefined();
    expect(CRT_PHOSPHOR_COLORS.amber).toBeDefined();

    expect(CRT_PHOSPHOR_OPTIONS).toHaveLength(4);
    const ids = CRT_PHOSPHOR_OPTIONS.map((opt) => opt.id);
    expect(ids).toEqual(['color', 'white', 'green', 'amber']);
  });

  it('provides sensible tasteful defaults within specified limits', () => {
    expect(CRT_DEFAULTS.intensity).toBe(1.0);
    expect(CRT_DEFAULTS.barrelDistortion).toBe(0.08);
    expect(CRT_DEFAULTS.scanlineStrength).toBe(0.40);
    expect(CRT_DEFAULTS.scanlineDensity).toBe(1.0);
    expect(CRT_DEFAULTS.chromaticAberration).toBe(0.005);
    expect(CRT_DEFAULTS.bloom).toBe(0.30);
    expect(CRT_DEFAULTS.jitter).toBe(0.01);
    expect(CRT_DEFAULTS.phosphor).toBe('white');

    expect(CRT_CONTROL_LIMITS.barrelDistortion.max).toBe(0.20);
    expect(CRT_CONTROL_LIMITS.chromaticAberration.max).toBe(0.02);
    expect(CRT_CONTROL_LIMITS.jitter.max).toBe(0.05);
  });
});

