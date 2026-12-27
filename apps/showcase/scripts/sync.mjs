#!/usr/bin/env node
// Copies the looks, the film shader, the pictures and the fonts from the apps into this site, so the
// site shows exactly what the apps do and can still be built from its own folder.
//   npm run sync              copy everything
//   npm run sync -- --check   only say whether something is out of date
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const site = path.resolve(import.meta.dirname, '..');
const repo = path.resolve(site, '../..');
const check = process.argv.includes('--check');
const stale = [];

const text = (file) => fs.readFileSync(path.join(repo, file), 'utf8').replaceAll('\r\n', '\n');

function put(target, content) {
  const file = path.join(site, target);
  const old = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const same = old && (typeof content === 'string' ? old.toString('utf8').replaceAll('\r\n', '\n') === content : old.equals(content));
  if (same) return;
  stale.push(target);
  if (check) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
const copy = (from, to) => put(to, fs.readFileSync(path.join(repo, from)));

const { profiles } = JSON.parse(text('packages/film-profiles/data/profiles.json'));
const looks = profiles.map((film) => ({
  id: film.id,
  name: film.name,
  description: film.description,
  engineGroup: film.engineGroup,
  colorMatrix: film.colorMatrix,
  whiteBalance: film.whiteBalance,
  toneCurve: film.toneCurve,
  contrast: film.contrast,
  saturation: film.saturation,
  highlightResponse: film.highlightResponse,
  shadowResponse: film.shadowResponse,
  halation: film.halation,
  bloom: film.bloom,
  vignette: film.vignette,
  lightLeak: film.lightLeak,
  shadowTint: film.shadowTint,
  highlightTint: film.highlightTint,
  sharpening: film.sharpening,
  noise: film.noise,
  jpegStrength: film.jpegStrength,
  lensDistortion: film.lensDistortion,
  chromaticAberration: film.chromaticAberration,
  flashProfile: film.flashProfile,
  monochrome: film.monochrome,
  defaultStrength: film.defaultStrength,
}));
put('lib/film/looks.json', `${JSON.stringify(looks, null, 1)}\n`);
put('lib/film/shader.ts', `// Copied from apps/web/src/rendering/shaders/base.frag.ts by "npm run sync". Change it there.\n${text('apps/web/src/rendering/shaders/base.frag.ts')}`);

for (const { id } of looks) copy(`packages/film-profiles/pictures/looks/${id}.webp`, `public/looks/${id}.webp`);
for (const scene of ['table', 'street']) copy(`apps/web/src/capture/demo/${scene}.webp`, `public/scenes/${scene}.webp`);
for (const screen of ['swipe', 'edit', 'gallery']) copy(`website/images/app/${screen}.webp`, `public/app/${screen}.webp`);
for (const place of ['app', 'public']) copy('apps/web/public/icon.svg', `${place}/icon.svg`);
for (const font of check ? [] : ['unbounded', 'figtree']) {
  // The fonts are only there after "npm ci" in the root folder. An older version of them is fine, so --check skips them
  const file = `node_modules/@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`;
  if (fs.existsSync(path.join(repo, file))) copy(file, `app/fonts/${font}.woff2`);
}

if (check && stale.length) {
  console.error(`Out of date, run "npm run sync" in apps/showcase:\n  ${stale.join('\n  ')}`);
  process.exit(1);
}
console.log(stale.length ? `Copied ${stale.length} files` : 'Everything is up to date');
