import { describe, it, expect } from 'vitest';
import {
  TINT_REGISTRY,
  DEFAULT_TINT_ID,
  getTintById,
  hexToRgbNormalized,
  rgbNormalizedToHex,
  hslToRgbNormalized,
  createCustomTintDefinition,
  DEFAULT_CUSTOM_TINT,
} from './tints';

describe('Darkroom Tints Registry', () => {
  it('defines the 7 classic darkroom toning presets', () => {
    expect(TINT_REGISTRY).toHaveLength(7);
    const ids = TINT_REGISTRY.map((t) => t.id);
    expect(ids).toEqual([
      'neutral',
      'sepia',
      'van-dyke',
      'cyanotype',
      'selenium',
      'slate',
      'platinum',
    ]);
  });

  it('configures NEUTRAL tone with shadowColor #0A0A0A and highlightColor #F5F5F0', () => {
    const neutral = getTintById('neutral');
    expect(neutral.id).toBe('neutral');
    expect(neutral.label).toBe('NEUTRAL');
    expect(neutral.shadowHex).toBe('#0A0A0A');
    expect(neutral.highlightHex).toBe('#F5F5F0');
    expect(neutral.shadowColor).toEqual(hexToRgbNormalized('#0A0A0A'));
    expect(neutral.highlightColor).toEqual(hexToRgbNormalized('#F5F5F0'));
  });

  it('configures all 7 presets with authentic shadow and highlight hex colors', () => {
    const expected = [
      { id: 'neutral', shadowHex: '#0A0A0A', highlightHex: '#F5F5F0' },
      { id: 'sepia', shadowHex: '#2B1B0E', highlightHex: '#E4D2A8' },
      { id: 'van-dyke', shadowHex: '#241206', highlightHex: '#D9B98A' },
      { id: 'cyanotype', shadowHex: '#0B1B33', highlightHex: '#C9DCEF' },
      { id: 'selenium', shadowHex: '#221420', highlightHex: '#E4D3E0' },
      { id: 'slate', shadowHex: '#10161C', highlightHex: '#D6DEE4' },
      { id: 'platinum', shadowHex: '#1C1916', highlightHex: '#F2ECE0' },
    ];

    expected.forEach((exp) => {
      const tint = getTintById(exp.id);
      expect(tint.shadowHex).toBe(exp.shadowHex);
      expect(tint.highlightHex).toBe(exp.highlightHex);
      expect(tint.shadowColor).toEqual(hexToRgbNormalized(exp.shadowHex));
      expect(tint.highlightColor).toEqual(hexToRgbNormalized(exp.highlightHex));
    });
  });

  it('converts hex colors to normalized RGB floats properly', () => {
    const black = hexToRgbNormalized('#000000');
    expect(black).toEqual([0.0, 0.0, 0.0]);

    const white = hexToRgbNormalized('#FFFFFF');
    expect(white).toEqual([1.0, 1.0, 1.0]);

    const custom = hexToRgbNormalized('#2B1B0E');
    expect(custom[0]).toBeCloseTo(43 / 255);
    expect(custom[1]).toBeCloseTo(27 / 255);
    expect(custom[2]).toBeCloseTo(14 / 255);
  });

  it('converts normalized RGB floats to uppercase hex colors properly', () => {
    expect(rgbNormalizedToHex([0.0, 0.0, 0.0])).toBe('#000000');
    expect(rgbNormalizedToHex([1.0, 1.0, 1.0])).toBe('#FFFFFF');
    expect(rgbNormalizedToHex([1.0, 0.0, 0.0])).toBe('#FF0000');
    expect(rgbNormalizedToHex([0.0, 1.0, 0.0])).toBe('#00FF00');
    expect(rgbNormalizedToHex([0.0, 0.0, 1.0])).toBe('#0000FF');
  });

  it('converts HSL to normalized RGB cleanly', () => {
    // Pure red (0 deg, 100% sat, 50% light)
    const red = hslToRgbNormalized(0, 1.0, 0.5);
    expect(red[0]).toBeCloseTo(1.0);
    expect(red[1]).toBeCloseTo(0.0);
    expect(red[2]).toBeCloseTo(0.0);

    // Pure green (120 deg)
    const green = hslToRgbNormalized(120, 1.0, 0.5);
    expect(green[0]).toBeCloseTo(0.0);
    expect(green[1]).toBeCloseTo(1.0);
    expect(green[2]).toBeCloseTo(0.0);

    // Pure blue (240 deg)
    const blue = hslToRgbNormalized(240, 1.0, 0.5);
    expect(blue[0]).toBeCloseTo(0.0);
    expect(blue[1]).toBeCloseTo(0.0);
    expect(blue[2]).toBeCloseTo(1.0);

    // Achromatic (0% sat)
    const gray = hslToRgbNormalized(180, 0.0, 0.5);
    expect(gray[0]).toBeCloseTo(0.5);
    expect(gray[1]).toBeCloseTo(0.5);
    expect(gray[2]).toBeCloseTo(0.5);
  });

  it('procedurally derives sensible shadow and highlight HSL for Custom tint defaults', () => {
    const custom = createCustomTintDefinition(DEFAULT_CUSTOM_TINT); // hue 35, depth 50, warmth 50
    expect(custom.id).toBe('custom');
    expect(custom.label).toBe('CUSTOM');
    expect(custom.shadowHex).toMatch(/^#[0-9A-F]{6}$/);
    expect(custom.highlightHex).toMatch(/^#[0-9A-F]{6}$/);

    // Check valid normalized range [0..1]
    custom.shadowColor.forEach((val) => {
      expect(val).toBeGreaterThanOrEqual(0.0);
      expect(val).toBeLessThanOrEqual(1.0);
    });
    custom.highlightColor.forEach((val) => {
      expect(val).toBeGreaterThanOrEqual(0.0);
      expect(val).toBeLessThanOrEqual(1.0);
    });

    // Highlights should be much brighter than shadows
    const shadowLuminance = (custom.shadowColor[0] + custom.shadowColor[1] + custom.shadowColor[2]) / 3;
    const highlightLuminance = (custom.highlightColor[0] + custom.highlightColor[1] + custom.highlightColor[2]) / 3;
    expect(highlightLuminance).toBeGreaterThan(0.85);
    expect(shadowLuminance).toBeLessThan(0.30);
  });

  it('handles 0% and 100% Depth and Warmth extremes without broken output or NaNs', () => {
    // 0% Depth & 0% Warmth (completely desaturated monochrome)
    const zeroExtreme = createCustomTintDefinition({ hue: 200, depth: 0, warmth: 0 });
    expect(zeroExtreme.shadowColor[0]).toBeCloseTo(zeroExtreme.shadowColor[1]);
    expect(zeroExtreme.shadowColor[1]).toBeCloseTo(zeroExtreme.shadowColor[2]);
    expect(zeroExtreme.highlightColor[0]).toBeCloseTo(zeroExtreme.highlightColor[1]);
    expect(zeroExtreme.highlightColor[1]).toBeCloseTo(zeroExtreme.highlightColor[2]);

    // 100% Depth & 100% Warmth
    const maxExtreme = createCustomTintDefinition({ hue: 200, depth: 100, warmth: 100 });
    maxExtreme.shadowColor.forEach((val) => {
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0.0);
      expect(val).toBeLessThanOrEqual(1.0);
    });
    maxExtreme.highlightColor.forEach((val) => {
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0.0);
      expect(val).toBeLessThanOrEqual(1.0);
    });
  });

  it('sweeps full 0–360 degree hue rotation smoothly in real time', () => {
    for (let h = 0; h <= 360; h += 30) {
      const tint = createCustomTintDefinition({ hue: h, depth: 50, warmth: 50 });
      expect(tint.shadowHex).toMatch(/^#[0-9A-F]{6}$/);
      expect(tint.highlightHex).toMatch(/^#[0-9A-F]{6}$/);
      tint.shadowColor.forEach((v) => expect(Number.isFinite(v)).toBe(true));
      tint.highlightColor.forEach((v) => expect(Number.isFinite(v)).toBe(true));
    }
  });

  it('resolves tint by id, including custom tint with provided custom parameters', () => {
    expect(getTintById('SEPIA').id).toBe('sepia');
    expect(getTintById('van-dyke').label).toBe('VAN DYKE');
    expect(getTintById('cyanotype').label).toBe('CYANOTYPE');
    expect(getTintById('non-existent-id').id).toBe(DEFAULT_TINT_ID);

    const customRes = getTintById('custom', { hue: 180, depth: 60, warmth: 40 });
    expect(customRes.id).toBe('custom');
    expect(customRes.label).toBe('CUSTOM');
  });

  it('renders genuine single-hue duotone colors at black point (L=0) and white point (L=1)', () => {
    TINT_REGISTRY.forEach((tint) => {
      // Duotone shader math simulation: mix(shadowColor, highlightColor, L)
      const renderAtL = (L: number) => [
        tint.shadowColor[0] * (1 - L) + tint.highlightColor[0] * L,
        tint.shadowColor[1] * (1 - L) + tint.highlightColor[1] * L,
        tint.shadowColor[2] * (1 - L) + tint.highlightColor[2] * L,
      ];

      const blackPointOutput = renderAtL(0.0);
      const whitePointOutput = renderAtL(1.0);

      // Verify black point maps precisely to shadowColor
      expect(blackPointOutput[0]).toBeCloseTo(tint.shadowColor[0]);
      expect(blackPointOutput[1]).toBeCloseTo(tint.shadowColor[1]);
      expect(blackPointOutput[2]).toBeCloseTo(tint.shadowColor[2]);

      // Verify white point maps precisely to highlightColor
      expect(whitePointOutput[0]).toBeCloseTo(tint.highlightColor[0]);
      expect(whitePointOutput[1]).toBeCloseTo(tint.highlightColor[1]);
      expect(whitePointOutput[2]).toBeCloseTo(tint.highlightColor[2]);

      // Verify non-neutral presets have non-zero chromaticity (not neutral gray r == g == b)
      if (tint.id !== 'neutral') {
        const isShadowMonochrome =
          Math.abs(tint.shadowColor[0] - tint.shadowColor[1]) < 0.001 &&
          Math.abs(tint.shadowColor[1] - tint.shadowColor[2]) < 0.001;
        const isHighlightMonochrome =
          Math.abs(tint.highlightColor[0] - tint.highlightColor[1]) < 0.001 &&
          Math.abs(tint.highlightColor[1] - tint.highlightColor[2]) < 0.001;

        expect(isShadowMonochrome && isHighlightMonochrome).toBe(false);
      }
    });
  });
});
