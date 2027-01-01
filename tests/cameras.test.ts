import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const filmDir = path.join(rootDir, 'packages/film-profiles');
const read = (file: string) => fs.readFileSync(path.join(rootDir, file), 'utf8').replaceAll('\r\n', '\n');

interface Profile {
  id: string;
  name: string;
  detail: number;
  format: string;
  aspectRatio: number;
  colorMatrix: number[];
  digital: Record<string, number | number[]>;
  camera?: { year: number; group: string; kind: string; glow: string; frame: string; stampColor: string };
}

const { looks, cameras } = JSON.parse(read('packages/film-profiles/data/cameras.json')) as {
  looks: Profile[];
  cameras: Profile[];
};
const bundled = (JSON.parse(read('packages/film-profiles/data/profiles.json')) as { profiles: Profile[] }).profiles;

/** Makers whose names and models belong to them. Our cameras are only inspired by their time. */
const BRANDS =
  /sony|cyber.?shot|polaroid|canon|nikon|kodak|fuji|instax|olympus|leica|casio|samsung|panasonic|lumix|hasselblad|rollei|pentax|minolta|motorola|razr|holga|lomo|contax|yashica|ricoh|handycam/i;

describe('cameras', () => {
  it('are written by the generator', () => {
    execFileSync(process.execPath, [path.join(filmDir, 'art/cameras.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('reach the Android app unchanged', () => {
    expect(read('apps/android-native/app/src/main/assets/cameras.json')).toBe(
      read('packages/film-profiles/data/cameras.json')
    );
  });

  it('have ids and names of their own, next to the looks of both apps', () => {
    const all = [...bundled, ...looks, ...cameras];
    for (const key of ['id', 'name'] as const) {
      expect(new Set(all.map((profile) => profile[key])).size, key).toBe(all.length);
    }
  });

  it('come with a model, a photo and a picture for every look', () => {
    for (const { id } of cameras) {
      expect(fs.existsSync(path.join(filmDir, `pictures/cameras/${id}.webp`)), `model of ${id}`).toBe(true);
      expect(fs.existsSync(path.join(filmDir, `pictures/shots/${id}.webp`)), `photo by ${id}`).toBe(true);
    }
    for (const { id } of looks) {
      expect(fs.existsSync(path.join(filmDir, `pictures/looks/${id}.webp`)), `picture of ${id}`).toBe(true);
    }
  });

  it('have values the shaders can work with', () => {
    for (const profile of [...looks, ...cameras]) {
      expect(profile.colorMatrix, profile.id).toHaveLength(9);
      expect(profile.detail, profile.id).toBeGreaterThanOrEqual(0);
      for (const [name, value] of Object.entries(profile.digital)) {
        if (name === 'monoTint') expect(value, profile.id).toHaveLength(3);
        else expect(value, `${profile.id} ${name}`).toBeGreaterThanOrEqual(0);
      }
      const [width, height] = profile.format.split(':').map(Number);
      expect(profile.aspectRatio, profile.id).toBeCloseTo(width / height, 2);
    }
    for (const { id, camera } of cameras) {
      expect(camera?.glow, id).toMatch(/^#[0-9A-F]{6}$/i);
      expect(camera?.stampColor, id).toMatch(/^#[0-9A-F]{6}$/i);
      expect(['none', 'instant', 'border'], id).toContain(camera?.frame);
    }
  });

  it('use no names of real makers, not even on the models', () => {
    const texts = [...looks, ...cameras].map((profile) => JSON.stringify(profile));
    for (const text of [...texts, fs.readFileSync(path.join(filmDir, 'art/bodies.js'), 'utf8')]) {
      expect(text.match(BRANDS)?.[0]).toBeUndefined();
    }
  });
});
