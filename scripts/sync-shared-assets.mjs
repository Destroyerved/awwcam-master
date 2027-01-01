#!/usr/bin/env node
/**
 * Writes the files that are made from shared sources:
 *   1. packages/film-profiles/data/profiles.json -> apps/android-native/app/src/main/assets/film_profiles.json
 *   2. packages/film-profiles/data/cameras.json -> apps/android-native/app/src/main/assets/cameras.json
 *   3. packages/design-tokens/tokens.json -> DesignTokens.kt for Android, tokens.css and src/index.ts for the web
 *
 * Usage:
 *   node scripts/sync-shared-assets.mjs           # write synced assets
 *   node scripts/sync-shared-assets.mjs --check   # verify synced assets match without writing
 */
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SOURCES = {
  profiles: path.join(rootDir, 'packages/film-profiles/data/profiles.json'),
  cameras: path.join(rootDir, 'packages/film-profiles/data/cameras.json'),
  tokens: path.join(rootDir, 'packages/design-tokens/tokens.json'),
};

const TARGETS = {
  androidProfiles: path.join(rootDir, 'apps/android-native/app/src/main/assets/film_profiles.json'),
  androidCameras: path.join(rootDir, 'apps/android-native/app/src/main/assets/cameras.json'),
  androidDesignTokensKt: path.join(
    rootDir,
    'apps/android-native/app/src/main/java/app/awwcam/nativecamera/ui/theme/DesignTokens.kt'
  ),
  webTokensCss: path.join(rootDir, 'packages/design-tokens/tokens.css'),
  webTokensTs: path.join(rootDir, 'packages/design-tokens/src/index.ts'),
};

function toPascalCase(key) {
  return key
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function toComposeColorLiteral(name, hex) {
  if (typeof hex !== 'string') {
    throw new Error(`Design token color "${name}" must be a hex string, got ${typeof hex}`);
  }
  const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(hex.trim());
  if (!match) {
    throw new Error(`Design token color "${name}" has invalid hex "${hex}" (expected #RRGGBB or #RRGGBBAA)`);
  }
  const digits = match[1].toUpperCase();
  if (digits.length === 6) {
    return `Color(0xFF${digits})`;
  }
  const rgb = digits.slice(0, 6);
  const alpha = digits.slice(6, 8);
  return `Color(0x${alpha}${rgb})`;
}

function assertNonNegativeInt(group, name, value) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`Design token ${group}.${name} must be a non-negative integer, got ${String(value)}`);
  }
  return value;
}

function escapeKotlinString(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('$', '\\$');
}

export function renderDesignTokensKt(tokens) {
  if (!tokens || typeof tokens !== 'object') {
    throw new Error('tokens.json must contain a root JSON object');
  }

  for (const section of ['color', 'spacing', 'radius', 'motion']) {
    if (!tokens[section] || typeof tokens[section] !== 'object' || Array.isArray(tokens[section])) {
      throw new Error(`tokens.json is missing required "${section}" object`);
    }
  }

  const colorLines = Object.entries(tokens.color).map(([key, value]) => {
    const prop = toPascalCase(key);
    return `        val ${prop}: Color = ${toComposeColorLiteral(key, value)}`;
  });

  const spacingLines = Object.entries(tokens.spacing).map(([key, value]) => {
    const prop = toPascalCase(key);
    const dpInt = assertNonNegativeInt('spacing', key, value);
    return `        val ${prop}: Dp = ${dpInt}.dp`;
  });

  const radiusLines = Object.entries(tokens.radius).map(([key, value]) => {
    const prop = toPascalCase(key);
    const dpInt = assertNonNegativeInt('radius', key, value);
    return `        val ${prop}: Dp = ${dpInt}.dp`;
  });

  const motionLines = Object.entries(tokens.motion).map(([key, value]) => {
    const prop = toPascalCase(key);
    const msInt = assertNonNegativeInt('motion', key, value);
    return `        const val ${prop}: Int = ${msInt}`;
  });

  const typographyEntries =
    tokens.typography && typeof tokens.typography === 'object' && !Array.isArray(tokens.typography)
      ? Object.entries(tokens.typography)
      : [];

  const typographyBlock =
    typographyEntries.length > 0
      ? [
          '',
          '    object Typography {',
          ...typographyEntries.map(([key, value]) => {
            if (typeof value !== 'string' || value.length === 0) {
              throw new Error(`Design token typography.${key} must be a non-empty string`);
            }
            const prop = toPascalCase(key);
            return `        const val ${prop}: String = "${escapeKotlinString(value)}"`;
          }),
          '    }',
        ]
      : [];

  return [
    '// GENERATED FILE — DO NOT EDIT MANUALLY.',
    '// Source of truth: packages/design-tokens/tokens.json',
    '// Regenerate via: node scripts/sync-shared-assets.mjs',
    '',
    'package app.awwcam.nativecamera.ui.theme',
    '',
    'import androidx.compose.ui.graphics.Color',
    'import androidx.compose.ui.unit.Dp',
    'import androidx.compose.ui.unit.dp',
    '',
    'object DesignTokens {',
    '    object Colors {',
    ...colorLines,
    '    }',
    '',
    '    object Spacing {',
    ...spacingLines,
    '    }',
    '',
    '    object Radius {',
    ...radiusLines,
    '    }',
    '',
    '    object Motion {',
    ...motionLines,
    '    }',
    ...typographyBlock,
    '}',
    '',
  ].join('\n');
}

