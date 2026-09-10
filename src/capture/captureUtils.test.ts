import { describe, it, expect } from 'vitest';
import { computeCropRect, generateFilename, aspectRatioToNumeric } from './captureUtils';

describe('aspectRatioToNumeric', () => {
  it('converts 1:1 to 1.0', () => {
    expect(aspectRatioToNumeric('1:1')).toBe(1.0);
  });

  it('converts 4:3 to ~1.333', () => {
    expect(aspectRatioToNumeric('4:3')).toBeCloseTo(4 / 3, 5);
  });

  it('converts 3:2 to 1.5', () => {
    expect(aspectRatioToNumeric('3:2')).toBe(1.5);
  });

  it('converts 16:9 to ~1.778', () => {
    expect(aspectRatioToNumeric('16:9')).toBeCloseTo(16 / 9, 5);
  });

  it('converts 3:7 to ~0.42857', () => {
    expect(aspectRatioToNumeric('3:7')).toBeCloseTo(3 / 7, 5);
  });

  it('converts 9:21 to ~0.42857', () => {
    expect(aspectRatioToNumeric('9:21')).toBeCloseTo(9 / 21, 5);
  });
});

describe('computeCropRect', () => {
  it('returns zero rect for zero dimensions', () => {
    expect(computeCropRect(0, 0, '4:3')).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
    expect(computeCropRect(-10, 100, '1:1')).toEqual({ sx: 0, sy: 0, sw: 0, sh: 0 });
  });

  it('crops 1920x1080 to 4:3 (pillarbox)', () => {
    // 1920x1080 is 16:9, target 4:3 → crop width
    const rect = computeCropRect(1920, 1080, '4:3');
    expect(rect.sh).toBe(1080);
    expect(rect.sw).toBe(Math.round(1080 * (4 / 3))); // 1440
    expect(rect.sx).toBe(Math.round((1920 - rect.sw) / 2)); // 240
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 1:1 (pillarbox)', () => {
    const rect = computeCropRect(1920, 1080, '1:1');
    expect(rect.sw).toBe(1080);
    expect(rect.sh).toBe(1080);
    expect(rect.sx).toBe(Math.round((1920 - 1080) / 2)); // 420
    expect(rect.sy).toBe(0);
  });

  it('crops 1920x1080 to 16:9 (no crop needed)', () => {
    const rect = computeCropRect(1920, 1080, '16:9');
    // Source is already 16:9, crop should be full frame or near-full
    expect(rect.sw).toBeLessThanOrEqual(1920);
    expect(rect.sh).toBeLessThanOrEqual(1080);
    // Center-aligned
    expect(rect.sx + rect.sw / 2).toBeCloseTo(960, 0);
    expect(rect.sy + rect.sh / 2).toBeCloseTo(540, 0);
  });

  it('crops 1080x1920 (portrait) to 3:2 (letterbox)', () => {
    // 1080x1920 is 9:16 (0.5625), target 3:2 (1.5) → crop height
    const rect = computeCropRect(1080, 1920, '3:2');
    expect(rect.sw).toBe(1080);
    expect(rect.sh).toBe(Math.round(1080 / 1.5)); // 720
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(Math.round((1920 - rect.sh) / 2)); // 600
  });

  it('handles exact aspect ratio match', () => {
    // 4:3 source → 4:3 target
    const rect = computeCropRect(1600, 1200, '4:3');
    expect(rect.sw).toBe(1600);
    expect(rect.sh).toBe(1200);
    expect(rect.sx).toBe(0);
    expect(rect.sy).toBe(0);
  });

  it('handles very large dimensions without error', () => {
    const rect = computeCropRect(7680, 4320, '1:1');
    expect(rect.sw).toBe(4320);
    expect(rect.sh).toBe(4320);
    expect(rect.sx).toBe(Math.round((7680 - 4320) / 2));
    expect(rect.sy).toBe(0);
  });
});

describe('generateFilename', () => {
  it('generates a filename matching the mono-YYYY-MM-DD-HH-mm-ss.jpg pattern', () => {
    const filename = generateFilename();
    expect(filename).toMatch(/^mono-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.jpg$/);
  });

  it('starts with mono-', () => {
    expect(generateFilename().startsWith('mono-')).toBe(true);
  });

  it('ends with .jpg', () => {
    expect(generateFilename().endsWith('.jpg')).toBe(true);
  });
});

