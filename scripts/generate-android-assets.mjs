#!/usr/bin/env node
/**
 * Generates Android launcher icons and splash screens from public/icon.svg.
 * Run after changing the icon: `npm run android:assets`
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'android/app/src/main/res');
const BACKGROUND = '#0A0A0A';

if (!existsSync(res)) {
  console.error('android/ is missing. Run `npx cap add android` first.');
  process.exit(1);
}

const svg = await readFile(path.join(root, 'public/icon.svg'));
const render = (size) => sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

// Legacy launcher icons (48dp) and adaptive-icon foregrounds (108dp, artwork inside the 72dp safe zone)
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

for (const [density, scale] of Object.entries(densities)) {
  const dir = path.join(res, `mipmap-${density}`);
  const legacy = Math.round(48 * scale);
  const icon = await render(legacy);
  await writeFile(path.join(dir, 'ic_launcher.png'), icon);

  const circle = Buffer.from(
    `<svg width="${legacy}" height="${legacy}"><circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}" fill="#fff"/></svg>`
  );
  await sharp(icon)
    .composite([{ input: circle, blend: 'dest-in' }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_round.png'));

  const canvas = Math.round(108 * scale);
  const artwork = Math.round(72 * scale);
  await sharp({ create: { width: canvas, height: canvas, channels: 4, background: BACKGROUND } })
    .composite([{ input: await render(artwork), gravity: 'center' }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_foreground.png'));
}

await writeFile(
  path.join(res, 'values/ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BACKGROUND}</color>\n</resources>\n`
);

// Splash screens: keep every existing splash.png size, redraw as the lens on the dark background
const splashDirs = (await readdir(res)).filter((dir) => dir === 'drawable' || dir.startsWith('drawable-'));
for (const dir of splashDirs) {
  const file = path.join(res, dir, 'splash.png');
  if (!existsSync(file)) continue;
  const { width, height } = await sharp(file).metadata();
  const logo = Math.round(Math.min(width, height) * 0.28);
  await sharp({ create: { width, height, channels: 4, background: BACKGROUND } })
    .composite([{ input: await render(logo), gravity: 'center' }])
    .png()
    .toFile(file);
}

console.log('Android icons and splash screens generated from public/icon.svg');