const kebab = (key) => key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function renderTokensCss(tokens) {
  const lines = [
    ...Object.entries(tokens.color).map(([key, hex]) => `--aww-${kebab(key)}: ${hex};`),
    ...Object.entries(tokens.radius).map(([key, px]) => `--aww-radius-${kebab(key)}: ${px}px;`),
    ...Object.entries(tokens.typography).map(([key, name]) => `--aww-${kebab(key)}: '${name}';`),
    ...Object.entries(tokens.motion).map(([key, ms]) => `--aww-motion-${kebab(key.replace(/Ms$/, ''))}: ${ms}ms;`),
  ];
  return [
    '/* Made from tokens.json by scripts/sync-shared-assets.mjs. Do not edit. */',
    ':root {',
    ...lines.map((line) => `  ${line}`),
    '}',
    '',
  ].join('\n');
}

function renderTokensTs(tokens) {
  const body = JSON.stringify(tokens, null, 2)
    .replace(/"([A-Za-z]+)":/g, '$1:')
    .replace(/"/g, "'")
    .replace(/(['\d}])\n/g, '$1,\n');
  return [
    '// Made from tokens.json by scripts/sync-shared-assets.mjs. Do not edit.',
    `export const DESIGN_TOKENS = ${body} as const;`,
    '',
    'export type DesignTokens = typeof DESIGN_TOKENS;',
    '',
  ].join('\n');
}

function syncFile(targetPath, expectedContent, checkOnly) {
  const relativeTarget = path.relative(rootDir, targetPath);
  if (checkOnly) {
    if (!fs.existsSync(targetPath)) {
      throw new Error(`Missing synced asset: ${relativeTarget}. Run "node scripts/sync-shared-assets.mjs".`);
    }
    const actualContent = fs.readFileSync(targetPath, 'utf8');
    // Windows checkouts may use CRLF while generated content is LF; line endings
    // are not part of the asset contract, so compare normalized text.
    const normalizedActual = actualContent.replace(/\r\n/g, '\n');
    const normalizedExpected = expectedContent.replace(/\r\n/g, '\n');
    if (normalizedActual !== normalizedExpected) {
      throw new Error(`Out-of-sync asset: ${relativeTarget}. Run "node scripts/sync-shared-assets.mjs".`);
    }
    return false;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : null;
  if (existing === expectedContent) {
    return false;
  }
  fs.writeFileSync(targetPath, expectedContent, 'utf8');
  return true;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const checkOnly = args.has('--check');

  if (!fs.existsSync(SOURCES.profiles)) {
    throw new Error(`Missing source film profiles: ${SOURCES.profiles}`);
  }
  if (!fs.existsSync(SOURCES.tokens)) {
    throw new Error(`Missing source design tokens: ${SOURCES.tokens}`);
  }

  const rawProfiles = fs.readFileSync(SOURCES.profiles, 'utf8');
  const parsedProfiles = JSON.parse(rawProfiles);
  if (!parsedProfiles || !Array.isArray(parsedProfiles.profiles) || parsedProfiles.profiles.length === 0) {
    throw new Error('packages/film-profiles/data/profiles.json must define a non-empty "profiles" array');
  }

  const normalizedProfilesContent = rawProfiles.endsWith('\n') ? rawProfiles : `${rawProfiles}\n`;

  const rawTokens = fs.readFileSync(SOURCES.tokens, 'utf8');
  const parsedTokens = JSON.parse(rawTokens);
  const designTokensKt = renderDesignTokensKt(parsedTokens);

  const outputs = [
    [TARGETS.androidProfiles, normalizedProfilesContent],
    [TARGETS.androidCameras, fs.readFileSync(SOURCES.cameras, 'utf8')],
    [TARGETS.androidDesignTokensKt, designTokensKt],
    [TARGETS.webTokensCss, renderTokensCss(parsedTokens)],
    [TARGETS.webTokensTs, renderTokensTs(parsedTokens)],
  ];
  for (const [target, content] of outputs) {
    const changed = syncFile(target, content, checkOnly);
    if (!checkOnly) console.log(`${changed ? 'Updated' : 'Up to date'}: ${path.relative(rootDir, target)}`);
  }
  if (checkOnly) {
    console.log(
      `Shared assets are in sync (${parsedProfiles.profiles.length} film profiles, ${Object.keys(parsedTokens.color).length} colors).`
    );
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(`sync-shared-assets failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
