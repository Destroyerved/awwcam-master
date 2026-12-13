import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FILM_CATEGORIES,
  FILM_PROCESSING_STAGES,
  FILM_PROFILE_CATALOG,
  FILM_PROFILES,
  FilmProfileSchema,
  validateFilmProfileCatalog,
  getFilmProfileById,
  findFilmProfileById,
  getFilmProfilesByCategory,
  getFilmProfilesByEngineGroup,
  getFilmProfileByCode,
} from './index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const schemaPath = resolve(__dirname, '../schema/film-profile.schema.json');
const profilesJsonPath = resolve(__dirname, '../data/profiles.json');

describe('@awwcam/film-profiles catalog & schema', () => {
  it('validates the full catalog of 18 curated profiles with Zod', () => {
    const raw = JSON.parse(readFileSync(profilesJsonPath, 'utf8')) as unknown;
    const parsed = validateFilmProfileCatalog(raw);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.profiles).toHaveLength(18);
    expect(FILM_PROFILE_CATALOG.profiles).toHaveLength(18);
    expect(FILM_PROFILES).toHaveLength(18);
  });

  it('keeps JSON Schema draft-07 synchronized with schema.ts and validates profiles.json', () => {
    const jsonSchema = JSON.parse(readFileSync(schemaPath, 'utf8')) as {
      $schema: string;
      required: string[];
      definitions: Record<string, any>;
    };
    const rawCatalog = JSON.parse(readFileSync(profilesJsonPath, 'utf8')) as unknown;

    expect(jsonSchema.$schema).toBe('http://json-schema.org/draft-07/schema#');
    expect(jsonSchema.required).toEqual(['schemaVersion', 'profiles']);
    expect(jsonSchema.definitions.FilmCategory.enum).toEqual([...FILM_CATEGORIES]);
    expect(jsonSchema.definitions.FilmProcessingStage.enum).toEqual([...FILM_PROCESSING_STAGES]);

    const zodKeys = Object.keys(FilmProfileSchema.shape).sort();
    const jsonSchemaKeys = Object.keys(jsonSchema.definitions.FilmProfile.properties).sort();
    const jsonSchemaRequired = [...jsonSchema.definitions.FilmProfile.required].sort();

    expect(jsonSchemaKeys).toEqual(zodKeys);
    expect(jsonSchemaRequired).toEqual(zodKeys);

    const resolveSchemaNode = (node: any): any => {
      if (node.$ref && typeof node.$ref === 'string' && node.$ref.startsWith('#/definitions/')) {
        const defName = node.$ref.replace('#/definitions/', '');
        return jsonSchema.definitions[defName];
      }
      return node;
    };

    const assertMatchesJsonSchema = (value: unknown, rawNode: any, path: string): void => {
      const node = resolveSchemaNode(rawNode);
      if (node.enum) {
        expect(node.enum, `${path} enum`).toContain(value);
      }
      if (node.type) {
        const allowedTypes = Array.isArray(node.type) ? node.type : [node.type];
        const actualType =
          value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
        const matchesType = allowedTypes.some((t: string) =>
          t === 'integer' ? typeof value === 'number' && Number.isInteger(value) : t === actualType
        );
        expect(matchesType, `${path} type (${actualType})`).toBe(true);
      }
      if (typeof value === 'number') {
        if (node.minimum !== undefined) expect(value, `${path} min`).toBeGreaterThanOrEqual(node.minimum);
        if (node.maximum !== undefined) expect(value, `${path} max`).toBeLessThanOrEqual(node.maximum);
        if (node.exclusiveMinimum !== undefined) {
          expect(value, `${path} exclusiveMin`).toBeGreaterThan(node.exclusiveMinimum);
        }
      }
      if (typeof value === 'string') {
        if (node.minLength !== undefined) expect(value.length, `${path} minLength`).toBeGreaterThanOrEqual(node.minLength);
        if (node.maxLength !== undefined) expect(value.length, `${path} maxLength`).toBeLessThanOrEqual(node.maxLength);
        if (node.pattern) expect(new RegExp(node.pattern).test(value), `${path} pattern`).toBe(true);
      }
      if (Array.isArray(value)) {
        if (node.minItems !== undefined) expect(value.length, `${path} minItems`).toBeGreaterThanOrEqual(node.minItems);
        if (node.maxItems !== undefined) expect(value.length, `${path} maxItems`).toBeLessThanOrEqual(node.maxItems);
        if (node.items) {
          value.forEach((item, idx) => assertMatchesJsonSchema(item, node.items, `${path}[${idx}]`));
        }
      }
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        const record = value as Record<string, unknown>;
        if (node.required) {
          for (const reqKey of node.required as string[]) {
            expect(Object.hasOwn(record, reqKey), `${path}.${reqKey} required`).toBe(true);
          }
        }
        if (node.additionalProperties === false && node.properties) {
          for (const key of Object.keys(record)) {
            expect(Object.hasOwn(node.properties, key), `${path}.${key} unexpected`).toBe(true);
          }
        }
        if (node.properties) {
          for (const [key, propSchema] of Object.entries(node.properties)) {
            if (Object.hasOwn(record, key)) {
              assertMatchesJsonSchema(record[key], propSchema, `${path}.${key}`);
            }
          }
        }
      }
    };

    assertMatchesJsonSchema(rawCatalog, jsonSchema, '$');
  });

  it('populates all 8 required categories with unique IDs, codes, and marks', () => {
    const categoriesPresent = new Set(FILM_PROFILES.map((p) => p.category));
    expect(categoriesPresent.size).toBe(FILM_CATEGORIES.length);
    for (const category of FILM_CATEGORIES) {
      expect(categoriesPresent.has(category)).toBe(true);
      expect(getFilmProfilesByCategory(category).length).toBeGreaterThanOrEqual(1);
    }

    expect(new Set(FILM_PROFILES.map((p) => p.id)).size).toBe(18);
    expect(new Set(FILM_PROFILES.map((p) => p.code)).size).toBe(18);
    expect(new Set(FILM_PROFILES.map((p) => p.mark)).size).toBe(18);
  });

  it('preserves all 6 original CCD profiles (ccd-01..ccd-06) with exact parameters', () => {
    const ccdProfiles = getFilmProfilesByEngineGroup('ccd');
    expect(ccdProfiles.map((p) => p.id)).toEqual([
      'ccd-01',
      'ccd-02',
      'ccd-03',
      'ccd-04',
      'ccd-05',
      'ccd-06',
    ]);

    for (const ccd of ccdProfiles) {
      expect(ccd.category).toBe('retro');
      expect(ccd.monochrome).toBe(false);
      expect(ccd.dateStampSupport).toBe(true);
      expect(ccd.halation.strength).toBe(0);
      expect(ccd.bloom.strength).toBe(0);
      expect(ccd.lightLeak.strength).toBe(0);
    }

    const ccd01 = getFilmProfileById('ccd-01');
    expect(ccd01.code).toBe('01');
    expect(ccd01.name).toBe('COOL CCD');
    expect(ccd01.mark).toBe('cool-ccd');
    expect(ccd01.whiteBalance).toEqual([0.95, 1.0, 1.15]);
    expect(ccd01.colorMatrix).toEqual([1.05, -0.05, 0.0, 0.0, 1.1, -0.1, -0.1, 0.1, 1.15]);

    const ccd02 = getFilmProfileById('ccd-02');
    expect(ccd02.name).toBe('DIRECT FLASH');
    expect(ccd02.flashProfile).toBe(1.0);
    expect(ccd02.shadowResponse).toBe(-0.05);

    const ccd04 = getFilmProfileById('ccd-04');
    expect(ccd04.name).toBe('LOW LIGHT');
    expect(ccd04.noise).toBe(0.15);
    expect(ccd04.jpegStrength).toBe(0.6);

    const ccd05 = getFilmProfileById('ccd-05');
    expect(ccd05.name).toBe('SUNNY COMPACT');
    expect(ccd05.saturation).toBe(1.25);

    const ccd06 = getFilmProfileById('ccd-06');
    expect(ccd06.name).toBe('SNAP JPEG');
    expect(ccd06.sharpening).toBe(1.0);
    expect(ccd06.jpegStrength).toBe(0.9);
  });

  it('preserves all 6 original film stocks (film-07..film-12) with exact categories and film looks', () => {
    expect(getFilmProfileById('film-07')).toMatchObject({
      code: '07',
      name: 'SUNDAY 200',
      mark: 'sunday-200',
      category: 'analog',
      engineGroup: 'film',
      format: '3:2',
      whiteBalance: [1.08, 1.0, 0.9],
      halation: { strength: 0.25 },
      swatch: { label: 'SUN·200' },
    });

    expect(getFilmProfileById('film-08')).toMatchObject({
      code: '08',
      name: 'PARTY FLASH',
      mark: 'party-flash',
      category: 'disposable',
      engineGroup: 'film',
      flashProfile: 0.8,
      lightLeak: { strength: 0.2, corner: 1 },
      swatch: { label: 'PARTY·FX' },
    });

    expect(getFilmProfileById('film-09')).toMatchObject({
      code: '09',
      name: 'MILKY INSTANT',
      mark: 'milky-instant',
      category: 'vintage',
      engineGroup: 'film',
      format: '1:1',
      contrast: 0.88,
      toneCurve: { fade: 0.12 },
      swatch: { label: 'INSTANT' },
    });

    expect(getFilmProfileById('film-10')).toMatchObject({
      code: '10',
      name: 'NEON NIGHT 800',
      mark: 'neon-night',
      category: 'cinematic',
      engineGroup: 'film',
      format: '16:9',
      whiteBalance: [0.88, 0.98, 1.15],
      halation: { strength: 0.75 },
      swatch: { label: 'NIGHT·800' },
    });

    expect(getFilmProfileById('film-11')).toMatchObject({
      code: '11',
      name: 'VIVID SLIDE',
      mark: 'vivid-slide',
      category: 'analog',
      engineGroup: 'film',
      contrast: 1.3,
      saturation: 1.35,
      swatch: { label: 'SLIDE' },
    });

    expect(getFilmProfileById('film-12')).toMatchObject({
      code: '12',
      name: 'LOST ROLL',
      mark: 'lost-roll',
      category: 'experimental',
      engineGroup: 'film',
      lightLeak: { strength: 0.55, corner: 0 },
      toneCurve: { fade: 0.15 },
      swatch: { label: 'EXPIRED' },
    });
  });

  it('includes 6 new curated profiles (film-13..film-18) including monochrome stocks', () => {
    expect(getFilmProfileById('film-13')).toMatchObject({
      name: 'TRI-MONO 400',
      category: 'black-and-white',
      monochrome: true,
    });
    expect(getFilmProfileById('film-14')).toMatchObject({
      name: 'SILVER NOCTURNE',
      category: 'black-and-white',
      monochrome: true,
    });
    expect(getFilmProfileById('film-15')).toMatchObject({
      name: 'DAYLIGHT NATURAL',
      category: 'natural',
      monochrome: false,
    });
    expect(getFilmProfileById('film-16')).toMatchObject({
      name: 'GOLDEN 70S',
      category: 'vintage',
      monochrome: false,
    });
    expect(getFilmProfileById('film-17')).toMatchObject({
      name: 'ANAMORPHIC TEAL',
      category: 'cinematic',
      monochrome: false,
    });
    expect(getFilmProfileById('film-18')).toMatchObject({
      name: 'PRISM SHIFT',
      category: 'experimental',
      monochrome: false,
    });
  });

  it('provides reliable lookup helpers with safe fallback behavior', () => {
    expect(getFilmProfileById('nonexistent-id').id).toBe(FILM_PROFILES[0].id);
    expect(findFilmProfileById('nonexistent-id')).toBeUndefined();
    expect(findFilmProfileById('film-10')?.name).toBe('NEON NIGHT 800');
    expect(getFilmProfileByCode('15')?.id).toBe('film-15');
    expect(getFilmProfileByCode('99')).toBeUndefined();
    expect(getFilmProfilesByEngineGroup('film')).toHaveLength(12);
    expect(getFilmProfilesByEngineGroup('ccd')).toHaveLength(6);
  });
});
