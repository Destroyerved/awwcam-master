import { describe, it, expect } from 'vitest';
import { datamoshFragmentShader } from './datamosh.frag';
import { DEFAULT_DATAMOSH_CONFIG, DEFAULT_DATAMOSH_INTENSITY } from './constants';

describe('Data Mosh Photo Mode', () => {
  it('defines valid GLSL ES 3.00 shader header and inputs', () => {
    expect(datamoshFragmentShader).toContain('#version 300 es');
    expect(datamoshFragmentShader).toContain('precision highp float;');
    expect(datamoshFragmentShader).toContain('uniform sampler2D u_videoTexture;');
    expect(datamoshFragmentShader).toContain('uniform sampler2D u_previousFrameTexture;');
    expect(datamoshFragmentShader).toContain('uniform float u_glitchIntensity;');
    expect(datamoshFragmentShader).toContain('uniform float u_glitchSeed;');
    expect(datamoshFragmentShader).toContain('out vec4 fragColor;');
  });

  it('implements Rec. 709 luminance weights for motion detection', () => {
    expect(datamoshFragmentShader).toContain('0.2126');
    expect(datamoshFragmentShader).toContain('0.7152');
    expect(datamoshFragmentShader).toContain('0.0722');
  });

  it('provides sensible default configuration values', () => {
    expect(DEFAULT_DATAMOSH_INTENSITY).toBe(0.50);
    expect(DEFAULT_DATAMOSH_CONFIG.defaultIntensity).toBe(0.50);
    expect(DEFAULT_DATAMOSH_CONFIG.glitchTickIntervalMs).toBeGreaterThanOrEqual(200);
    expect(DEFAULT_DATAMOSH_CONFIG.glitchTickIntervalMs).toBeLessThanOrEqual(500);
  });
});
