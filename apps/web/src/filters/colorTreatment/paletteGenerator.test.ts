import { describe, it, expect } from 'vitest';
import {
  oklchToRgbNormalized,
  oklchToHex,
  hexToOklch,
  parseAnyColor,
  DYNAMIC_COLOR_FAMILIES,
  ALL_DYNAMIC_SWATCHES,
  HEX_TO_SWATCH_MAP,
  findClosestFamily,
  searchDynamicColors,
  generateColorRelationships,
} from './paletteGenerator';

describe('paletteGenerator OKLCH & Dynamic Spectrum System', () => {
  describe('OKLCH <-> sRGB conversions and Gamut Handling', () => {
    it('accurately converts pure black (L=0) and pure white (L=1)', () => {
      expect(oklchToHex(0, 0, 0)).toBe('#000000');
      expect(oklchToHex(1, 0, 0)).toBe('#FFFFFF');
    });

    it('clamps or maps high out-of-gamut chroma values safely into [0, 1] sRGB without throwing', () => {
      // Extremely high chroma value C = 0.5 (way out of sRGB)
      const hex = oklchToHex(0.6, 0.5, 140);
      expect(hex).toMatch(/^#[0-9A-F]{6}$/);

      const [r, g, b] = oklchToRgbNormalized(0.6, 0.5, 140);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    });

    it('round-trips neutral grays accurately', () => {
      const grayOklch = hexToOklch('#808080');
      expect(grayOklch.l).toBeGreaterThan(0.5);
      expect(grayOklch.l).toBeLessThan(0.7);
      expect(grayOklch.c).toBeCloseTo(0, 1);
    });
  });

  describe('Spectrum Coverage & Color Families (Requirement 1 & 2)', () => {
    it('covers all 28 requested chromatic spectral hues', () => {
      const chromaticRequired = [
        'red', 'crimson', 'scarlet', 'coral', 'orange', 'amber', 'gold', 'yellow',
        'lime', 'chartreuse', 'green', 'emerald', 'mint', 'teal', 'turquoise', 'cyan',
        'sky-blue', 'azure', 'blue', 'cobalt', 'indigo', 'violet', 'purple', 'lavender',
        'magenta', 'fuchsia', 'rose', 'pink'
      ];

      const familyIds = DYNAMIC_COLOR_FAMILIES.map((f) => f.id);
      for (const req of chromaticRequired) {
        expect(familyIds).toContain(req);
      }
    });

    it('covers all 10 requested neutral and earth families', () => {
      const neutralRequired = [
        'warm-neutrals', 'cool-neutrals', 'earth-tones', 'sand', 'beige',
        'cream', 'taupe', 'brown', 'charcoal', 'grayscale'
      ];

      const familyIds = DYNAMIC_COLOR_FAMILIES.map((f) => f.id);
      for (const req of neutralRequired) {
        expect(familyIds).toContain(req);
      }
    });

    it('generates hundreds of distinct swatches without duplicate hex values within a family', () => {
      expect(ALL_DYNAMIC_SWATCHES.length).toBeGreaterThan(300);

      // Verify each family has at least 7 distinct tonal steps
      for (const fam of DYNAMIC_COLOR_FAMILIES) {
        expect(fam.swatches.length).toBeGreaterThanOrEqual(7);
        const hexSet = new Set(fam.swatches.map((s) => s.hex));
        expect(hexSet.size).toBe(fam.swatches.length);
      }
    });

    it('provides full depth of variety for blue family as requested', () => {
      const blueFam = DYNAMIC_COLOR_FAMILIES.find((f) => f.id === 'blue');
      expect(blueFam).toBeDefined();

      const labels = blueFam!.swatches.map((s) => s.toneLabel.toLowerCase());
      expect(labels.some((l) => l.includes('pale blue'))).toBe(true);
      expect(labels.some((l) => l.includes('powder blue'))).toBe(true);
      expect(labels.some((l) => l.includes('soft blue'))).toBe(true);
      expect(labels.some((l) => l.includes('sky blue'))).toBe(true);
      expect(labels.some((l) => l.includes('azure'))).toBe(true);
      expect(labels.some((l) => l.includes('royal blue'))).toBe(true);
      expect(labels.some((l) => l.includes('cobalt'))).toBe(true);
      expect(labels.some((l) => l.includes('navy'))).toBe(true);
      expect(labels.some((l) => l.includes('midnight blue'))).toBe(true);
    });

    it('includes classic Awwcam reference colors #829CB8 and #D97706', () => {
      expect(HEX_TO_SWATCH_MAP.has('#829CB8')).toBe(true);
      expect(HEX_TO_SWATCH_MAP.has('#D97706')).toBe(true);
    });
  });

  describe('Universal Color Search / Direct Input Parser (Requirement 5)', () => {
    it('parses 6-digit and 3-digit HEX inputs', () => {
      const parsed1 = parseAnyColor('#FF5733');
      expect(parsed1?.hex).toBe('#FF5733');
      expect(parsed1?.rgb255).toEqual({ r: 255, g: 87, b: 51 });

      const parsed2 = parseAnyColor('4C78A8');
      expect(parsed2?.hex).toBe('#4C78A8');

      const parsed3 = parseAnyColor('#B5D7C8');
      expect(parsed3?.hex).toBe('#B5D7C8');

      const parsed4 = parseAnyColor('fff');
      expect(parsed4?.hex).toBe('#FFFFFF');
    });

    it('parses RGB input strings', () => {
      const parsed = parseAnyColor('rgb(255, 87, 51)');
      expect(parsed?.hex).toBe('#FF5733');

      const parsedPlain = parseAnyColor('76, 120, 168');
      expect(parsedPlain?.hex).toBe('#4C78A8');
    });

    it('parses HSL input strings', () => {
      const parsed = parseAnyColor('hsl(11, 100%, 60%)');
      expect(parsed?.hex).toBe('#FF5833');

      const parsedPure = parseAnyColor('hsl(0, 100%, 50%)');
      expect(parsedPure?.hex).toBe('#FF0000');
    });

    it('returns null on invalid input without crashing', () => {
      expect(parseAnyColor('')).toBeNull();
      expect(parseAnyColor('not-a-color')).toBeNull();
      expect(parseAnyColor('#12345')).toBeNull();
    });
  });

  describe('Family Matching & Dynamic Search', () => {
    it('finds closest family for given color', () => {
      const famBlue = findClosestFamily('#829CB8');
      expect(['blue', 'cool-neutrals', 'sky-blue']).toContain(famBlue.id);

      const famAmber = findClosestFamily('#D97706');
      expect(['amber', 'orange', 'gold']).toContain(famAmber.id);
    });

    it('searches colors by keyword or hex query', () => {
      const results = searchDynamicColors('blue');
      expect(results.length).toBeGreaterThan(0);

      const resultsHex = searchDynamicColors('#FF5733');
      expect(resultsHex.length).toBeGreaterThan(0);
    });
  });

  describe('Automatic Color Relationships Generator (Duotone Harmonies)', () => {
    it('generates complementary, analogous, triadic, and split-complementary pairs', () => {
      const pairs = generateColorRelationships('#0B1B33'); // Prussian blue
      expect(pairs.length).toBeGreaterThanOrEqual(12);

      const types = pairs.map((p) => p.type);
      expect(types).toContain('complementary');
      expect(types).toContain('analogous');
      expect(types).toContain('triadic');
      expect(types).toContain('split-complementary');

      // Every pair contains valid uppercase 6-digit hex codes
      pairs.forEach((pair) => {
        expect(pair.shadow).toMatch(/^#[0-9A-F]{6}$/);
        expect(pair.highlight).toMatch(/^#[0-9A-F]{6}$/);
      });
    });

    it('generates rich relationships even when base color is near-neutral/grayscale', () => {
      const pairs = generateColorRelationships('#111111');
      expect(pairs.length).toBeGreaterThanOrEqual(12);

      pairs.forEach((pair) => {
        expect(pair.shadow).toMatch(/^#[0-9A-F]{6}$/);
        expect(pair.highlight).toMatch(/^#[0-9A-F]{6}$/);
      });
    });
  });
});
