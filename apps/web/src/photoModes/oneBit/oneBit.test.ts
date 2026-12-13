import { describe, it, expect } from 'vitest';
import {
  ONE_BIT_DEFAULTS,
  ONE_BIT_CONTROL_LIMITS,
  ONE_BIT_PALETTES,
  ONE_BIT_PALETTE_OPTIONS,
  ONE_BIT_MATRIX_OPTIONS,
  oneBitFragmentShader,
} from './index';

describe('1-BIT Photo Mode Module', () => {
  it('exports valid GLSL ES 3.00 fragment shader with all required 1-BIT uniforms and matrices', () => {
    expect(oneBitFragmentShader).toContain('#version 300 es');
    expect(oneBitFragmentShader).toContain('uniform float u_oneBitIntensity;');
    expect(oneBitFragmentShader).toContain('uniform float u_oneBitThreshold;');
    expect(oneBitFragmentShader).toContain('uniform float u_oneBitContrast;');
    expect(oneBitFragmentShader).toContain('uniform float u_oneBitDitherSize;');
    expect(oneBitFragmentShader).toContain('uniform float u_oneBitMatrixType;');
    expect(oneBitFragmentShader).toContain('uniform vec3 u_oneBitInkColor;');
    expect(oneBitFragmentShader).toContain('uniform vec3 u_oneBitPaperColor;');

    // Includes 4x4 and 8x8 Bayer matrices
    expect(oneBitFragmentShader).toContain('bayer4x4[16]');
    expect(oneBitFragmentShader).toContain('bayer8x8[64]');
  });

  it('defines 1-BIT paper and ink palette options (mono, newspaper, gameboy, amber, cyan)', () => {
    expect(ONE_BIT_PALETTES.mono).toBeDefined();
    expect(ONE_BIT_PALETTES.newspaper).toBeDefined();
    expect(ONE_BIT_PALETTES.gameboy).toBeDefined();
    expect(ONE_BIT_PALETTES.amber).toBeDefined();
    expect(ONE_BIT_PALETTES.cyan).toBeDefined();

    expect(ONE_BIT_PALETTE_OPTIONS).toHaveLength(5);
    const ids = ONE_BIT_PALETTE_OPTIONS.map((p) => p.id);
    expect(ids).toEqual(['mono', 'newspaper', 'gameboy', 'amber', 'cyan']);
  });

  it('provides 4x4 and 8x8 matrix options', () => {
    expect(ONE_BIT_MATRIX_OPTIONS).toHaveLength(2);
    expect(ONE_BIT_MATRIX_OPTIONS.map((m) => m.id)).toEqual(['4x4', '8x8']);
  });

  it('provides sensible 1-bit defaults within control limits', () => {
    expect(ONE_BIT_DEFAULTS.threshold).toBe(0.50);
    expect(ONE_BIT_DEFAULTS.contrast).toBe(1.20);
    expect(ONE_BIT_DEFAULTS.ditherSize).toBe(2);
    expect(ONE_BIT_DEFAULTS.matrix).toBe('8x8');
    expect(ONE_BIT_DEFAULTS.palette).toBe('mono');
    expect(ONE_BIT_DEFAULTS.intensity).toBe(1.0);

    expect(ONE_BIT_CONTROL_LIMITS.threshold.min).toBe(0.0);
    expect(ONE_BIT_CONTROL_LIMITS.threshold.max).toBe(1.0);
    expect(ONE_BIT_CONTROL_LIMITS.contrast.min).toBe(0.5);
    expect(ONE_BIT_CONTROL_LIMITS.contrast.max).toBe(2.0);
  });

  it('implements pure deterministic GPU ordered dithering pipeline without temporal noise', () => {
    // 1. Rec.709 Luminance
    expect(oneBitFragmentShader).toContain('dot(rawSample.rgb, vec3(0.2126, 0.7152, 0.0722))');

    // 2. Pre-quantization contrast adjustment
    expect(oneBitFragmentShader).toContain('(L - 0.5) * contrast + 0.5');

    // 3. Spatial dither coordinates from gl_FragCoord (deterministic, resolution-scaled)
    expect(oneBitFragmentShader).toContain('floor(gl_FragCoord.xy / ditherScale)');

    // 4. Matrix threshold comparison
    expect(oneBitFragmentShader).toContain('bayer4x4[by * 4 + bx]');
    expect(oneBitFragmentShader).toContain('bayer8x8[by * 8 + bx]');

    // 5. Binary step quantization
    expect(oneBitFragmentShader).toContain('L < threshold ? 0.0 : 1.0');

    // 6. Two-tonal paper/ink mapping
    expect(oneBitFragmentShader).toContain('mix(inkCol, paperCol, bit)');

    // 7. No temporal random flicker in shader (purely deterministic spatial hashing)
    expect(oneBitFragmentShader).not.toContain('u_noiseSeed');
    expect(oneBitFragmentShader).not.toContain('fract(sin(');
  });
});
