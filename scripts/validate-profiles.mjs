#!/usr/bin/env node
/**
 * Validates packages/film-profiles/data/profiles.json against the shared Awwcam film schema
 * invariants and verifies Android asset parity when film_profiles.json exists or --check-sync is passed.
 *
 * Usage:
 *   node scripts/validate-profiles.mjs
 *   node scripts/validate-profiles.mjs --check-sync
 *   node scripts/validate-profiles.mjs --require-all-categories
 */
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SOURCE_PATH = path.join(rootDir, 'packages/film-profiles/data/profiles.json');
const ANDROID_ASSET_PATH = path.join(rootDir, 'apps/android-native/app/src/main/assets/film_profiles.json');

export const FILM_CATEGORIES = [
  'analog',
  'vintage',
  'cinematic',
  'disposable',
  'retro',
  'black-and-white',
  'experimental',
  'natural',
];

export const FILM_PROCESSING_STAGES = [
  'colorMatrix',
  'whiteBalance',
  'toneCurve',
  'halation',
  'bloom',
  'grain',
  'vignette',
  'lightLeak',
  'chromaticAberration',
  'lensDistortion',
  'sharpening',
  'jpegArtifacts',
  'dateStamp',
];

const VALID_ENGINE_GROUPS = new Set(['ccd', 'film']);
const VALID_FORMATS = new Set(['4:3', '3:2', '1:1', '16:9', '3:4', '4:5']);
const VALID_CATEGORIES = new Set(FILM_CATEGORIES);
const VALID_STAGES = new Set(FILM_PROCESSING_STAGES);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function assertNonEmptyString(errors, ctx, value, minLen = 1, maxLen = Infinity) {
  if (typeof value !== 'string' || value.length < minLen || value.length > maxLen) {
    errors.push(`${ctx}: must be a string with length ${minLen}..${maxLen}`);
    return false;
  }
  return true;
}

function assertNumberInRange(errors, ctx, value, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    errors.push(`${ctx}: must be a finite number in [${min}, ${max}], got ${String(value)}`);
    return false;
  }
  return true;
}

function assertVec3(errors, ctx, value, min = -Infinity, max = Infinity) {
  if (!Array.isArray(value) || value.length !== 3) {
    errors.push(`${ctx}: must be a 3-element array`);
    return false;
  }
  let ok = true;
  for (let i = 0; i < 3; i += 1) {
    if (typeof value[i] !== 'number' || !Number.isFinite(value[i]) || value[i] < min || value[i] > max) {
      errors.push(`${ctx}[${i}]: must be a finite number in [${min}, ${max}], got ${String(value[i])}`);
      ok = false;
    }
  }
  return ok;
}

function assertMat3(errors, ctx, value) {
  if (!Array.isArray(value) || value.length !== 9) {
    errors.push(`${ctx}: must be a 3x3 matrix (9-element array)`);
    return false;
  }
  let ok = true;
  for (let i = 0; i < 9; i += 1) {
    if (typeof value[i] !== 'number' || !Number.isFinite(value[i])) {
      errors.push(`${ctx}[${i}]: must be a finite number, got ${String(value[i])}`);
      ok = false;
    }
  }
  return ok;
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]));
  }
  return false;
}

