import { describe, it, expect } from 'vitest';
import {
  computeCropRect,
  generateFilename,
  aspectRatioToNumeric,
  calculateOutputDimensions,
} from './captureUtils';

describe('aspectRatioToNumeric', () => {
  it('converts photo formats accurately', () => {
    expect(aspectRatioToNumeric('1:1')).toBe(1.0);
    expect(aspectRatioToNumeric('4:3')).toBeCloseTo(4 / 3, 5);
    expect(aspectRatioToNumeric('5:4')).toBeCloseTo(5 / 4, 5);
    expect(aspectRatioToNumeric('3:2')).toBe(1.5);
    expect(aspectRatioToNumeric('16:9')).toBeCloseTo(16 / 9, 5);
  });

  it('converts portrait formats accurately', () => {
    expect(aspectRatioToNumeric('3:4')).toBeCloseTo(3 / 4, 5);
    expect(aspectRatioToNumeric('2:3')).toBeCloseTo(2 / 3, 5);
    expect(aspectRatioToNumeric('4:5')).toBeCloseTo(4 / 5, 5);
    expect(aspectRatioToNumeric('9:16')).toBeCloseTo(9 / 16, 5);
  });

  it('converts cinema and IMAX formats accurately', () => {
    expect(aspectRatioToNumeric('1.33:1')).toBe(1.33);
    expect(aspectRatioToNumeric('1.37:1')).toBe(1.37);
    expect(aspectRatioToNumeric('1.66:1')).toBe(1.66);
    expect(aspectRatioToNumeric('1.85:1')).toBe(1.85);
    expect(aspectRatioToNumeric('2:1')).toBe(2.0);
    expect(aspectRatioToNumeric('1.43:1')).toBe(1.43);
    expect(aspectRatioToNumeric('1.90:1')).toBe(1.90);
    expect(aspectRatioToNumeric('2.20:1')).toBe(2.20);
    expect(aspectRatioToNumeric('2.35:1')).toBe(2.35);
    expect(aspectRatioToNumeric('2.39:1')).toBe(2.39);
    expect(aspectRatioToNumeric('2.55:1')).toBe(2.55);
    expect(aspectRatioToNumeric('2.76:1')).toBe(2.76);
    expect(aspectRatioToNumeric('3:1')).toBe(3.0);
  });

  it('handles "original" using native camera dimensions', () => {
    expect(aspectRatioToNumeric('original', 1920, 1080)).toBeCloseTo(16 / 9, 5);
    expect(aspectRatioToNumeric('original', 1440, 1080)).toBeCloseTo(4 / 3, 5);
    expect(aspectRatioToNumeric('original')).toBeCloseTo(4 / 3, 5);
  });

  it('handles "custom" using custom dimensions', () => {
    expect(aspectRatioToNumeric('custom', undefined, undefined, { width: 1000, height: 700 })).toBeCloseTo(1000 / 700, 5);
    expect(aspectRatioToNumeric('custom', undefined, undefined, { width: 1200, height: 800 })).toBeCloseTo(1.5, 5);
  });

  it('converts 3:7 and 9:21 for mode compatibility', () => {
    expect(aspectRatioToNumeric('3:7')).toBeCloseTo(3 / 7, 5);
    expect(aspectRatioToNumeric('9:21')).toBeCloseTo(9 / 21, 5);
  });
});

