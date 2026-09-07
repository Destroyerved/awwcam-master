import { describe, it, expect } from 'vitest';
import { calculateCappedDimensions } from './resolution';

describe('calculateCappedDimensions', () => {
  it('returns 0x0 for non-positive dimensions', () => {
    expect(calculateCappedDimensions(0, 0)).toEqual({ width: 0, height: 0 });
    expect(calculateCappedDimensions(-100, 100)).toEqual({ width: 0, height: 0 });
  });

  it('keeps dimensions unchanged when within maxEdge cap (1280px)', () => {
    expect(calculateCappedDimensions(800, 600, 1280)).toEqual({ width: 800, height: 600 });
    expect(calculateCappedDimensions(1280, 720, 1280)).toEqual({ width: 1280, height: 720 });
    expect(calculateCappedDimensions(1080, 1080, 1280)).toEqual({ width: 1080, height: 1080 });
  });

  it('caps landscape 1080p (1920x1080) to 1280x720', () => {
    const result = calculateCappedDimensions(1920, 1080, 1280);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(720);
  });

  it('caps portrait 1080p (1080x1920) to 720x1280', () => {
    const result = calculateCappedDimensions(1080, 1920, 1280);
    expect(result.width).toBe(720);
    expect(result.height).toBe(1280);
  });

  it('caps 4K (3840x2160) preserving 16:9 ratio', () => {
    const result = calculateCappedDimensions(3840, 2160, 1280);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(720);
  });

  it('caps square 2048x2048 to 1280x1280', () => {
    const result = calculateCappedDimensions(2048, 2048, 1280);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(1280);
  });
});
