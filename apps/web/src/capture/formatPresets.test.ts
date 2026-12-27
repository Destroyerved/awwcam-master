import { describe, it, expect } from 'vitest';
import {
  FORMAT_PRESETS,
  FORMAT_CATEGORIES,
  getFormatPreset,
  validateCustomDimensions,
  formatForScreen,
  formatNumericRatio,
} from './formatPresets';

describe('formatPresets - Photographic and Cinema Collection', () => {
  it('contains all required format presets across all categories', () => {
    const ids = FORMAT_PRESETS.map((p) => p.id);

    // PHOTO
    expect(ids).toContain('1:1');
    expect(ids).toContain('4:3');
    expect(ids).toContain('5:4');
    expect(ids).toContain('3:2');
    expect(ids).toContain('16:9');

    // PORTRAIT
    expect(ids).toContain('3:4');
    expect(ids).toContain('2:3');
    expect(ids).toContain('4:5');
    expect(ids).toContain('9:16');

    // CLASSIC CINEMA
    expect(ids).toContain('1.33:1');
    expect(ids).toContain('1.37:1');
    expect(ids).toContain('1.66:1');
    expect(ids).toContain('1.85:1');
    expect(ids).toContain('2:1');

    // IMAX
    expect(ids).toContain('1.43:1');
    expect(ids).toContain('1.90:1');

    // WIDE CINEMA
    expect(ids).toContain('2.20:1');
    expect(ids).toContain('2.35:1');
    expect(ids).toContain('2.39:1');
    expect(ids).toContain('2.55:1');
    expect(ids).toContain('2.76:1');
    expect(ids).toContain('3:1');

    // OTHER
    expect(ids).toContain('original');
    expect(ids).toContain('custom');
  });

  it('groups presets into the 6 designated categories', () => {
    const categoryIds = FORMAT_CATEGORIES.map((c) => c.id);
    expect(categoryIds).toEqual([
      'photo',
      'portrait',
      'classic_cinema',
      'imax',
      'wide_cinema',
      'other',
    ]);
  });

  it('accurately defines IMAX 1.43:1 and 1.90:1 as framing presets only without claiming camera capture', () => {
    const imaxFull = getFormatPreset('1.43:1');
    const imaxDig = getFormatPreset('1.90:1');

    expect(imaxFull).toBeDefined();
    expect(imaxFull?.name).toBe('IMAX Full Frame');
    expect(imaxFull?.subtitle).toBe('Framing preset only');
    expect(imaxFull?.numericRatio).toBe(1.43);

    expect(imaxDig).toBeDefined();
    expect(imaxDig?.name).toBe('IMAX Digital');
    expect(imaxDig?.subtitle).toBe('Framing preset only');
    expect(imaxDig?.numericRatio).toBe(1.90);
  });

  describe('validateCustomDimensions', () => {
    it('validates common custom dimensions and calculates resulting ratio immediately', () => {
      // 1000 x 700 -> 1.43:1
      const res1 = validateCustomDimensions(1000, 700);
      expect(res1.valid).toBe(true);
      expect(res1.numericRatio).toBeCloseTo(1000 / 700, 3);
      expect(res1.formattedRatio).toBe('1.43:1');

      // 1200 x 800 -> 3:2
      const res2 = validateCustomDimensions(1200, 800);
      expect(res2.valid).toBe(true);
      expect(res2.numericRatio).toBeCloseTo(1.5, 3);
      expect(res2.formattedRatio).toBe('3:2');

      // 1920 x 1080 -> 16:9
      const res3 = validateCustomDimensions(1920, 1080);
      expect(res3.valid).toBe(true);
      expect(res3.numericRatio).toBeCloseTo(16 / 9, 3);
      expect(res3.formattedRatio).toBe('16:9');
    });

    it('rejects zero and negative dimensions', () => {
      expect(validateCustomDimensions(0, 1080).valid).toBe(false);
      expect(validateCustomDimensions(1920, 0).valid).toBe(false);
      expect(validateCustomDimensions(-100, 500).valid).toBe(false);
      expect(validateCustomDimensions(1920, -200).valid).toBe(false);
    });

    it('rejects dimensions below minimum (10px)', () => {
      const res = validateCustomDimensions(5, 500);
      expect(res.valid).toBe(false);
      expect(res.error).toContain('Minimum dimension');
    });

    it('rejects excessively large dimensions (> 8000px)', () => {
      const res = validateCustomDimensions(10000, 5000);
      expect(res.valid).toBe(false);
      expect(res.error).toContain('Maximum dimension');
    });

    it('rejects NaN or non-number inputs', () => {
      expect(validateCustomDimensions(NaN, 1080).valid).toBe(false);
      expect(validateCustomDimensions(1920, NaN).valid).toBe(false);
    });
  });

  describe('formatNumericRatio', () => {
    it('formats 1.0 as 1:1', () => {
      expect(formatNumericRatio(1.0)).toBe('1:1');
    });

    it('formats 4/3 as 4:3', () => {
      expect(formatNumericRatio(4 / 3)).toBe('4:3');
    });

    it('formats 16/9 as 16:9', () => {
      expect(formatNumericRatio(16 / 9)).toBe('16:9');
    });

    it('formats 2.39 as 2.39:1', () => {
      expect(formatNumericRatio(2.39)).toBe('2.39:1');
    });

    it('formats 2.76 as 2.76:1', () => {
      expect(formatNumericRatio(2.76)).toBe('2.76:1');
    });
  });
});

describe('formatForScreen', () => {
  const upright = { width: 390, height: 844 };
  const onItsSide = { width: 844, height: 390 };

  it('stands a format up on an upright phone and lays it down again', () => {
    expect(formatForScreen('4:3', upright)).toBe('3:4');
    expect(formatForScreen('3:2', upright)).toBe('2:3');
    expect(formatForScreen('16:9', upright)).toBe('9:16');
    expect(formatForScreen('3:4', onItsSide)).toBe('4:3');
    expect(formatForScreen('9:16', onItsSide)).toBe('16:9');
  });

  it('leaves formats alone that already fit or have only one shape', () => {
    expect(formatForScreen('3:4', upright)).toBe('3:4');
    expect(formatForScreen('1:1', upright)).toBe('1:1');
    expect(formatForScreen('2.39:1', upright)).toBe('2.39:1');
    expect(formatForScreen('original', onItsSide)).toBe('original');
  });
});