describe('computeCropRect', () => {
  it('returns zero rect for zero dimensions', () => {
    expect(computeCropRect(0, 0, '4:3')).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
    expect(computeCropRect(-10, 100, '1:1')).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
  });

  it('crops 1920x1080 to 4:3 (Classic Digicam)', () => {
    const rect = computeCropRect(1920, 1080, '4:3');
    expect(rect.sh).toBe(1080);
    expect(rect.sw).toBe(Math.round(1080 * (4 / 3))); // 1440
    expect(rect.sx).toBe(Math.round((1920 - 1440) / 2)); // 240
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 1:1 (Square)', () => {
    const rect = computeCropRect(1920, 1080, '1:1');
    expect(rect.sw).toBe(1080);
    expect(rect.sh).toBe(1080);
    expect(rect.sx).toBe(420);
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 16:9 (no crop needed)', () => {
    const rect = computeCropRect(1920, 1080, '16:9');
    expect(rect.sw).toBe(1920);
    expect(rect.sh).toBe(1080);
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 9:16 (Full Vertical)', () => {
    const rect = computeCropRect(1920, 1080, '9:16');
    expect(rect.sh).toBe(1080);
    expect(rect.sw).toBe(Math.round(1080 * (9 / 16))); // 608
    expect(rect.sx).toBe(Math.round((1920 - 608) / 2)); // 656
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 1.43:1 (IMAX Full Frame)', () => {
    // 1920x1080 is 1.7778, 1.43:1 is taller than 1.7778 -> crop width
    const rect = computeCropRect(1920, 1080, '1.43:1');
    expect(rect.sh).toBe(1080);
    expect(rect.sw).toBe(Math.round(1080 * 1.43)); // 1544
    expect(rect.sx).toBe(Math.round((1920 - 1544) / 2));
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 1.90:1 (IMAX Digital)', () => {
    // 1.90:1 is wider than 1.7778 -> crop height (letterbox)
    const rect = computeCropRect(1920, 1080, '1.90:1');
    expect(rect.sw).toBe(1920);
    expect(rect.sh).toBe(Math.round(1920 / 1.90)); // 1011
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(Math.round((1080 - 1011) / 2));
  });

  it('crops 1920x1080 to 2.39:1 (Anamorphic)', () => {
    const rect = computeCropRect(1920, 1080, '2.39:1');
    expect(rect.sw).toBe(1920);
    expect(rect.sh).toBe(Math.round(1920 / 2.39)); // 803
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(Math.round((1080 - 803) / 2));
  });

  it('crops 1920x1080 to 2.76:1 (Ultra Panavision)', () => {
    const rect = computeCropRect(1920, 1080, '2.76:1');
    expect(rect.sw).toBe(1920);
    expect(rect.sh).toBe(Math.round(1920 / 2.76)); // 696
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(Math.round((1080 - 696) / 2));
  });

  it('crops 1920x1080 to custom dimensions (e.g. 1000x700)', () => {
    const rect = computeCropRect(1920, 1080, 'custom', { width: 1000, height: 700 });
    const targetAR = 1000 / 700;
    expect(rect.sh).toBe(1080);
    expect(rect.sw).toBe(Math.round(1080 * targetAR));
    expect(rect.sx).toBe(Math.round((1920 - rect.sw) / 2));
    expect(rect.sy).toBe(0);
  });

  it('preserves full frame on "original"', () => {
    const rect = computeCropRect(1920, 1080, 'original');
    expect(rect).toEqual({ sx: 0, sy: 0, sw: 1920, sh: 1080 });
  });
});

describe('calculateOutputDimensions', () => {
  it('returns full dimensions for maximum resolution preset without upscaling', () => {
    const dims = calculateOutputDimensions(1920, 1080, 'maximum');
    expect(dims).toEqual({ width: 1920, height: 1080 });
  });

  it('caps dimensions to 1920 on High resolution preset', () => {
    // 3840x2160 on high -> scaled down to 1920x1080
    const dims = calculateOutputDimensions(3840, 2160, 'high');
    expect(dims).toEqual({ width: 1920, height: 1080 });
  });

  it('caps dimensions to 1280 on Standard resolution preset', () => {
    const dims = calculateOutputDimensions(1920, 1080, 'standard');
    expect(dims.width).toBe(1280);
    expect(dims.height).toBe(Math.round(1080 * (1280 / 1920))); // 720
  });

  it('never upscales lower resolution source detail to claim improved quality', () => {
    // 640x480 source on 'high' (1920 cap) or 'standard' (1280 cap) should NOT upscale!
    const dimsHigh = calculateOutputDimensions(640, 480, 'high');
    expect(dimsHigh).toEqual({ width: 640, height: 480 });

    const dimsStandard = calculateOutputDimensions(800, 600, 'standard');
    expect(dimsStandard).toEqual({ width: 800, height: 600 });
  });
});

describe('generateFilename', () => {
  it('generates a filename matching the awwcam-YYYY-MM-DD-HH-mm-ss.jpg pattern', () => {
    const filename = generateFilename();
    expect(filename).toMatch(/^awwcam-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.jpg$/);
    expect(filename.startsWith('awwcam-')).toBe(true);
    expect(filename.endsWith('.jpg')).toBe(true);
  });
});
