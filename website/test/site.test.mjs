// Checks the built website: run `npm run build:site` first.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, 'website/dist');
const read = (file) => fs.readFileSync(path.join(dist, file), 'utf8');
const PAGES = ['index.html', 'guide.html', '404.html'];
const REPO = 'https://github.com/Destroyerved/awwcam-master';
// Where the site was built for, such as /awwcam-master/ on GitHub Pages
const BASE = read('404.html').match(/<base href="([^"]+)"/)[1];

const attributes = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((match) => match[1]);
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];

test('every link and picture on the site leads somewhere', () => {
  for (const page of PAGES) {
    const html = read(page);
    for (const address of [...attributes(html, 'href'), ...attributes(html, 'src')]) {
      if (/^https?:/.test(address)) continue;
      const [file, anchor] = address.replaceAll('&amp;', '&').split('#');
      const pathOnly = file.split('?')[0];
      const name = pathOnly.startsWith(BASE) ? pathOnly.slice(BASE.length) : pathOnly;
      const target = path.join(dist, name === '' || name.endsWith('/') ? `${name}index.html` : name);
      assert.ok(fs.existsSync(target), `${page}: ${address} does not exist`);
      if (anchor) {
        const place = file ? fs.readFileSync(target, 'utf8') : html;
        assert.ok(place.includes(`id="${anchor}"`), `${page}: there is no place called #${anchor}`);
      }
    }
  }
});

test('downloads have the names that a release gives them', () => {
  const release = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  const downloads = PAGES.flatMap((page) => attributes(read(page), 'href')).filter((link) => link.includes('/releases/latest/download/'));
  assert.ok(downloads.length > 0);
  for (const link of downloads) {
    assert.ok(link.startsWith(`${REPO}/releases/latest/download/`), link);
    assert.ok(release.includes(link.split('/').pop()), `The release workflow makes no ${link.split('/').pop()}`);
  }
});

test('pictures have a size and a description', () => {
  for (const page of PAGES) {
    for (const image of tags(read(page), 'img')) {
      assert.match(image, /\salt="/, `${page}: ${image}`);
      assert.match(image, /\swidth="\d+" height="\d+"/, `${page}: ${image}`);
    }
  }
});

test('the site loads nothing from other websites', () => {
  for (const page of PAGES) {
    const html = read(page);
    const loaded = [...attributes(html, 'src'), ...tags(html, 'link').flatMap((tag) => attributes(tag, 'href'))];
    assert.deepEqual(loaded.filter((address) => /^(https?:)?\/\//.test(address)), [], page);
  }
  assert.doesNotMatch(read('site.css'), /url\(["']?(https?:)?\/\//);
  assert.doesNotMatch(read('site.js'), /https?:\/\//);
});

test('every look of the apps is on the page, on the camera and with both pictures', () => {
  const films = JSON.parse(fs.readFileSync(path.join(root, 'packages/film-profiles/data/profiles.json'), 'utf8'));
  const home = read('index.html');
  const all = films.profiles ?? films;
  assert.ok(home.includes(`<h2>${all.length} looks`), 'The number of looks in the heading');
  for (const { id } of all) {
    assert.ok(home.includes(`value="${id}"`), `${id} is missing on the camera`);
    assert.ok(home.includes(`app/?demo=1&amp;look=${id}"`), `${id} is missing in the list`);
    for (const scene of ['table', 'street']) {
      assert.ok(fs.existsSync(path.join(dist, `images/shot/${scene}-${id}.webp`)), `${id} has no ${scene} picture`);
    }
  }
  for (const scene of ['table', 'street']) assert.ok(fs.existsSync(path.join(dist, `images/shot/${scene}-none.webp`)));
});

test('the build filled in everything', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(read('index.html').includes(`Version ${version}`));
  for (const page of PAGES) assert.doesNotMatch(read(page), /%[A-Z]+%|<!-- (look strip|film shelf) -->/, page);
});

test('the web app is inside, and an app installed at the old address stays the same app', () => {
  const manifest = JSON.parse(read('app/manifest.webmanifest'));
  assert.ok(manifest.start_url.endsWith('/app/'));
  assert.equal(manifest.scope, manifest.start_url);
  assert.equal(`${manifest.id}app/`, manifest.start_url);
  assert.ok(fs.existsSync(path.join(dist, 'app/sw.js')));
  assert.match(read('index.html'), /display-mode: standalone/);
  assert.match(read('sw.js'), /awwcam-doorway/);
});
