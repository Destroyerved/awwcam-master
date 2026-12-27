#!/usr/bin/env node
/**
 * Updates the Awwcam semantic version consistently across:
 *   - package.json
 *   - apps/web/package.json
 *   - apps/backend/package.json
 *   - package-lock.json (workspace root, apps/web, apps/backend entries)
 *   - apps/android-native/app/build.gradle.kts (when present; updates static versionCode/versionName or documents dynamic root package.json linkage)
 *   - CHANGELOG.md (the "Next version" section gets this version and today's date)
 *
 * Usage:
 *   node scripts/bump-version.mjs 2.1.0
 *   node scripts/bump-version.mjs 2.1.0 --dry-run
 *   node scripts/bump-version.mjs --check      (fails if the files don't all have the same version)
 */
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function parseSemver(rawVersion) {
  const clean = rawVersion.startsWith('v') ? rawVersion.slice(1) : rawVersion;
  const match = SEMVER_RE.exec(clean);
  if (!match) {
    throw new Error(`Invalid semantic version "${rawVersion}". Expected MAJOR.MINOR.PATCH (e.g., 2.1.0).`);
  }
  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const patch = Number.parseInt(match[3], 10);
  if (minor > 99 || patch > 99) {
    throw new Error(
      `Minor (${minor}) and patch (${patch}) must be <= 99 to compute collision-free Android versionCode.`
    );
  }
  const versionCode = major * 10000 + minor * 100 + patch;
  return {
    version: clean,
    major,
    minor,
    patch,
    prerelease: match[4] ?? null,
    versionCode,
  };
}

