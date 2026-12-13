import { describe, it, expect } from 'vitest';
import {
  PREVIEW_THUMBNAIL_WIDTH,
  PREVIEW_THUMBNAIL_HEIGHT,
  getFilterPreviewUrl,
  applyAwwcamFilterProcessing,
} from './filterPreviewEngine';
import { getFilterById } from '../../filters/registry';

describe('Filter Preview Engine', () => {
  it('1. Constants: enforces 72x48 landscape (3:2) thumbnail dimensions', () => {
    expect(PREVIEW_THUMBNAIL_WIDTH).toBe(72);
    expect(PREVIEW_THUMBNAIL_HEIGHT).toBe(48);
  });

  it('2. applyAwwcamFilterProcessing: transforms raw RGB pixels into monochrome tone curve', () => {
    // 2x2 mock ImageData with varying pixel colors
    const width = 2;
    const height = 2;
    const data = new Uint8ClampedArray([
      // Pixel 0: Midtone gray
      128, 128, 128, 255,
      // Pixel 1: Deep shadow
      25, 25, 25, 255,
      // Pixel 2: Bright highlight
      240, 240, 240, 255,
      // Pixel 3: Saturated red (Rec.709 lum ~ 0.2126 * 255 = 54)
      255, 0, 0, 255,
    ]);

    const mockImageData = {
      data,
      width,
      height,
      colorSpace: 'srgb',
    } as unknown as ImageData;

    const classicFilter = getFilterById('classic');
    applyAwwcamFilterProcessing(mockImageData, classicFilter, width, height);

    // After processing, each pixel R, G, B must be equal (monochrome output)
    for (let p = 0; p < 4; p++) {
      const r = data[p * 4];
      const g = data[p * 4 + 1];
      const b = data[p * 4 + 2];
      const a = data[p * 4 + 3];

      expect(r).toBe(g);
      expect(g).toBe(b);
      expect(a).toBe(255);
    }
  });

  it('3. High contrast vs Soft mono: produces distinctly differentiated tonal distributions', () => {
    const width = 1;
    const height = 1;

    // Dark pixel (lum ~ 0.2)
    const shadowPixel1 = new Uint8ClampedArray([50, 50, 50, 255]);
    const imgShadow1 = { data: shadowPixel1, width, height } as unknown as ImageData;

    const shadowPixel2 = new Uint8ClampedArray([50, 50, 50, 255]);
    const imgShadow2 = { data: shadowPixel2, width, height } as unknown as ImageData;

    const highContrast = getFilterById('high-contrast');
    const softMono = getFilterById('soft-mono');

    applyAwwcamFilterProcessing(imgShadow1, highContrast, width, height);
    applyAwwcamFilterProcessing(imgShadow2, softMono, width, height);

    // Soft Mono lifts shadows (blackPoint: 0.08, contrast: 0.85)
    // High Contrast crushes shadows (blackPoint: 0.0, contrast: 1.6)
    expect(shadowPixel2[0]).toBeGreaterThan(shadowPixel1[0]);
  });

  it('4. getFilterPreviewUrl: returns valid cached data URLs for all 7 authentic presets', () => {
    const expectedPresetIds = [
      'classic',
      'soft-mono',
      'noir',
      'silver',
      'high-contrast',
      'faded',
      'deep-black',
    ];

    expectedPresetIds.forEach((id) => {
      const url1 = getFilterPreviewUrl(id);
      expect(url1).toBeTruthy();
      expect(url1).toMatch(/^data:image\/(jpeg|svg\+xml)/);

      // Verify in-memory caching: subsequent calls return identical cached string
      const url2 = getFilterPreviewUrl(id);
      expect(url2).toBe(url1);
    });
  });

  it('5. Safe fallback: unknown filter ID safely returns fallback preview without error', () => {
    const fallbackUrl = getFilterPreviewUrl('unknown-bogus-preset');
    expect(fallbackUrl).toBeTruthy();
    expect(fallbackUrl).toMatch(/^data:image\/(jpeg|svg\+xml)/);
  });
});
