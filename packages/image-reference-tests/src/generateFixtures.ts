import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { FILM_PROFILES } from '@awwcam/film-profiles';
import { createSyntheticTestChart } from './testChart.js';
import {
  processReferenceImage,
  type ReferenceProcessingMetrics,
} from './referenceProcessor.js';

export interface ReferenceManifestProfileEntry {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string;
  readonly engineGroup: 'ccd' | 'film';
  readonly monochrome: boolean;
  readonly defaultStrength: number;
  readonly renderFile: string;
  readonly metrics: ReferenceProcessingMetrics;
}

export interface ReferenceManifest {
  readonly schemaVersion: number;
  readonly chart: {
    readonly width: number;
    readonly height: number;
    readonly sha256: string;
    readonly file: string;
  };
  readonly profiles: ReadonlyArray<ReferenceManifestProfileEntry>;
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(__dirname, '..');
const fixturesDir = resolve(packageRoot, 'fixtures');
const rendersDir = resolve(fixturesDir, 'renders');

async function saveRgbaPng(
  filePath: string,
  data: Uint8ClampedArray,
  width: number,
  height: number
): Promise<void> {
  await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toFile(filePath);
}

export async function generateReferenceFixtures(): Promise<ReferenceManifest> {
  mkdirSync(rendersDir, { recursive: true });

  const chart = createSyntheticTestChart();
  const chartPath = resolve(fixturesDir, 'chart.png');
  await saveRgbaPng(chartPath, chart.data, chart.width, chart.height);

  const chartSha256 = createHash('sha256')
    .update(Buffer.from(chart.data.buffer, chart.data.byteOffset, chart.data.byteLength))
    .digest('hex');

  const entries: ReferenceManifestProfileEntry[] = [];

  for (const profile of FILM_PROFILES) {
    const rendered = processReferenceImage(chart, profile, profile.defaultStrength);
    const renderRelative = `fixtures/renders/${profile.id}.png`;
    await saveRgbaPng(
      resolve(packageRoot, renderRelative),
      rendered.data,
      rendered.width,
      rendered.height
    );

    entries.push({
      id: profile.id,
      code: profile.code,
      name: profile.name,
      category: profile.category,
      engineGroup: profile.engineGroup,
      monochrome: profile.monochrome,
      defaultStrength: profile.defaultStrength,
      renderFile: renderRelative,
      metrics: rendered.metrics,
    });
  }

  const manifest: ReferenceManifest = {
    schemaVersion: 1,
    chart: {
      width: chart.width,
      height: chart.height,
      sha256: chartSha256,
      file: 'fixtures/chart.png',
    },
    profiles: entries,
  };

  writeFileSync(
    resolve(fixturesDir, 'reference-manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );

  return manifest;
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  generateReferenceFixtures()
    .then((manifest) => {
      console.log(
        `Generated ${manifest.profiles.length} reference fixtures and baseline manifest.`
      );
    })
    .catch((err) => {
      console.error('Failed to generate reference fixtures:', err);
      process.exitCode = 1;
    });
}
