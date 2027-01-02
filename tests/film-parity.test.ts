import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FILM_CATEGORIES,
  FILM_PROFILES,
  validateFilmProfileCatalog,
  type FilmProfile,
  DETAILED_LOOKS,
  CAMERAS as SHARED_CAMERAS,
} from '@awwcam/film-profiles';
import {
  ALL_FILM_PROFILES,
  DIGICAM_REGISTRY,
  CAMERAS,
} from '../apps/web/src/digicams/registry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const CANONICAL_PROFILES_PATH = path.join(rootDir, 'packages/film-profiles/data/profiles.json');
const ANDROID_PROFILES_PATH = path.join(
  rootDir,
  'apps/android-native/app/src/main/assets/film_profiles.json'
);
const TOKENS_JSON_PATH = path.join(rootDir, 'packages/design-tokens/tokens.json');
const TOKENS_CSS_PATH = path.join(rootDir, 'packages/design-tokens/tokens.css');
const DESIGN_TOKENS_KT_PATH = path.join(
  rootDir,
  'apps/android-native/app/src/main/java/app/awwcam/nativecamera/ui/theme/DesignTokens.kt'
);

const LEGACY_PROFILE_IDS = [
  'ccd-01',
  'ccd-02',
  'ccd-03',
  'ccd-04',
  'ccd-05',
  'ccd-06',
  'film-07',
  'film-08',
  'film-09',
  'film-10',
  'film-11',
  'film-12',
] as const;

const CURATED_NEW_IDS = [
  'film-13',
  'film-14',
  'film-15',
  'film-16',
  'film-17',
  'film-18',
] as const;

