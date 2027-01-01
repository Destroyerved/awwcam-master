#!/usr/bin/env node
// Checks a signed APK on a connected device or emulator: it installs, starts and takes a photo.
//   node scripts/check-android-app.mjs new.apk [older.apk]
// With an older APK it installs that one first, so it also proves that people can update.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const APP = 'app.awwcam.nativecamera';
const PHOTOS = '/sdcard/Pictures/Awwcam';
const [newApk, oldApk] = process.argv.slice(2);
if (!newApk) {
  console.error('Usage: node scripts/check-android-app.mjs new.apk [older.apk]');
  process.exit(1);
}

const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 1e8, timeout: 180_000 });
const shell = (command) => adb('shell', command).replaceAll('\r', '');

async function until(what, seconds, probe) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const found = await probe();
    if (found) return found;
    if (Date.now() > end) throw new Error(`Waited ${seconds} seconds for ${what}.`);
    await sleep(1000);
  }
}

/** Middle of the first thing on screen with this description, or null. */
function find(description) {
  let screen;
  try {
    screen = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
  } catch {
    return null; // the screen was still changing
  }
  const node = screen.match(/<node [^>]*>/g)?.find((text) => text.includes(`content-desc="${description}"`));
  const bounds = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number);
  return bounds ? { x: (bounds[0] + bounds[2]) >> 1, y: (bounds[1] + bounds[3]) >> 1 } : null;
}

const photos = () => shell(`ls ${PHOTOS} 2>/dev/null || true`).split('\n').filter((name) => /\.jpe?g$/.test(name));
const version = () => shell(`dumpsys package ${APP}`).match(/versionName=(\S+)/)?.[1];
const pid = () => shell(`pidof ${APP} || true`).trim();

async function takePhoto() {
  shell(`pm grant ${APP} android.permission.CAMERA`);
  shell(`am start -W -n ${APP}/${APP}.ui.MainActivity`);
  const shutter = await until('the camera screen', 90, () => find('Take photo'));
  await sleep(5000);
  const before = photos();
  shell(`input tap ${shutter.x} ${shutter.y}`);
  const name = await until('a saved photo', 90, () => photos().find((photo) => !before.includes(photo)));
  fs.writeFileSync('check-screen.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
  adb('pull', `${PHOTOS}/${name}`, 'check-photo.jpg');
  const size = fs.statSync('check-photo.jpg').size;
  if (size < 10_000) throw new Error(`The photo is only ${size} bytes.`);
  if (!pid()) throw new Error('The app closed after the photo.');
  console.log(`✓ Took ${name}, ${Math.round(size / 1024)} KB`);
}

try {
  shell('logcat -c');
  // On a slow emulator, "Pixel Launcher isn't responding" would cover the app. If Awwcam itself
  // hangs or closes, there is no photo.
  shell('settings put global hide_error_dialogs 1');
  if (oldApk) {
    adb('install', oldApk);
    console.log(`✓ Installed ${version()}`);
    adb('install', '-r', newApk);
    console.log(`✓ Updated it to ${version()}`);
  } else {
    adb('install', newApk);
    console.log(`✓ Installed ${version()}`);
  }
  await takePhoto();
} catch (err) {
  console.error(`✗ ${err.stderr || err.message}`);
  try {
    fs.writeFileSync('check-screen.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 }));
    console.error(shell('logcat -d -b crash').slice(-4000));
  } catch {
    // No device left to ask
  }
  process.exit(1);
}
