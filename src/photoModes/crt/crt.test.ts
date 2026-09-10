import { describe, it, expect } from 'vitest';
import {
  CRT_PHOSPHOR_COLORS,
  CRT_PHOSPHOR_OPTIONS,
  crtFragmentShader,
} from './index';

describe('CRT Photo Mode Module', () => {
  it('exports valid GLSL ES 3.00 fragment shader with all required uniforms', () => {
    expect(crtFragmentShader).toContain('#version 300 es');
    expect(crtFragmentShader).toContain('uniform float u_scanlineDensity;');
    expect(crtFragmentShader).toContain('uniform float u_enableBloom;');
    expect(crtFragmentShader).toContain('uniform float u_enableAberration;');
    expect(crtFragmentShader).toContain('uniform vec3 u_phosphorColor;');
    expect(crtFragmentShader).toContain('uniform float u_noiseSeed;');
  });

  it('defines phosphor color presets for white, green, and amber', () => {
    expect(CRT_PHOSPHOR_COLORS.white).toBeDefined();
    expect(CRT_PHOSPHOR_COLORS.green).toBeDefined();
    expect(CRT_PHOSPHOR_COLORS.amber).toBeDefined();

    expect(CRT_PHOSPHOR_OPTIONS).toHaveLength(3);
    const ids = CRT_PHOSPHOR_OPTIONS.map((opt) => opt.id);
    expect(ids).toEqual(['white', 'green', 'amber']);
  });
});
