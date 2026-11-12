import { describe, it, expect } from 'vitest';
import {
  calculateLuminance,
  remapLevels,
  applyContrast,
  computeMonochromeColor,
  computeDuotoneMidpointFactor,
  computeDuotoneColor,
  migrateLegacyTintToColorTreatment,
  hsvToHex,
  hexToHsv,
  normalizeHex,
  isValidHex,
  generateHueTonalPalette,
} from './colorTreatmentMath';

describe('Color Treatment Mathematical Models', () => {
  describe('calculateLuminance (Rec.709)', () => {
    it('computes correct Rec.709 luminance', () => {
      expect(calculateLuminance(1, 1, 1)).toBeCloseTo(1.0);
      expect(calculateLuminance(0, 0, 0)).toBeCloseTo(0.0);
      expect(calculateLuminance(1, 0, 0)).toBeCloseTo(0.2126);
      expect(calculateLuminance(0, 1, 0)).toBeCloseTo(0.7152);
      expect(calculateLuminance(0, 0, 1)).toBeCloseTo(0.0722);
    });
  });

  describe('remapLevels', () => {
    it('leaves values untouched with default blackPoint=0 and whitePoint=1', () => {
      expect(remapLevels(0.5, 0.0, 1.0)).toBeCloseTo(0.5);
    });

    it('clips and scales correctly when blackPoint and whitePoint are adjusted', () => {
      expect(remapLevels(0.1, 0.1, 0.9)).toBeCloseTo(0.0);
      expect(remapLevels(0.9, 0.1, 0.9)).toBeCloseTo(1.0);
      expect(remapLevels(0.5, 0.1, 0.9)).toBeCloseTo(0.5);
      expect(remapLevels(0.05, 0.1, 0.9)).toBe(0.0); // clamped
      expect(remapLevels(0.95, 0.1, 0.9)).toBe(1.0); // clamped
    });
  });

  describe('applyContrast', () => {
    it('pivots contrast strictly around 0.5', () => {
      expect(applyContrast(0.5, 1.5)).toBeCloseTo(0.5);
      expect(applyContrast(0.5, 0.8)).toBeCloseTo(0.5);
      expect(applyContrast(0.0, 1.2)).toBe(0.0);
      expect(applyContrast(1.0, 1.2)).toBe(1.0);
    });

    it('expands dynamic range when contrast > 1', () => {
      expect(applyContrast(0.75, 1.5)).toBeGreaterThan(0.75);
      expect(applyContrast(0.25, 1.5)).toBeLessThan(0.25);
    });
  });

  describe('computeMonochromeColor', () => {
    it('produces neutral grayscale when no tint color is selected', () => {
      const rgb: [number, number, number] = [0.8, 0.4, 0.2];
      const result = computeMonochromeColor(rgb, {
        color: '',
        strength: 1.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      const expectedL = calculateLuminance(0.8, 0.4, 0.2);
      expect(result[0]).toBeCloseTo(expectedL);
      expect(result[1]).toBeCloseTo(expectedL);
      expect(result[2]).toBeCloseTo(expectedL);
    });

    it('produces neutral grayscale when strength is 0 regardless of color', () => {
      const rgb: [number, number, number] = [0.5, 0.5, 0.5];
      const result = computeMonochromeColor(rgb, {
        color: '#FF0000',
        strength: 0.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      expect(result[0]).toBeCloseTo(0.5);
      expect(result[1]).toBeCloseTo(0.5);
      expect(result[2]).toBeCloseTo(0.5);
    });

    it('preserves black in deep shadows and white in peak highlights', () => {
      const black: [number, number, number] = [0, 0, 0];
      const white: [number, number, number] = [1, 1, 1];

      const blackResult = computeMonochromeColor(black, {
        color: '#E4D2A8', // Amber tint
        strength: 1.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      const whiteResult = computeMonochromeColor(white, {
        color: '#E4D2A8',
        strength: 1.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      expect(blackResult[0]).toBeCloseTo(0.0);
      expect(blackResult[1]).toBeCloseTo(0.0);
      expect(blackResult[2]).toBeCloseTo(0.0);

      expect(whiteResult[0]).toBeCloseTo(1.0);
      expect(whiteResult[1]).toBeCloseTo(1.0);
      expect(whiteResult[2]).toBeCloseTo(1.0);
    });

    it('tints midtones with the chosen color', () => {
      const midtoneGray: [number, number, number] = [0.5, 0.5, 0.5];
      const result = computeMonochromeColor(midtoneGray, {
        color: '#00FFFF', // Cyan
        strength: 1.0,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      // At L = 0.5, formula returns exact tint color
      expect(result[0]).toBeCloseTo(0.0);
      expect(result[1]).toBeCloseTo(1.0);
      expect(result[2]).toBeCloseTo(1.0);
    });
  });

  describe('computeDuotoneMidpointFactor', () => {
    it('returns exactly 0.5 when luminance equals midpoint', () => {
      expect(computeDuotoneMidpointFactor(0.5, 0.5)).toBeCloseTo(0.5);
      expect(computeDuotoneMidpointFactor(0.3, 0.3)).toBeCloseTo(0.5);
      expect(computeDuotoneMidpointFactor(0.75, 0.75)).toBeCloseTo(0.5);
    });

    it('shifts tone curve correctly when midpoint is adjusted', () => {
      // Lower midpoint (e.g. 0.25) pushes 0.5 luminance into highlight territory (factor > 0.5)
      const lowMidFactor = computeDuotoneMidpointFactor(0.5, 0.25);
      expect(lowMidFactor).toBeGreaterThan(0.5);

      // Higher midpoint (e.g. 0.75) keeps 0.5 luminance in shadow territory (factor < 0.5)
      const highMidFactor = computeDuotoneMidpointFactor(0.5, 0.75);
      expect(highMidFactor).toBeLessThan(0.5);
    });

    it('bounds to 0.0 and 1.0 at extremes', () => {
      expect(computeDuotoneMidpointFactor(0.0, 0.5)).toBe(0.0);
      expect(computeDuotoneMidpointFactor(1.0, 0.5)).toBe(1.0);
    });
  });

  describe('computeDuotoneColor', () => {
    it('maps deep shadows to shadowColor and highlights to highlightColor', () => {
      const shadowColor = '#1A1829';
      const highlightColor = '#F4E8D0';

      const black: [number, number, number] = [0, 0, 0];
      const white: [number, number, number] = [1, 1, 1];

      const shadowResult = computeDuotoneColor(black, {
        shadowColor,
        highlightColor,
        strength: 1.0,
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      const highlightResult = computeDuotoneColor(white, {
        shadowColor,
        highlightColor,
        strength: 1.0,
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      // Shadow matches #1A1829 = [26/255, 24/255, 41/255]
      expect(shadowResult[0]).toBeCloseTo(26 / 255);
      expect(shadowResult[1]).toBeCloseTo(24 / 255);
      expect(shadowResult[2]).toBeCloseTo(41 / 255);

      // Highlight matches #F4E8D0 = [244/255, 232/255, 208/255]
      expect(highlightResult[0]).toBeCloseTo(244 / 255);
      expect(highlightResult[1]).toBeCloseTo(232 / 255);
      expect(highlightResult[2]).toBeCloseTo(208 / 255);
    });

    it('blends smoothly with input color according to strength', () => {
      const original: [number, number, number] = [0.8, 0.2, 0.1];
      const resultHalf = computeDuotoneColor(original, {
        shadowColor: '#000000',
        highlightColor: '#FFFFFF',
        strength: 0.5,
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      const resultZero = computeDuotoneColor(original, {
        shadowColor: '#000000',
        highlightColor: '#FFFFFF',
        strength: 0.0,
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      });

      expect(resultZero[0]).toBeCloseTo(original[0]);
      expect(resultZero[1]).toBeCloseTo(original[1]);
      expect(resultZero[2]).toBeCloseTo(original[2]);

      expect(resultHalf[0]).not.toEqual(original[0]);
    });
  });

  describe('migrateLegacyTintToColorTreatment', () => {
    it('migrates neutral to neutral monochrome', () => {
      const result = migrateLegacyTintToColorTreatment('neutral');
      expect(result.type).toBe('monochrome');
      expect(result.monochrome?.color).toBe('');
      expect(result.monochrome?.strength).toBe(0.0);
    });

    it('migrates named presets from TINT_REGISTRY into editable duotone settings', () => {
      const sepia = migrateLegacyTintToColorTreatment('sepia', 0.85);
      expect(sepia.type).toBe('duotone');
      expect(sepia.duotone?.shadowColor).toBe('#2B1B0E');
      expect(sepia.duotone?.highlightColor).toBe('#E4D2A8');
      expect(sepia.duotone?.strength).toBeCloseTo(0.85);
      expect(sepia.duotone?.midpoint).toBe(0.5);

      const cyanotype = migrateLegacyTintToColorTreatment('cyanotype', 1.0);
      expect(cyanotype.type).toBe('duotone');
      expect(cyanotype.duotone?.shadowColor).toBe('#0B1B33');
      expect(cyanotype.duotone?.highlightColor).toBe('#C9DCEF');
    });

    it('returns none for unknown identifiers', () => {
      const result = migrateLegacyTintToColorTreatment('non-existent-filter-id');
      expect(result.type).toBe('none');
    });
  });

  describe('HSV / RGB / HEX conversions', () => {
    it('converts between HSV, RGB, and HEX correctly', () => {
      // Pure red: Hue 0, Sat 1, Val 1 -> #FF0000
      expect(hsvToHex(0, 1, 1)).toBe('#FF0000');
      const redHsv = hexToHsv('#FF0000');
      expect(redHsv.hue).toBe(0);
      expect(redHsv.saturation).toBeCloseTo(1.0);
      expect(redHsv.value).toBeCloseTo(1.0);

      // Example color #829CB8
      const hsv = hexToHsv('#829CB8');
      expect(hsv.hue).toBeGreaterThan(200);
      expect(hsv.hue).toBeLessThan(220);
      const hexBack = hsvToHex(hsv.hue, hsv.saturation, hsv.value);
      // Normalized round trip should match exactly
      expect(hexBack.toUpperCase()).toBe('#829CB8');
    });
  });

  describe('normalizeHex & isValidHex', () => {
    it('normalizes accepted hex values (#FFFFFF, #000000, #829CB8, #E5B77A, 3-digit shorthand)', () => {
      expect(normalizeHex('#FFFFFF')).toBe('#FFFFFF');
      expect(normalizeHex('#000000')).toBe('#000000');
      expect(normalizeHex('#829CB8')).toBe('#829CB8');
      expect(normalizeHex('#E5B77A')).toBe('#E5B77A');
      expect(normalizeHex('ffffff')).toBe('#FFFFFF');
      expect(normalizeHex('fff')).toBe('#FFFFFF');
      expect(normalizeHex('#abc')).toBe('#AABBCC');
    });

    it('gracefully handles invalid values without breaking or throwing', () => {
      expect(normalizeHex('')).toBeNull();
      expect(normalizeHex('invalid')).toBeNull();
      expect(normalizeHex('#GGGGGG')).toBeNull();
      expect(normalizeHex('#12345')).toBeNull();
      expect(isValidHex('#829CB8')).toBe(true);
      expect(isValidHex('xyz')).toBe(false);
    });
  });

  describe('generateHueTonalPalette', () => {
    it('generates an unlabeled field of color swatches varying in saturation and value', () => {
      const palette = generateHueTonalPalette(210);
      expect(palette.length).toBeGreaterThanOrEqual(8);
      // All swatches should be valid hex strings
      palette.forEach((hex) => {
        expect(isValidHex(hex)).toBe(true);
      });
      // Diverse values
      const uniqueSwatches = new Set(palette);
      expect(uniqueSwatches.size).toBe(palette.length);
    });
  });
});