function updateJsonVersion(filePath, newVersion, dryRun) {
  const relPath = path.relative(rootDir, filePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Expected manifest not found: ${relPath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  const oldVersion = parsed.version;
  parsed.version = newVersion;
  const updated = `${JSON.stringify(parsed, null, 2)}\n`;
  if (!dryRun && updated !== raw) {
    fs.writeFileSync(filePath, updated, 'utf8');
  }
  return { relPath, oldVersion, newVersion };
}

function updateLockfileVersions(filePath, newVersion, dryRun) {
  const relPath = path.relative(rootDir, filePath);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  let changed = false;

  if (typeof parsed.version === 'string' && parsed.version !== newVersion) {
    parsed.version = newVersion;
    changed = true;
  }
  if (parsed.packages && typeof parsed.packages === 'object') {
    for (const key of ['', 'apps/web', 'apps/backend']) {
      if (parsed.packages[key] && typeof parsed.packages[key] === 'object') {
        if (parsed.packages[key].version !== newVersion) {
          parsed.packages[key].version = newVersion;
          changed = true;
        }
      }
    }
  }

  if (changed && !dryRun) {
    fs.writeFileSync(filePath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
  }
  return { relPath, changed };
}

function updateAndroidGradleKts(filePath, version, versionCode, dryRun) {
  const relPath = path.relative(rootDir, filePath);
  if (!fs.existsSync(filePath)) {
    return {
      relPath,
      status: 'not-present',
      detail: 'apps/android-native/app/build.gradle.kts not present yet; Android should read version dynamically from root package.json.',
    };
  }

  const original = fs.readFileSync(filePath, 'utf8');
  let next = original;
  const readsRootPackageJson = /package\.json/.test(original);

  const hasStaticCode = /\bversionCode\s*=\s*\d+/.test(next);
  const hasStaticName = /\bversionName\s*=\s*"[^"]*"/.test(next);

  if (hasStaticCode) {
    next = next.replace(/\bversionCode\s*=\s*\d+/, `versionCode = ${versionCode}`);
  }
  if (hasStaticName) {
    next = next.replace(/\bversionName\s*=\s*"[^"]*"/, `versionName = "${version}"`);
  }

  if (next !== original) {
    if (!dryRun) {
      fs.writeFileSync(filePath, next, 'utf8');
    }
    return {
      relPath,
      status: 'updated',
      detail: `Set versionCode = ${versionCode}, versionName = "${version}"`,
    };
  }

  if (readsRootPackageJson) {
    return {
      relPath,
      status: 'dynamic',
      detail: `Reads version dynamically from root package.json (resolves to versionCode=${versionCode}, versionName="${version}")`,
    };
  }

  return {
    relPath,
    status: 'unchanged',
    detail: `No static versionCode/versionName literals matched; verify ${relPath} manually.`,
  };
}

const NEXT_VERSION_HEADING = /^## Next version[ \t]*$/m;

/** Gives the "Next version" section its number and date. A changelog without one stays as it is. */
export function nameNextVersion(changelog, version, date = new Date()) {
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return changelog.replace(NEXT_VERSION_HEADING, `## ${version}, ${day}`);
}

function updateChangelog(filePath, version, dryRun) {
  if (!fs.existsSync(filePath)) return 'not present';
  const original = fs.readFileSync(filePath, 'utf8');
  const next = nameNextVersion(original, version);
  if (next === original) return 'has no "Next version" section, left as it is';
  if (!dryRun) fs.writeFileSync(filePath, next, 'utf8');
  return `"Next version" is now ${version}`;
}

/** Every place that states the version, with the version it states. */
export function readVersions(dir = rootDir) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const lock = read('package-lock.json');
  return {
    'package.json': read('package.json').version,
    'apps/web/package.json': read('apps/web/package.json').version,
    'apps/backend/package.json': read('apps/backend/package.json').version,
    'package-lock.json': lock.version,
    'package-lock.json (apps/web)': lock.packages['apps/web'].version,
    'package-lock.json (apps/backend)': lock.packages['apps/backend'].version,
  };
}

function check() {
  const versions = readVersions();
  const wanted = versions['package.json'];
  const wrong = Object.entries(versions).filter(([, version]) => version !== wanted);
  if (wrong.length > 0) {
    const list = wrong.map(([file, version]) => `${file} says ${version}`).join(', ');
    throw new Error(`package.json says ${wanted}, but ${list}. Run "node scripts/bump-version.mjs ${wanted}".`);
  }
  console.log(`Every file says ${wanted}.`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    check();
    return;
  }
  const dryRun = args.includes('--dry-run');
  const skipLockfile = args.includes('--skip-lockfile');
  const positional = args.filter((arg) => !arg.startsWith('--'));

  if (positional.length !== 1) {
    console.error('Usage: node scripts/bump-version.mjs <major.minor.patch> [--dry-run] [--skip-lockfile]');
    process.exit(1);
  }

  const parsed = parseSemver(positional[0]);

  const jsonTargets = [
    path.join(rootDir, 'package.json'),
    path.join(rootDir, 'apps/web/package.json'),
    path.join(rootDir, 'apps/backend/package.json'),
  ];

  const manifestUpdates = jsonTargets.map((target) => updateJsonVersion(target, parsed.version, dryRun));
  const lockfileResult = skipLockfile
    ? null
    : updateLockfileVersions(path.join(rootDir, 'package-lock.json'), parsed.version, dryRun);
  const androidResult = updateAndroidGradleKts(
    path.join(rootDir, 'apps/android-native/app/build.gradle.kts'),
    parsed.version,
    parsed.versionCode,
    dryRun
  );

  const changelogResult = updateChangelog(path.join(rootDir, 'CHANGELOG.md'), parsed.version, dryRun);

  const prefix = dryRun ? '[dry-run] ' : '';
  console.log(`${prefix}Awwcam version -> ${parsed.version} (Android versionCode: ${parsed.versionCode})`);
  for (const item of manifestUpdates) {
    console.log(`  ${prefix}${item.relPath}: ${item.oldVersion} -> ${item.newVersion}`);
  }
  if (lockfileResult) {
    console.log(`  ${prefix}${lockfileResult.relPath}: ${lockfileResult.changed ? 'updated' : 'already up-to-date'}`);
  }
  console.log(`  ${prefix}${androidResult.relPath} [${androidResult.status}]: ${androidResult.detail}`);
  console.log(`  ${prefix}CHANGELOG.md: ${changelogResult}`);
  if (!dryRun) {
    console.log(`\nNext steps:\n  git commit -am "Release ${parsed.version}"\n  git tag v${parsed.version}\n  git push --atomic origin main v${parsed.version}`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(`bump-version failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