export function validateCatalog(catalog, { requireAllCategories = false } = {}) {
  const errors = [];

  if (!isPlainObject(catalog)) {
    return { errors: ['Root catalog must be a JSON object'], categoryCounts: {} };
  }

  if (typeof catalog.schemaVersion !== 'number' || !Number.isInteger(catalog.schemaVersion) || catalog.schemaVersion < 1) {
    errors.push(`schemaVersion: must be a positive integer, got ${String(catalog.schemaVersion)}`);
  }

  if (!Array.isArray(catalog.profiles) || catalog.profiles.length === 0) {
    errors.push('profiles: must be a non-empty array');
    return { errors, categoryCounts: {} };
  }

  const seenIds = new Set();
  const categoryCounts = Object.fromEntries(FILM_CATEGORIES.map((cat) => [cat, 0]));

  catalog.profiles.forEach((profile, index) => {
    const prefix = `profiles[${index}]`;
    if (!isPlainObject(profile)) {
      errors.push(`${prefix}: must be an object`);
      return;
    }

    const idLabel = typeof profile.id === 'string' && profile.id ? `${prefix} (${profile.id})` : prefix;

    if (assertNonEmptyString(errors, `${idLabel}.id`, profile.id, 2, 64)) {
      if (!/^[a-z0-9-]+$/.test(profile.id)) {
        errors.push(`${idLabel}.id: must match /^[a-z0-9-]+$/`);
      }
      if (seenIds.has(profile.id)) {
        errors.push(`${idLabel}.id: duplicate profile ID "${profile.id}"`);
      }
      seenIds.add(profile.id);
    }

    assertNonEmptyString(errors, `${idLabel}.code`, profile.code, 1, 8);
    assertNonEmptyString(errors, `${idLabel}.name`, profile.name, 1, 64);
    assertNonEmptyString(errors, `${idLabel}.title`, profile.title, 1, 80);
    assertNonEmptyString(errors, `${idLabel}.mark`, profile.mark, 1, 64);
    assertNonEmptyString(errors, `${idLabel}.description`, profile.description, 1, 240);

    if (!VALID_CATEGORIES.has(profile.category)) {
      errors.push(`${idLabel}.category: "${String(profile.category)}" must be one of [${FILM_CATEGORIES.join(', ')}]`);
    } else {
      categoryCounts[profile.category] += 1;
    }

    if (!VALID_ENGINE_GROUPS.has(profile.engineGroup)) {
      errors.push(`${idLabel}.engineGroup: "${String(profile.engineGroup)}" must be "ccd" or "film"`);
    }

    if (typeof profile.aspectRatio !== 'number' || !Number.isFinite(profile.aspectRatio) || profile.aspectRatio <= 0) {
      errors.push(`${idLabel}.aspectRatio: must be a positive finite number`);
    }

    if (!VALID_FORMATS.has(profile.format)) {
      errors.push(`${idLabel}.format: "${String(profile.format)}" must be one of [${[...VALID_FORMATS].join(', ')}]`);
    }

    assertMat3(errors, `${idLabel}.colorMatrix`, profile.colorMatrix);
    assertVec3(errors, `${idLabel}.whiteBalance`, profile.whiteBalance, Number.MIN_VALUE, 10);

    if (!isPlainObject(profile.toneCurve)) {
      errors.push(`${idLabel}.toneCurve: must be an object`);
    } else {
      const tc = profile.toneCurve;
      assertNumberInRange(errors, `${idLabel}.toneCurve.blackPoint`, tc.blackPoint, 0, 0.5);
      assertNumberInRange(errors, `${idLabel}.toneCurve.whitePoint`, tc.whitePoint, 0.5, 1.0);
      if (
        typeof tc.blackPoint === 'number' &&
        typeof tc.whitePoint === 'number' &&
        tc.blackPoint >= tc.whitePoint
      ) {
        errors.push(`${idLabel}.toneCurve: blackPoint (${tc.blackPoint}) must be < whitePoint (${tc.whitePoint})`);
      }
      assertNumberInRange(errors, `${idLabel}.toneCurve.gamma`, tc.gamma, 0.4, 2.5);
      assertNumberInRange(errors, `${idLabel}.toneCurve.shadows`, tc.shadows, -0.5, 0.5);
      assertNumberInRange(errors, `${idLabel}.toneCurve.midtones`, tc.midtones, -0.5, 0.5);
      assertNumberInRange(errors, `${idLabel}.toneCurve.highlights`, tc.highlights, -0.5, 0.5);
      assertNumberInRange(errors, `${idLabel}.toneCurve.fade`, tc.fade, 0, 0.35);
    }

    assertNumberInRange(errors, `${idLabel}.contrast`, profile.contrast, 0.4, 2.2);
    assertNumberInRange(errors, `${idLabel}.saturation`, profile.saturation, 0, 2.2);
    assertNumberInRange(errors, `${idLabel}.highlightResponse`, profile.highlightResponse, 0.5, 1.0);
    assertNumberInRange(errors, `${idLabel}.shadowResponse`, profile.shadowResponse, -0.3, 0.3);

    if (!isPlainObject(profile.grain)) {
      errors.push(`${idLabel}.grain: must be an object`);
    } else {
      assertNumberInRange(errors, `${idLabel}.grain.amount`, profile.grain.amount, 0, 0.3);
      assertNumberInRange(errors, `${idLabel}.grain.size`, profile.grain.size, 0.5, 4.0);
      assertNumberInRange(errors, `${idLabel}.grain.roughness`, profile.grain.roughness, 0, 1.0);
    }

    if (!isPlainObject(profile.halation)) {
      errors.push(`${idLabel}.halation: must be an object`);
    } else {
      assertNumberInRange(errors, `${idLabel}.halation.strength`, profile.halation.strength, 0, 1.0);
      assertNumberInRange(errors, `${idLabel}.halation.threshold`, profile.halation.threshold, 0.3, 1.0);
      assertNumberInRange(errors, `${idLabel}.halation.radius`, profile.halation.radius, 1, 32);
      assertVec3(errors, `${idLabel}.halation.color`, profile.halation.color, 0, 1.0);
    }

    if (!isPlainObject(profile.bloom)) {
      errors.push(`${idLabel}.bloom: must be an object`);
    } else {
      assertNumberInRange(errors, `${idLabel}.bloom.strength`, profile.bloom.strength, 0, 1.0);
      assertNumberInRange(errors, `${idLabel}.bloom.threshold`, profile.bloom.threshold, 0.3, 1.0);
      assertNumberInRange(errors, `${idLabel}.bloom.radius`, profile.bloom.radius, 1, 32);
    }

    if (!isPlainObject(profile.vignette)) {
      errors.push(`${idLabel}.vignette: must be an object`);
    } else {
      assertNumberInRange(errors, `${idLabel}.vignette.strength`, profile.vignette.strength, 0, 1.0);
      assertNumberInRange(errors, `${idLabel}.vignette.radius`, profile.vignette.radius, 0.1, 1.0);
      assertNumberInRange(errors, `${idLabel}.vignette.softness`, profile.vignette.softness, 0.05, 1.0);
    }

    if (!isPlainObject(profile.lightLeak)) {
      errors.push(`${idLabel}.lightLeak: must be an object`);
    } else {
      assertNumberInRange(errors, `${idLabel}.lightLeak.strength`, profile.lightLeak.strength, 0, 1.0);
      assertVec3(errors, `${idLabel}.lightLeak.color`, profile.lightLeak.color, 0, 1.0);
      if (![0, 1, 2, 3].includes(profile.lightLeak.corner)) {
        errors.push(`${idLabel}.lightLeak.corner: must be 0, 1, 2, or 3, got ${String(profile.lightLeak.corner)}`);
      }
    }

    assertVec3(errors, `${idLabel}.shadowTint`, profile.shadowTint);
    assertVec3(errors, `${idLabel}.highlightTint`, profile.highlightTint);

    assertNumberInRange(errors, `${idLabel}.sharpening`, profile.sharpening, 0, 1.5);
    assertNumberInRange(errors, `${idLabel}.noise`, profile.noise, 0, 0.5);
    assertNumberInRange(errors, `${idLabel}.jpegStrength`, profile.jpegStrength, 0, 1.0);
    assertNumberInRange(errors, `${idLabel}.lensDistortion`, profile.lensDistortion, 0, 0.2);
    assertNumberInRange(errors, `${idLabel}.chromaticAberration`, profile.chromaticAberration, 0, 0.05);
    assertNumberInRange(errors, `${idLabel}.flashProfile`, profile.flashProfile, 0, 1.0);
    assertNumberInRange(errors, `${idLabel}.defaultStrength`, profile.defaultStrength, 0, 1.0);

    if (typeof profile.dateStampSupport !== 'boolean') {
      errors.push(`${idLabel}.dateStampSupport: must be a boolean`);
    }
    if (typeof profile.monochrome !== 'boolean') {
      errors.push(`${idLabel}.monochrome: must be a boolean`);
    }
    if (profile.lutRef !== null && (typeof profile.lutRef !== 'string' || profile.lutRef.length === 0)) {
      errors.push(`${idLabel}.lutRef: must be null or a non-empty string`);
    }

    if (!Array.isArray(profile.supportedStages) || profile.supportedStages.length === 0) {
      errors.push(`${idLabel}.supportedStages: must be a non-empty array`);
    } else {
      const seenStages = new Set();
      for (const stage of profile.supportedStages) {
        if (!VALID_STAGES.has(stage)) {
          errors.push(`${idLabel}.supportedStages: unknown stage "${String(stage)}"`);
        }
        if (seenStages.has(stage)) {
          errors.push(`${idLabel}.supportedStages: duplicate stage "${String(stage)}"`);
        }
        seenStages.add(stage);
      }
    }

    if (!isPlainObject(profile.swatch)) {
      errors.push(`${idLabel}.swatch: must be an object`);
    } else {
      assertNonEmptyString(errors, `${idLabel}.swatch.background`, profile.swatch.background);
      assertNonEmptyString(errors, `${idLabel}.swatch.label`, profile.swatch.label);
      assertNonEmptyString(errors, `${idLabel}.swatch.ink`, profile.swatch.ink);
    }
  });

  if (requireAllCategories) {
    const emptyCategories = FILM_CATEGORIES.filter((cat) => categoryCounts[cat] === 0);
    if (emptyCategories.length > 0) {
      errors.push(`Catalog is missing profiles for categories: ${emptyCategories.join(', ')}`);
    }
  }

  return { errors, categoryCounts };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const checkSync = args.has('--check-sync');
  const requireAllCategories = args.has('--require-all-categories');

  if (!fs.existsSync(SOURCE_PATH)) {
    console.error(`Missing canonical profiles catalog: ${SOURCE_PATH}`);
    process.exit(1);
  }

  const rawSource = fs.readFileSync(SOURCE_PATH, 'utf8');
  let parsedSource;
  try {
    parsedSource = JSON.parse(rawSource);
  } catch (err) {
    console.error(`Invalid JSON in ${SOURCE_PATH}: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const { errors, categoryCounts } = validateCatalog(parsedSource, { requireAllCategories });

  const androidAssetExists = fs.existsSync(ANDROID_ASSET_PATH);
  if (checkSync || androidAssetExists) {
    if (!androidAssetExists) {
      errors.push(
        `Android synced asset missing at ${path.relative(rootDir, ANDROID_ASSET_PATH)}. Run "node scripts/sync-shared-assets.mjs".`
      );
    } else {
      const rawAndroid = fs.readFileSync(ANDROID_ASSET_PATH, 'utf8');
      let parsedAndroid;
      try {
        parsedAndroid = JSON.parse(rawAndroid);
      } catch (err) {
        errors.push(
          `Invalid JSON in ${path.relative(rootDir, ANDROID_ASSET_PATH)}: ${err instanceof Error ? err.message : String(err)}`
        );
      }

      if (parsedAndroid !== undefined) {
        const normalizedSource = rawSource.endsWith('\n') ? rawSource : `${rawSource}\n`;
        const normalizedAndroid = rawAndroid.endsWith('\n') ? rawAndroid : `${rawAndroid}\n`;
        if (!deepEqual(parsedSource, parsedAndroid) || normalizedSource !== normalizedAndroid) {
          errors.push(
            `Android asset ${path.relative(rootDir, ANDROID_ASSET_PATH)} drifted from ${path.relative(rootDir, SOURCE_PATH)}. Run "node scripts/sync-shared-assets.mjs".`
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`Film profile validation failed with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const coveredCategories = Object.values(categoryCounts).filter((n) => n > 0).length;
  const syncStatus = androidAssetExists ? 'Android film_profiles.json in sync' : 'Android asset not yet generated';
  console.log(
    `Film profile catalog valid (${parsedSource.profiles.length} profile(s), schemaVersion=${parsedSource.schemaVersion}, categories=${coveredCategories}/${FILM_CATEGORIES.length}, ${syncStatus}).`
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  main();
}
