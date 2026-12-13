import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  FILM_CATEGORIES,
  FILM_PROFILES,
  getFilmProfileById,
  validateFilmProfileCatalog,
} from '@awwcam/film-profiles';
import { createSyntheticTestChart } from './testChart.js';
import {
  computePsnr,
  computeReferenceMetrics,
  computeRmsDiff,
  processReferenceImage,
} from './referenceProcessor.js';
import type { ReferenceManifest } from './generateFixtures.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(__dirname, '..');
const manifestPath = resolve(packageRoot, 'fixtures/reference-manifest.json');

async function loadPngRgba(filePath: string): Promise<{
  data: Uint8ClampedArray;
  width: number;
  height: number;
}> {
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
    width: info.width,
    height: info.height,
  };
}

describe('@awwcam/image-reference-tests visual regression suite', () => {
  const chart = createSyntheticTestChart();
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as ReferenceManifest;

  it('validates schema compliance for all 18 profiles and manifest completeness', () => {
    const validated = validateFilmProfileCatalog({
      schemaVersion: 1,
      profiles: [...FILM_PROFILES],
    });
    expect(validated.profiles).toHaveLength(18);
    expect(manifest.profiles).toHaveLength(18);

    const manifestIds = manifest.profiles.map((p) => p.id);
    expect(manifestIds).toEqual(FILM_PROFILES.map((p) => p.id));

    const coveredCategories = new Set(FILM_PROFILES.map((p) => p.category));
    for (const category of FILM_CATEGORIES) {
      expect(coveredCategories.has(category)).toBe(true);
    }
  });

  it('produces byte-identical deterministic outputs across repeated runs', () => {
    for (const profile of FILM_PROFILES) {
      const first = processReferenceImage(chart, profile, profile.defaultStrength);
      const second = processReferenceImage(chart, profile, profile.defaultStrength);

      expect(first.metrics.checksum).toBe(second.metrics.checksum);
      expect(Buffer.from(first.data).equals(Buffer.from(second.data))).toBe(true);
    }
  });

  it('matches stored baseline PNG fixtures and reference-manifest.json with PSNR > 45 dB', async () => {
    const savedChart = await loadPngRgba(resolve(packageRoot, manifest.chart.file));
    expect(savedChart.width).toBe(chart.width);
    expect(savedChart.height).toBe(chart.height);
    expect(computePsnr(chart.data, savedChart.data)).toBeGreaterThan(45);
    expect(computeRmsDiff(chart.data, savedChart.data)).toBe(0);

    for (const profile of FILM_PROFILES) {
      const entry = manifest.profiles.find((p) => p.id === profile.id);
      expect(entry).toBeDefined();

      const rendered = processReferenceImage(chart, profile, profile.defaultStrength);
      const fixturePng = await loadPngRgba(resolve(packageRoot, entry!.renderFile));

      const psnr = computePsnr(rendered.data, fixturePng.data);
      const rmsDiff = computeRmsDiff(rendered.data, fixturePng.data);

      expect(psnr).toBeGreaterThan(45);
      expect(rmsDiff).toBe(0);
      expect(rendered.metrics.checksum).toBe(entry!.metrics.checksum);
      expect(rendered.metrics.channelMeans).toEqual(entry!.metrics.channelMeans);
      expect(rendered.metrics.rmsContrast).toBe(entry!.metrics.rmsContrast);
      expect(rendered.metrics.specularHalationEnergy).toBe(entry!.metrics.specularHalationEnergy);
      expect(rendered.metrics.monochromeDelta).toEqual(entry!.metrics.monochromeDelta);
    }
  });

  it('enforces monochrome invariant (|R-G| <= 2, |G-B| <= 2) on non-tinted B&W stocks', () => {
    const monochromeProfiles = FILM_PROFILES.filter((p) => p.monochrome);
    expect(monochromeProfiles.length).toBeGreaterThanOrEqual(2);

    for (const profile of monochromeProfiles) {
      const rendered = processReferenceImage(chart, profile, 1.0);
      expect(rendered.metrics.monochromeDelta.maxRG).toBeLessThanOrEqual(2);
      expect(rendered.metrics.monochromeDelta.maxGB).toBeLessThanOrEqual(2);
      expect(rendered.metrics.monochromeDelta.maxDiff).toBeLessThanOrEqual(2);
    }
  });

  it('produces clear halation/bloom energy boost around specular highlights on neon-night and sunday-200', () => {
    const rawMetrics = computeReferenceMetrics(
      chart.data,
      chart.width,
      chart.height,
      chart.specularTarget
    );

    const ccdBaseline = processReferenceImage(chart, getFilmProfileById('ccd-03'), 1.0);
    const sunday200Profile = getFilmProfileById('film-07');
    const neonNightProfile = getFilmProfileById('film-10');

    const sunday200 = processReferenceImage(chart, sunday200Profile, 1.0);
    const neonNight = processReferenceImage(chart, neonNightProfile, 1.0);

    const sunday200NoGlow = processReferenceImage(
      chart,
      {
        ...sunday200Profile,
        halation: { ...sunday200Profile.halation, strength: 0 },
        bloom: { ...sunday200Profile.bloom, strength: 0 },
      },
      1.0
    );
    const neonNightNoGlow = processReferenceImage(
      chart,
      {
        ...neonNightProfile,
        halation: { ...neonNightProfile.halation, strength: 0 },
        bloom: { ...neonNightProfile.bloom, strength: 0 },
      },
      1.0
    );

    expect(rawMetrics.specularHalationEnergy).toBeLessThan(0.001);
    expect(sunday200.metrics.specularHalationEnergy).toBeGreaterThan(
      ccdBaseline.metrics.specularHalationEnergy * 5
    );
    expect(sunday200.metrics.specularHalationEnergy).toBeGreaterThan(
      sunday200NoGlow.metrics.specularHalationEnergy + 0.01
    );

    expect(neonNight.metrics.specularHalationEnergy).toBeGreaterThan(
      sunday200.metrics.specularHalationEnergy * 2
    );
    expect(neonNight.metrics.specularHalationEnergy).toBeGreaterThan(
      neonNightNoGlow.metrics.specularHalationEnergy + 0.04
    );
    expect(neonNight.metrics.specularHalationEnergy).toBeGreaterThan(0.04);
  });

  it('preserves identity at strength = 0 and produces zero NaN or out-of-range pixels', () => {
    for (const profile of FILM_PROFILES) {
      const identityRender = processReferenceImage(chart, profile, 0.0);
      const psnr = computePsnr(chart.data, identityRender.data);
      const rmsDiff = computeRmsDiff(chart.data, identityRender.data);

      expect(psnr).toBeGreaterThan(45);
      expect(rmsDiff).toBeLessThan(0.005);
      expect(identityRender.metrics.nanCount).toBe(0);
      expect(identityRender.metrics.outOfRangeCount).toBe(0);

      for (const strength of [0.5, 1.0]) {
        const rendered = processReferenceImage(chart, profile, strength);
        expect(rendered.metrics.nanCount).toBe(0);
        expect(rendered.metrics.outOfRangeCount).toBe(0);
      }
    }
  });
});
