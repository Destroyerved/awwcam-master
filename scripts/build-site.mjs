#!/usr/bin/env node
// Builds the website with the web app inside it: website/ at the root, the app under app/.
//   node scripts/build-site.mjs [--skip-app]      (output: website/dist)
// SITE_BASE is the folder the site is served from, such as /awwcam-master/ on GitHub Pages.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { filmShelf, lookStrip } from '../website/film-shelf.mjs';

const root = path.resolve(import.meta.dirname, '..');
const site = path.join(root, 'website');
const out = path.join(site, 'dist');
const base = `/${(process.env.SITE_BASE ?? '/').split('/').filter(Boolean).join('/')}/`.replace('//', '/');

/** Replaces text that must exist, so a change in a page can't silently break the build. */
function edit(file, pairs) {
  let text = fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path.relative(root, file)}: could not find ${from}`);
    text = text.replaceAll(from, to);
  }
  fs.writeFileSync(file, text);
}

if (!process.argv.includes('--skip-app')) {
  execFileSync('npm', ['run', 'build:web'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    // The app was at the root of the site before, and an installed app is recognised by that id.
    env: { ...process.env, VITE_BASE_PATH: `${base}app/`, VITE_PWA_ID: base },
  });
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const name of ['index.html', 'guide.html', '404.html', 'site.css', 'site.js', 'sw.js', 'images']) {
  fs.cpSync(path.join(site, name), path.join(out, name), { recursive: true });
}
fs.cpSync(path.join(root, 'apps/web/dist'), path.join(out, 'app'), { recursive: true });
fs.copyFileSync(path.join(root, 'apps/web/public/icon.svg'), path.join(out, 'icon.svg'));
// Only the looks of both apps. The pictures of the ones that are only on Android stay out.
const films = JSON.parse(fs.readFileSync(path.join(root, 'packages/film-profiles/data/profiles.json'), 'utf8')).profiles;
for (const id of ['none', ...films.map((film) => film.id)]) {
  fs.cpSync(path.join(root, `packages/film-profiles/pictures/looks/${id}.webp`), path.join(out, `images/looks/${id}.webp`));
}

const modules = path.join(root, 'node_modules');
fs.mkdirSync(path.join(out, 'fonts'));
for (const font of [
  '@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2',
  '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2',
]) {
  fs.copyFileSync(path.join(modules, font), path.join(out, 'fonts', path.basename(font)));
}

const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
edit(path.join(out, 'index.html'), [
  ['<!-- look strip -->', lookStrip(films)],
  ['<!-- film shelf -->', filmShelf(films)],
  ['%VERSION%', version],
]);
// This page is shown for addresses at any depth, so its links need the full path.
edit(path.join(out, '404.html'), [['%BASE%', base]]);
fs.writeFileSync(path.join(out, '.nojekyll'), '');

console.log(`✓ Website ${version} built in website/dist for ${base}`);