function toPascalCase(key: string): string {
  return key
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function hexToComposeColor(hex: string): string {
  const digits = hex.trim().replace(/^#/, '').toUpperCase();
  if (digits.length === 6) {
    return `Color(0xFF${digits})`;
  }
  const rgb = digits.slice(0, 6);
  const alpha = digits.slice(6, 8);
  return `Color(0x${alpha}${rgb})`;
}

/** WCAG contrast between two opaque colors: 4.5 is enough for text, 7 is great. */
function contrast(first: string, second: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((start) => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('Cross-Platform Film Profile & Design Token Parity Suite', () => {
  it('verifies packages/film-profiles/data/profiles.json and Android assets/film_profiles.json are identical', () => {
    expect(fs.existsSync(CANONICAL_PROFILES_PATH)).toBe(true);
    expect(fs.existsSync(ANDROID_PROFILES_PATH)).toBe(true);

    const rawCanonical = fs.readFileSync(CANONICAL_PROFILES_PATH, 'utf8');
    const rawAndroid = fs.readFileSync(ANDROID_PROFILES_PATH, 'utf8');

    const normalizedCanonical = rawCanonical.endsWith('\n') ? rawCanonical : `${rawCanonical}\n`;
    const normalizedAndroid = rawAndroid.endsWith('\n') ? rawAndroid : `${rawAndroid}\n`;
    expect(normalizedAndroid).toBe(normalizedCanonical);

    const parsedCanonical = validateFilmProfileCatalog(JSON.parse(rawCanonical));
    const parsedAndroid = validateFilmProfileCatalog(JSON.parse(rawAndroid));
    expect(parsedAndroid).toEqual(parsedCanonical);
  });

  it('gives the web app the same cameras and detailed looks as Android', () => {
    expect(CAMERAS.map(({ id }) => id)).toEqual(SHARED_CAMERAS.map(({ id }) => id));
    for (const shared of [...SHARED_CAMERAS, ...DETAILED_LOOKS]) {
      const web = [...CAMERAS, ...ALL_FILM_PROFILES].find(({ id }) => id === shared.id)!;
      expect(web, shared.id).toMatchObject({
        name: shared.name,
        format: shared.format,
        detail: shared.detail,
        digital: shared.digital,
        colorMatrix: shared.colorMatrix,
        whiteBalance: shared.whiteBalance,
        contrast: shared.contrast,
        noise: shared.noise,
        sharpening: shared.sharpening,
        flashProfile: shared.flashProfile,
      });
    }
    for (const shared of SHARED_CAMERAS) {
      expect(CAMERAS.find(({ id }) => id === shared.id)!.camera, shared.id).toEqual(shared.camera);
    }
  });

  it('verifies all 18 profiles, 8 categories, and 12 legacy IDs across @awwcam/film-profiles, Android JSON, and apps/web registry', () => {
    const androidCatalog = validateFilmProfileCatalog(
      JSON.parse(fs.readFileSync(ANDROID_PROFILES_PATH, 'utf8'))
    );

    expect(FILM_PROFILES).toHaveLength(18);
    expect(androidCatalog.profiles).toHaveLength(18);
    expect(ALL_FILM_PROFILES).toHaveLength(FILM_PROFILES.length + DETAILED_LOOKS.length);
    expect(DIGICAM_REGISTRY).toHaveLength(12);

    // All 8 categories covered
    expect(FILM_CATEGORIES).toHaveLength(8);
    const catalogCategories = new Set(FILM_PROFILES.map((p) => p.category));
    const webCategories = new Set(ALL_FILM_PROFILES.map((p) => p.filmCategory));
    for (const cat of FILM_CATEGORIES) {
      expect(catalogCategories.has(cat)).toBe(true);
      expect(webCategories.has(cat)).toBe(true);
    }

    // All 12 legacy IDs preserved in DIGICAM_REGISTRY and ALL_FILM_PROFILES
    expect(DIGICAM_REGISTRY.map((p) => p.id)).toEqual([...LEGACY_PROFILE_IDS]);
    for (const id of [...LEGACY_PROFILE_IDS, ...CURATED_NEW_IDS]) {
      const pkgProfile = FILM_PROFILES.find((p) => p.id === id) as FilmProfile;
      const androidProfile = androidCatalog.profiles.find((p) => p.id === id) as FilmProfile;
      const webProfile = ALL_FILM_PROFILES.find((p) => p.id === id);

      expect(pkgProfile, `Missing ${id} in @awwcam/film-profiles`).toBeDefined();
      expect(androidProfile, `Missing ${id} in Android film_profiles.json`).toBeDefined();
      expect(webProfile, `Missing ${id} in apps/web ALL_FILM_PROFILES`).toBeDefined();

      expect(androidProfile).toEqual(pkgProfile);
      expect(webProfile!.code).toBe(pkgProfile.code);
      expect(webProfile!.name).toBe(pkgProfile.name);
      expect(webProfile!.filmCategory).toBe(pkgProfile.category);
      expect(webProfile!.colorMatrix).toEqual(pkgProfile.colorMatrix);
      expect(webProfile!.whiteBalance).toEqual(pkgProfile.whiteBalance);
      expect(webProfile!.contrast).toBe(pkgProfile.contrast);
      expect(webProfile!.saturation).toBe(pkgProfile.saturation);
      expect(webProfile!.monochrome).toBe(pkgProfile.monochrome);
      expect(webProfile!.format).toBe(pkgProfile.format);
    }
  });

  it('verifies DesignTokens.kt and tokens.css match packages/design-tokens/tokens.json', () => {
    const tokens = JSON.parse(fs.readFileSync(TOKENS_JSON_PATH, 'utf8')) as {
      color: Record<string, string>;
      spacing: Record<string, number>;
      radius: Record<string, number>;
      typography: Record<string, string>;
      motion: Record<string, number>;
    };

    const designTokensKt = fs.readFileSync(DESIGN_TOKENS_KT_PATH, 'utf8');
    const tokensCss = fs.readFileSync(TOKENS_CSS_PATH, 'utf8');

    for (const [key, hex] of Object.entries(tokens.color)) {
      const propName = toPascalCase(key);
      const expectedCompose = `val ${propName}: Color = ${hexToComposeColor(hex)}`;
      expect(designTokensKt, `Missing Kotlin color token ${expectedCompose}`).toContain(
        expectedCompose
      );
      expect(tokensCss.toLowerCase()).toContain(hex.toLowerCase());
    }

    for (const [key, val] of Object.entries(tokens.spacing)) {
      const propName = toPascalCase(key);
      expect(designTokensKt).toContain(`val ${propName}: Dp = ${val}.dp`);
    }

    for (const [key, val] of Object.entries(tokens.radius)) {
      const propName = toPascalCase(key);
      expect(designTokensKt).toContain(`val ${propName}: Dp = ${val}.dp`);
    }

    for (const [key, val] of Object.entries(tokens.motion)) {
      const propName = toPascalCase(key);
      expect(designTokensKt).toContain(`const val ${propName}: Int = ${val}`);
    }

    for (const [key, val] of Object.entries(tokens.typography)) {
      const propName = toPascalCase(key);
      expect(designTokensKt).toContain(`const val ${propName}: String = "${val}"`);
    }
  });

  it('has a picture of every look for the apps and the website', () => {
    for (const id of ['none', ...FILM_PROFILES.map((profile) => profile.id)]) {
      const picture = path.join(rootDir, `packages/film-profiles/pictures/looks/${id}.webp`);
      expect(fs.existsSync(picture), `Missing picture of ${id}`).toBe(true);
    }
  });

  it('uses colors that stay readable on each other', () => {
    const { color } = JSON.parse(fs.readFileSync(TOKENS_JSON_PATH, 'utf8')) as { color: Record<string, string> };
    expect(contrast('#FFFFFF', color.accentPinkDeep)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color.ink, color.accentBlush)).toBeGreaterThanOrEqual(7);
    expect(contrast(color.ink, color.accentButter)).toBeGreaterThanOrEqual(7);
    expect(contrast(color.accentPink, color.bgCanvas)).toBeGreaterThanOrEqual(4.5);
  });
});
