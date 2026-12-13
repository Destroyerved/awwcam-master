import { describe, it, expect } from 'vitest';
import { computeHistogramFromRgba } from './histogram';

describe('histogram', () => {
  it('computes accurate RGB and Rec.709 luminance bins and clipping stats', () => {
    // 4 pixels: pure black, pure white, pure red, mid-gray
    const data = new Uint8ClampedArray([
      0, 0, 0, 255,
      255, 255, 255, 255,
      255, 0, 0, 255,
      128, 128, 128, 255,
    ]);

    const hist = computeHistogramFromRgba(data);
    expect(hist.totalPixels).toBe(4);
    expect(hist.r[0]).toBe(1);
    expect(hist.r[255]).toBe(2);
    expect(hist.g[0]).toBe(2);
    expect(hist.b[255]).toBe(1);
    expect(hist.luma[0]).toBe(1);
    expect(hist.luma[255]).toBe(1);
    expect(hist.clippedShadowsPct).toBe(25);
    expect(hist.clippedHighlightsPct).toBe(25);
  });
});
