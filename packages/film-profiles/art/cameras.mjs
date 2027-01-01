#!/usr/bin/env node
/**
 * The cameras and the newer looks of the Android app, written down short.
 * Running this file fills in every value and writes ../data/cameras.json:
 *
 *   node packages/film-profiles/art/cameras.mjs && node scripts/sync-shared-assets.mjs
 *
 * `detail` is how many pixels the short side of the picture really has before it is saved,
 * which is what makes an old camera look old: noise and soft edges grow with the pixels.
 */
import console from 'node:console';
import fs from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const STAGES = [
  'colorMatrix', 'whiteBalance', 'toneCurve', 'halation', 'bloom', 'grain', 'vignette', 'lightLeak',
  'chromaticAberration', 'lensDistortion', 'sharpening', 'jpegArtifacts', 'dateStamp',
];
const RATIOS = { '4:3': 4 / 3, '3:2': 1.5, '1:1': 1, '16:9': 16 / 9, '3:4': 0.75, '4:5': 0.8, '1.43:1': 1.43 };

const BLANK = {
  colorMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  whiteBalance: [1, 1, 1],
  toneCurve: { blackPoint: 0, whitePoint: 1, gamma: 1, shadows: 0, midtones: 0, highlights: 0, fade: 0 },
  contrast: 1,
  saturation: 1,
  highlightResponse: 1,
  shadowResponse: 0,
  grain: { amount: 0, size: 1, roughness: 0.5 },
  halation: { strength: 0, threshold: 0.85, radius: 8, color: [1, 0.32, 0.12] },
  bloom: { strength: 0, threshold: 0.85, radius: 8 },
  vignette: { strength: 0, radius: 0.55, softness: 0.45 },
  lightLeak: { strength: 0, color: [1, 0.45, 0.15], corner: 0 },
  shadowTint: [0, 0, 0],
  highlightTint: [0, 0, 0],
  sharpening: 0,
  noise: 0,
  jpegStrength: 0,
  lensDistortion: 0,
  chromaticAberration: 0,
  flashProfile: 0,
  dateStampSupport: true,
  monochrome: false,
  lutRef: null,
  defaultStrength: 1,
  supportedStages: STAGES,
  detail: 0,
  digital: { softness: 0, chromaNoise: 0, bleed: 0, smear: 0, scanlines: 0, flicker: 0, monoTint: [1, 1, 1] },
};
const merge = (base, over) => {
  const out = structuredClone(base);
  for (const [key, value] of Object.entries(over)) {
    out[key] = value && typeof value === 'object' && !Array.isArray(value) ? { ...out[key], ...value } : value;
  }
  return out;
};
const title = (code, name) => `${code} — ${name.toUpperCase()}`;

function camera(id, name, year, group, kind, description, format, art, values) {
  const code = String(year);
  return {
    id, code, name: name.toUpperCase(), title: title(code, name), mark: id,
    category: values.monochrome ? 'black-and-white' : { digicam: 'retro', dslr: 'natural', instant: 'vintage', film: 'analog', vintage: 'vintage', video: 'cinematic' }[group],
    engineGroup: ['digicam', 'dslr'].includes(group) ? 'ccd' : 'film',
    description, aspectRatio: RATIOS[format], format,
    ...merge(BLANK, values),
    swatch: { background: art.glow, label: name.toUpperCase().slice(0, 16), ink: '#F5F5F0' },
    camera: { year, group, kind, glow: art.glow, frame: art.frame ?? 'none', stampColor: art.stamp ?? '#FF8A24' },
  };
}

function look(code, id, name, mark, category, description, format, background, values) {
  return {
    id, code, name, title: title(code, name), mark, category,
    engineGroup: id.startsWith('ccd') ? 'ccd' : 'film',
    description, aspectRatio: RATIOS[format], format,
    ...merge(BLANK, values),
    swatch: { background, label: name.slice(0, 16), ink: '#F5F5F0' },
  };
}

export const cameras = [
  // ── Digicams ──────────────────────────────────────────────────────────────
  camera('cam-steel-shot', 'Steel Shot', 2004, 'digicam', '5 MP pocket digicam',
    'Icy whites, hard flash and a little purple on the edges. The 2004 night-out camera.', '4:3', { glow: '#8FB7E8' }, {
      whiteBalance: [0.97, 1, 1.1], colorMatrix: [1.1, -0.06, -0.02, -0.03, 1.06, -0.01, -0.04, 0, 1.12],
      toneCurve: { midtones: 0.14, highlights: 0.16, shadows: -0.06 }, contrast: 1.2, saturation: 1.14,
      sharpening: 0.75, noise: 0.05, jpegStrength: 0.1, chromaticAberration: 0.005, flashProfile: 0.34,
      vignette: { strength: 0.14 }, bloom: { strength: 0.1, threshold: 0.9, radius: 10 }, highlightTint: [0.01, 0, 0.03],
      detail: 1200, digital: { softness: 0.5, chromaNoise: 0.07, smear: 0.14 },
    }),
  camera('cam-bubblegum', 'Bubblegum Slim', 2006, 'digicam', '6 MP card-size digicam',
    'Glowy skin, pink cheeks and bright skies. Made for mirror selfies.', '4:3', { glow: '#FF8FBE' }, {
      whiteBalance: [1.06, 0.99, 1.02], colorMatrix: [1.12, -0.04, -0.02, -0.03, 1.06, -0.02, 0, -0.04, 1.08],
      toneCurve: { midtones: 0.24, highlights: 0.1, shadows: 0.08 }, contrast: 1.12, saturation: 1.24,
      sharpening: 0.5, noise: 0.03, jpegStrength: 0.08, chromaticAberration: 0.003, flashProfile: 0.24,
      bloom: { strength: 0.26, threshold: 0.8, radius: 14 }, highlightTint: [0.03, 0, 0.015], vignette: { strength: 0.08 },
      detail: 1300, digital: { softness: 0.7, chromaNoise: 0.05 },
    }),
  camera('cam-weekend-zoom', 'Weekend Zoom', 2005, 'digicam', '4 MP family digicam',
    'Warm, sunny and a bit too sharp, like every holiday folder from 2005.', '4:3', { glow: '#F4C27A' }, {
      whiteBalance: [1.07, 1.01, 0.92], colorMatrix: [1.1, -0.03, -0.03, -0.02, 1.08, -0.04, -0.03, -0.02, 1.06],
      toneCurve: { midtones: 0.1, highlights: 0.12 }, contrast: 1.18, saturation: 1.2,
      sharpening: 1, noise: 0.04, jpegStrength: 0.14, chromaticAberration: 0.004, flashProfile: 0.18, lensDistortion: 0.03,
      vignette: { strength: 0.16 }, detail: 1150, digital: { softness: 0.3, chromaNoise: 0.06 },
    }),
  camera('cam-twist', 'Twist Cam', 2000, 'digicam', '3 MP swivel digicam',
    'Greenish shadows and pale skin from the year 2000. Strange and great.', '4:3', { glow: '#9FD6C4', stamp: '#FFC93A' }, {
      whiteBalance: [0.95, 1.05, 0.98], colorMatrix: [1, 0.02, -0.02, -0.04, 1.08, 0, 0.02, 0.02, 0.94],
      toneCurve: { midtones: 0.06, shadows: 0.1, fade: 0.03 }, contrast: 1.12, saturation: 0.86,
      sharpening: 0.9, noise: 0.06, jpegStrength: 0.2, chromaticAberration: 0.006, flashProfile: 0.22, lensDistortion: 0.05,
      shadowTint: [-0.01, 0.018, 0.01], vignette: { strength: 0.2 }, detail: 960, digital: { softness: 0.5, chromaNoise: 0.09, smear: 0.1 },
    }),
  camera('cam-disk', 'Disk Cam', 1998, 'digicam', '0.8 MP, saves on a floppy disk',
    'Chunky pixels and hazy color. The first digital photos, as they really were.', '4:3', { glow: '#B7B3D9', stamp: '#FFC93A' }, {
      whiteBalance: [1.02, 1, 1.02], colorMatrix: [0.98, 0.03, 0, 0.01, 1, 0, 0.02, 0.03, 0.95],
      toneCurve: { midtones: 0.08, highlights: 0.2, shadows: 0.12, fade: 0.05 }, contrast: 1.08, saturation: 0.78,
      sharpening: 1.1, noise: 0.07, jpegStrength: 0.42, chromaticAberration: 0.008, flashProfile: 0.2, lensDistortion: 0.06,
      bloom: { strength: 0.18, threshold: 0.82, radius: 10 }, vignette: { strength: 0.18 },
      detail: 560, digital: { softness: 0.4, chromaNoise: 0.1, smear: 0.3, bleed: 0.35 },
    }),
  camera('cam-long-zoom', 'Long Zoom', 2007, 'digicam', '7 MP superzoom',
    'Punchy and crisp, with purple edges where the light is hard. The dad-at-the-concert camera.', '4:3', { glow: '#9AA3B8' }, {
      whiteBalance: [1, 1, 1.03], colorMatrix: [1.12, -0.06, -0.02, -0.04, 1.1, -0.04, -0.02, -0.05, 1.12],
      toneCurve: { shadows: -0.12, highlights: 0.08 }, contrast: 1.26, saturation: 1.16,
      sharpening: 1.05, noise: 0.05, jpegStrength: 0.1, chromaticAberration: 0.009, vignette: { strength: 0.2 },
      detail: 1400, digital: { softness: 0.2, chromaNoise: 0.07 },
    }),
  camera('cam-splash', 'Splash Cam', 2008, 'digicam', '8 MP waterproof digicam',
    'Pool blue, sun glare and wet-lens softness. Summer 2008 in one button.', '4:3', { glow: '#56C7F2' }, {
      whiteBalance: [0.95, 1.03, 1.1], colorMatrix: [1.06, -0.02, 0, -0.02, 1.08, 0.02, -0.06, 0.06, 1.14],
      toneCurve: { midtones: 0.2, highlights: 0.2 }, contrast: 1.14, saturation: 1.34,
      sharpening: 0.6, noise: 0.03, jpegStrength: 0.08, chromaticAberration: 0.004, lensDistortion: 0.08,
      bloom: { strength: 0.3, threshold: 0.84, radius: 16 }, vignette: { strength: 0.1 },
      detail: 1300, digital: { softness: 0.8, chromaNoise: 0.04 },
    }),

  // ── DSLRs and friends ─────────────────────────────────────────────────────
  camera('cam-campus', 'Campus DSLR', 2004, 'dslr', '6 MP starter DSLR',
    'Clean and honest with soft highlights. What the one friend with a real camera shot.', '3:2', { glow: '#B9B2A8' }, {
      whiteBalance: [1.03, 1, 0.97], colorMatrix: [1.06, -0.03, -0.01, -0.02, 1.05, -0.02, -0.02, -0.02, 1.05],
      toneCurve: { midtones: 0.05, shadows: -0.05, highlights: -0.05 }, contrast: 1.12, saturation: 1.06,
      sharpening: 0.4, noise: 0.015, vignette: { strength: 0.12 }, highlightTint: [0.01, 0.005, -0.01],
      detail: 1800, digital: { softness: 0.2, chromaNoise: 0.02 },
    }),
  camera('cam-studio', 'Studio DSLR', 2009, 'dslr', '21 MP full-frame DSLR',
    'Deep color, creamy skin and dark corners from a fast portrait lens.', '3:2', { glow: '#C9A06A' }, {
      whiteBalance: [1.05, 1, 0.95], colorMatrix: [1.1, -0.06, -0.02, -0.02, 1.06, -0.02, -0.02, -0.04, 1.08],
      toneCurve: { midtones: 0.12, shadows: -0.14, highlights: -0.06 }, contrast: 1.2, saturation: 1.1,
      sharpening: 0.3, vignette: { strength: 0.34, radius: 0.6, softness: 0.6 }, bloom: { strength: 0.12, threshold: 0.88, radius: 18 },
      highlightTint: [0.02, 0.008, -0.012], shadowTint: [0, 0.004, 0.012], detail: 3000,
    }),
  camera('cam-cream', 'Cream Mirrorless', 2011, 'dslr', '12 MP retro mirrorless',
    'Airy, pastel and bright. The camera of every travel blog in 2011.', '3:2', { glow: '#E9D3B4' }, {
      whiteBalance: [1.03, 1, 0.99], colorMatrix: [1.02, 0, 0, 0, 1.02, 0, 0, 0.02, 1],
      toneCurve: { midtones: 0.22, shadows: 0.2, highlights: 0.02, fade: 0.06 }, contrast: 1, saturation: 0.94,
      sharpening: 0.3, bloom: { strength: 0.14, threshold: 0.82, radius: 16 }, highlightTint: [0.02, 0.01, 0], shadowTint: [0, 0.008, 0.014],
      detail: 2400,
    }),

  // ── Instant ───────────────────────────────────────────────────────────────
  camera('cam-sunset', 'Sunset Instant', 1977, 'instant', 'Instant camera, square prints',
    'Creamy, low contrast and a little too warm, in a white print with a wide bottom.', '1:1', { glow: '#F2A65A', frame: 'instant' }, {
      whiteBalance: [1.07, 1.01, 0.88], colorMatrix: [1.02, 0.04, -0.02, 0, 0.99, 0.02, 0.02, 0.06, 0.88],
      toneCurve: { shadows: 0.2, midtones: 0.08, highlights: -0.08, fade: 0.09 }, contrast: 0.98, saturation: 0.94,
      grain: { amount: 0.03, size: 2, roughness: 0.7 }, vignette: { strength: 0.3, radius: 0.5, softness: 0.55 },
      shadowTint: [0.01, 0.02, 0.03], highlightTint: [0.03, 0.015, -0.02], bloom: { strength: 0.16, threshold: 0.78, radius: 14 },
      flashProfile: 0.14, detail: 1100, digital: { softness: 1.1 },
    }),
  camera('cam-leather-fold', 'Leather Fold', 1972, 'instant', 'Folding instant SLR',
    'Faded blues, golden skin and a dreamy softness. In a white print, too.', '1:1', { glow: '#B5794A', frame: 'instant' }, {
      whiteBalance: [0.97, 1.03, 0.95], colorMatrix: [0.96, 0.06, 0, 0.03, 0.97, 0.03, 0.02, 0.12, 0.9],
      toneCurve: { shadows: 0.22, midtones: 0.08, highlights: -0.1, fade: 0.1 }, contrast: 0.96, saturation: 0.78,
      grain: { amount: 0.035, size: 2.2, roughness: 0.7 }, vignette: { strength: 0.36, radius: 0.5, softness: 0.6 },
      shadowTint: [-0.01, 0.03, 0.05], highlightTint: [0.04, 0.035, -0.02], bloom: { strength: 0.24, threshold: 0.74, radius: 16 },
      detail: 1000, digital: { softness: 1.5 },
    }),
  camera('cam-mini-instant', 'Mini Instant', 2012, 'instant', 'Mini instant camera',
    'Bright faces, mint shadows and a tiny white print to stick on your mirror.', '3:4', { glow: '#A6E3E0', frame: 'instant' }, {
      whiteBalance: [1, 1.01, 1.03], colorMatrix: [1.06, -0.01, -0.01, -0.01, 1.03, 0, 0, 0.03, 1],
      toneCurve: { shadows: 0.06, midtones: 0.2, highlights: 0.12, fade: 0.05 }, contrast: 1.14, saturation: 1.06,
      grain: { amount: 0.025, size: 1.8, roughness: 0.7 }, vignette: { strength: 0.28, radius: 0.55, softness: 0.5 },
      shadowTint: [-0.012, 0.018, 0.02], highlightTint: [0.015, 0.01, 0], flashProfile: 0.4, detail: 1000, digital: { softness: 0.9 },
    }),

  // ── Film cameras ──────────────────────────────────────────────────────────
  camera('cam-party', 'Party Disposable', 1999, 'film', 'Disposable with flash',
    'Blown-out flash, black background, red cheeks. You get 27 tries.', '3:2', { glow: '#FFCF3F' }, {
      whiteBalance: [1.06, 1, 0.94], colorMatrix: [1.12, -0.03, -0.03, -0.03, 1.06, 0, -0.03, 0, 1.02],
      toneCurve: { shadows: -0.12, midtones: 0.1, highlights: 0.12, fade: 0.035 }, contrast: 1.24, saturation: 1.2,
      grain: { amount: 0.085, size: 1.7, roughness: 0.7 }, vignette: { strength: 0.42, radius: 0.5, softness: 0.5 },
      shadowTint: [0, 0.014, 0.012], highlightTint: [0.02, 0.008, 0], flashProfile: 0.72, lensDistortion: 0.06,
      chromaticAberration: 0.006, halation: { strength: 0.22, threshold: 0.84, radius: 10 }, detail: 1300, digital: { softness: 1.1 },
    }),
  camera('cam-night-compact', 'Night Compact', 1996, 'film', 'Pocket film camera',
    'Glossy flash portraits with deep shadows. Every 90s backstage photo.', '3:2', { glow: '#6E7C96' }, {
      whiteBalance: [1.02, 1, 0.99], colorMatrix: [1.1, -0.05, -0.02, -0.04, 1.08, -0.02, -0.02, -0.03, 1.08],
      toneCurve: { shadows: -0.18, midtones: 0.12, highlights: 0.02 }, contrast: 1.26, saturation: 1.12,
      grain: { amount: 0.055, size: 1.4, roughness: 0.6 }, vignette: { strength: 0.3, radius: 0.55, softness: 0.5 },
      shadowTint: [0, 0.01, 0.018], flashProfile: 0.5, halation: { strength: 0.18, threshold: 0.86, radius: 9 }, detail: 1800, digital: { softness: 0.4 },
    }),
  camera('cam-classic-slr', 'Classic SLR', 1982, 'film', '35mm film SLR',
    'Warm color film with fine grain and a gentle red glow around lights.', '3:2', { glow: '#D98E5F' }, {
      whiteBalance: [1.05, 1, 0.93], colorMatrix: [1.06, -0.01, -0.02, -0.01, 1.03, 0, -0.02, 0.03, 0.98],
      toneCurve: { shadows: 0.04, midtones: 0.06, highlights: -0.1, fade: 0.03 }, contrast: 1.1, saturation: 1.08,
      grain: { amount: 0.06, size: 1.5, roughness: 0.6 }, vignette: { strength: 0.22 },
      halation: { strength: 0.3, threshold: 0.84, radius: 12 }, shadowTint: [0, 0.01, 0.012], highlightTint: [0.02, 0.01, -0.01], detail: 2000,
    }),
  camera('cam-half-frame', 'Half Frame', 1963, 'film', 'Half-frame 35mm camera',
    'Small upright pictures with big grain and soft pastel color.', '3:4', { glow: '#A9C6A4' }, {
      whiteBalance: [1.05, 1.01, 0.94], colorMatrix: [1, 0.02, 0, 0, 1.01, 0, 0, 0.05, 0.94],
      toneCurve: { shadows: 0.14, midtones: 0.06, highlights: -0.12, fade: 0.07 }, contrast: 1.04, saturation: 0.9,
      grain: { amount: 0.11, size: 2.2, roughness: 0.75 }, vignette: { strength: 0.3 }, shadowTint: [0, 0.018, 0.014],
      highlightTint: [0.025, 0.014, -0.01], halation: { strength: 0.16, threshold: 0.82, radius: 10 }, detail: 1200, digital: { softness: 0.8 },
    }),
  camera('cam-toy', 'Plastic Toy', 1985, 'film', 'Plastic medium-format camera',
    'Light leaks, wild corners and colors that do what they want.', '1:1', { glow: '#5FD0B8' }, {
      whiteBalance: [1.04, 1.02, 0.92], colorMatrix: [1.16, -0.06, -0.02, -0.05, 1.14, -0.02, -0.04, 0.04, 1.06],
      toneCurve: { shadows: -0.1, midtones: 0.1, highlights: 0.1 }, contrast: 1.3, saturation: 1.34,
      grain: { amount: 0.06, size: 1.8, roughness: 0.7 }, vignette: { strength: 0.8, radius: 0.45, softness: 0.5 },
      lightLeak: { strength: 0.34, color: [1, 0.36, 0.12], corner: 1 }, shadowTint: [-0.01, 0.02, 0.04], highlightTint: [0.03, 0.02, -0.03],
      lensDistortion: 0.12, chromaticAberration: 0.009, detail: 1100, digital: { softness: 1.6 },
    }),
  camera('cam-pocket-110', 'Pocket 110', 1975, 'film', 'Tiny cartridge camera',
    'Fuzzy, orange and grainy, straight out of a shoebox of family photos.', '4:3', { glow: '#E38B4F', frame: 'border' }, {
      whiteBalance: [1.13, 1, 0.8], colorMatrix: [1.02, 0.05, 0, 0.02, 0.97, 0, 0.02, 0.07, 0.82],
      toneCurve: { shadows: 0.16, midtones: 0.06, highlights: -0.1, fade: 0.08 }, contrast: 1.04, saturation: 0.96,
      grain: { amount: 0.13, size: 2.4, roughness: 0.8 }, vignette: { strength: 0.34 }, highlightTint: [0.03, 0.012, -0.03],
      shadowTint: [0.03, 0.012, 0], detail: 900, digital: { softness: 1.7 },
    }),

  // ── Vintage ───────────────────────────────────────────────────────────────
  camera('cam-box', 'Box Camera', 1925, 'vintage', 'Cardboard box camera',
    'Sepia, soft edges and dark corners. Your great-grandmother would pose for it.', '4:5', { glow: '#A88A62', frame: 'border' }, {
      monochrome: true, saturation: 0, whiteBalance: [0.72, 1.08, 1.16], dateStampSupport: false,
      toneCurve: { shadows: 0.12, midtones: 0.08, highlights: -0.1, fade: 0.06 }, contrast: 1.06,
      grain: { amount: 0.1, size: 2.4, roughness: 0.8 }, vignette: { strength: 0.72, radius: 0.48, softness: 0.55 }, lensDistortion: 0.08,
      bloom: { strength: 0.24, threshold: 0.72, radius: 16 }, detail: 900, digital: { softness: 1.9, monoTint: [1.24, 1, 0.72] },
    }),
  camera('cam-bellows', 'Bellows', 1938, 'vintage', 'Folding bellows camera',
    'Silvery black and white with glowing skies and a warm touch.', '3:2', { glow: '#8C8577', frame: 'border' }, {
      monochrome: true, saturation: 0, whiteBalance: [0.86, 1.04, 1.1], dateStampSupport: false,
      toneCurve: { shadows: 0.06, midtones: 0.1, highlights: -0.06, fade: 0.04 }, contrast: 1.12,
      grain: { amount: 0.08, size: 2, roughness: 0.75 }, vignette: { strength: 0.5, radius: 0.5, softness: 0.55 },
      bloom: { strength: 0.26, threshold: 0.72, radius: 18 }, detail: 1200, digital: { softness: 1.2, monoTint: [1.08, 1, 0.9] },
    }),
  camera('cam-press', 'Press Flash', 1948, 'vintage', 'Press camera with flash bulb',
    'One giant flash bulb, hard shadows, front-page drama.', '4:5', { glow: '#C7C2B8' }, {
      monochrome: true, saturation: 0, whiteBalance: [0.9, 1.04, 1.06], dateStampSupport: false,
      toneCurve: { shadows: -0.2, midtones: 0.06, highlights: 0.02 }, contrast: 1.34,
      grain: { amount: 0.08, size: 1.8, roughness: 0.7 }, vignette: { strength: 0.6, radius: 0.5, softness: 0.5 }, flashProfile: 0.54,
      bloom: { strength: 0.14, threshold: 0.84, radius: 12 }, detail: 1700, digital: { softness: 0.6 },
    }),
  camera('cam-rangefinder', 'Street Rangefinder', 1954, 'vintage', '35mm rangefinder',
    'Crisp, quiet black and white with real grain. For streets and cafés.', '3:2', { glow: '#A7A9AE' }, {
      monochrome: true, saturation: 0, whiteBalance: [1.05, 1, 0.92], dateStampSupport: false,
      toneCurve: { shadows: -0.08, midtones: 0.06, highlights: -0.04 }, contrast: 1.26,
      grain: { amount: 0.095, size: 1.5, roughness: 0.65 }, vignette: { strength: 0.3 }, sharpening: 0.3, detail: 2000,
    }),
  camera('cam-twin-lens', 'Twin Lens', 1957, 'vintage', 'Twin-lens reflex',
    'Square, soft and slightly green, like a fashion page from 1957.', '1:1', { glow: '#7F9C8B' }, {
      whiteBalance: [1, 1.02, 0.93], colorMatrix: [0.96, 0.05, 0, 0.01, 1, 0.01, 0, 0.08, 0.88], dateStampSupport: false,
      toneCurve: { shadows: 0.12, midtones: 0.08, highlights: -0.12, fade: 0.06 }, contrast: 1.06, saturation: 0.72,
      grain: { amount: 0.04, size: 1.6, roughness: 0.6 }, vignette: { strength: 0.3, radius: 0.55, softness: 0.6 },
      shadowTint: [0, 0.018, 0.016], highlightTint: [0.028, 0.02, -0.006], bloom: { strength: 0.16, threshold: 0.78, radius: 18 },
      detail: 2000, digital: { softness: 0.5 },
    }),

  // ── Video and phones ──────────────────────────────────────────────────────
  camera('cam-super-8', 'Super 8', 1971, 'video', 'Home movie camera',
    'Flickery warm film with a burning edge. Best for video.', '4:3', { glow: '#E0A04A' }, {
      whiteBalance: [1.12, 1, 0.82], colorMatrix: [1.06, 0.03, 0, 0, 1, 0, 0, 0.08, 0.84],
      toneCurve: { shadows: 0.1, midtones: 0.06, highlights: 0.06, fade: 0.06 }, contrast: 1.16, saturation: 1.12,
      grain: { amount: 0.15, size: 2.6, roughness: 0.8 }, vignette: { strength: 0.55, radius: 0.5, softness: 0.45 },
      lightLeak: { strength: 0.26, color: [1, 0.5, 0.16], corner: 2 }, halation: { strength: 0.35, threshold: 0.8, radius: 12 },
      highlightTint: [0.03, 0.015, -0.02], detail: 720, digital: { softness: 1.6, flicker: 0.6 },
    }),
  camera('cam-tape', 'Tape Cam', 1993, 'video', 'VHS camcorder',
    'Smeared color, scan lines and that birthday-video blur.', '4:3', { glow: '#7D86D9', stamp: '#F4F4F4' }, {
      whiteBalance: [1.03, 1, 1.03], colorMatrix: [1.08, 0, 0, 0, 1, 0.02, 0.02, 0, 1.04],
      toneCurve: { shadows: 0.12, midtones: 0.04, highlights: 0.12, fade: 0.05 }, contrast: 1.1, saturation: 1.18,
      sharpening: 1.2, noise: 0.06, chromaticAberration: 0.004, vignette: { strength: 0.16 }, shadowTint: [0.008, 0, 0.022],
      detail: 480, digital: { softness: 0.9, chromaNoise: 0.1, bleed: 0.95, smear: 0.2, scanlines: 0.55, flicker: 0.12 },
    }),
  camera('cam-handy', 'Handy DV', 2003, 'video', 'MiniDV camcorder',
    'Cool, shiny video color with bright streaks. School trip footage.', '16:9', { glow: '#79C3D6', stamp: '#F4F4F4' }, {
      whiteBalance: [0.96, 1.01, 1.07], colorMatrix: [1.06, -0.02, 0, -0.02, 1.06, 0, -0.03, 0, 1.08],
      toneCurve: { midtones: 0.1, highlights: 0.18 }, contrast: 1.16, saturation: 1.1,
      sharpening: 1.2, noise: 0.04, jpegStrength: 0.06, vignette: { strength: 0.08 },
      detail: 576, digital: { softness: 0.4, chromaNoise: 0.06, bleed: 0.5, smear: 0.34, scanlines: 0.2 },
    }),
  camera('cam-flip', 'Flip Phone', 2005, 'video', '1.3 MP phone camera',
    'Blurry, pinkish and perfect. Sent by Bluetooth in 2005.', '4:3', { glow: '#FF6FA8' }, {
      whiteBalance: [1.05, 0.98, 1.05], colorMatrix: [0.94, 0.06, 0.02, 0.02, 0.96, 0.02, 0.04, 0.02, 0.96],
      toneCurve: { shadows: 0.14, midtones: 0.08, highlights: 0.14, fade: 0.05 }, contrast: 1.1, saturation: 0.82,
      sharpening: 1.3, noise: 0.08, jpegStrength: 0.34, lensDistortion: 0.05, vignette: { strength: 0.3 }, highlightTint: [0.015, 0, 0.02],
      detail: 600, digital: { softness: 1.3, chromaNoise: 0.14, smear: 0.2 },
    }),
  camera('cam-webcam', 'Desk Webcam', 2003, 'video', '0.3 MP webcam',
    'Lit by a monitor at 2 a.m. The original profile picture.', '4:3', { glow: '#86B7FF' }, {
      whiteBalance: [0.92, 1.02, 1.12], colorMatrix: [0.96, 0.02, 0.02, 0, 1, 0, 0, 0.04, 1],
      toneCurve: { shadows: 0.16, midtones: 0.14, highlights: 0.18, fade: 0.06 }, contrast: 1.06, saturation: 0.74,
      sharpening: 1, noise: 0.1, jpegStrength: 0.5, lensDistortion: 0.07, vignette: { strength: 0.22 }, shadowTint: [0, 0.01, 0.03],
      detail: 440, digital: { softness: 0.8, chromaNoise: 0.16, bleed: 0.4 },
    }),
  camera('cam-big-screen', 'Big Screen 70', 1970, 'video', 'Giant-screen 70mm film camera',
    'The tall giant-screen picture: rich, clean and huge.', '1.43:1', { glow: '#5E8FD0' }, {
      whiteBalance: [1.02, 1, 1], colorMatrix: [1.08, -0.04, -0.01, -0.02, 1.06, -0.02, -0.03, 0, 1.08], dateStampSupport: false,
      toneCurve: { shadows: -0.1, midtones: 0.08, highlights: -0.12 }, contrast: 1.2, saturation: 1.12,
      grain: { amount: 0.02, size: 1.2, roughness: 0.5 }, vignette: { strength: 0.14, radius: 0.7, softness: 0.6 },
      shadowTint: [-0.006, 0.008, 0.02], highlightTint: [0.02, 0.01, -0.01], halation: { strength: 0.16, threshold: 0.88, radius: 14 }, detail: 3000,
    }),
];

export const looks = [
  look('19', 'ccd-19', 'CHROME BLUE', 'chrome-blue', 'retro', 'Icy blue and shiny, like a 2001 music video.', '4:3',
    'linear-gradient(160deg, #6FA8DC 0%, #16263C 100%)', {
      whiteBalance: [0.86, 1, 1.2], colorMatrix: [1.04, -0.02, 0, -0.02, 1.06, 0.02, -0.04, 0.06, 1.14],
      toneCurve: { shadows: -0.1, midtones: 0.1, highlights: 0.2 }, contrast: 1.26, saturation: 0.82, sharpening: 0.7,
      noise: 0.03, chromaticAberration: 0.004, bloom: { strength: 0.3, threshold: 0.82, radius: 14 }, shadowTint: [-0.01, 0.006, 0.04],
      vignette: { strength: 0.16 }, detail: 1400, digital: { chromaNoise: 0.04, smear: 0.12 },
    }),
  look('20', 'ccd-20', 'MALL FLASH', 'mall-flash', 'retro', 'Flash straight in your face, dark mall behind you.', '4:3',
    'linear-gradient(160deg, #FFD9B8 0%, #2B1416 100%)', {
      whiteBalance: [1.05, 1, 0.97], toneCurve: { shadows: -0.22, midtones: 0.1, highlights: 0.08 }, contrast: 1.3, saturation: 1.18,
      sharpening: 0.9, noise: 0.05, jpegStrength: 0.12, flashProfile: 0.56, vignette: { strength: 0.42 }, highlightTint: [0.02, 0.006, 0],
      detail: 1300, digital: { chromaNoise: 0.06 },
    }),
  look('21', 'ccd-21', 'PURPLE FRINGE', 'purple-fringe', 'retro', 'Purple edges and lilac light from a cheap lens.', '4:3',
    'linear-gradient(160deg, #C79BFF 0%, #24123A 100%)', {
      whiteBalance: [1.02, 0.95, 1.12], colorMatrix: [1.08, -0.02, 0.02, -0.03, 1, 0.01, 0.02, -0.02, 1.12],
      toneCurve: { midtones: 0.14, highlights: 0.16 }, contrast: 1.14, saturation: 1.14, sharpening: 0.6, noise: 0.03,
      chromaticAberration: 0.009, highlightTint: [0.02, -0.01, 0.05], shadowTint: [0.01, 0, 0.03], bloom: { strength: 0.22, threshold: 0.8, radius: 14 },
      vignette: { strength: 0.16 }, detail: 1300, digital: { softness: 0.5, chromaNoise: 0.05 },
    }),
  look('22', 'ccd-22', 'BLOG 2005', 'blog-2005', 'retro', 'Washed, grainy and honest. Profile picture, 2005.', '4:3',
    'linear-gradient(160deg, #C9C6B0 0%, #2E3230 100%)', {
      whiteBalance: [0.99, 1.03, 0.97], toneCurve: { shadows: 0.16, midtones: 0.12, highlights: 0.16, fade: 0.06 }, contrast: 1.1, saturation: 0.76,
      sharpening: 1.1, noise: 0.08, jpegStrength: 0.36, chromaticAberration: 0.005, shadowTint: [0, 0.014, 0.006], vignette: { strength: 0.18 },
      detail: 760, digital: { softness: 0.5, chromaNoise: 0.1 },
    }),
  look('23', 'ccd-23', 'CLUB NIGHT', 'club-night', 'retro', 'Red and blue light, loud noise, no sleep.', '4:3',
    'linear-gradient(160deg, #FF2E7E 0%, #120A33 100%)', {
      whiteBalance: [1.1, 0.9, 1.12], colorMatrix: [1.2, -0.08, 0, -0.06, 0.98, 0, 0.02, -0.06, 1.2],
      toneCurve: { shadows: -0.14, midtones: 0.14, highlights: 0.16 }, contrast: 1.3, saturation: 1.34, sharpening: 0.5,
      noise: 0.13, jpegStrength: 0.2, flashProfile: 0.3, shadowTint: [0.012, -0.01, 0.045], highlightTint: [0.03, 0, 0.01],
      halation: { strength: 0.3, threshold: 0.78, radius: 14, color: [1, 0.12, 0.42] }, vignette: { strength: 0.36 },
      detail: 1000, digital: { softness: 0.7, chromaNoise: 0.18, smear: 0.2 },
    }),
  look('24', 'ccd-24', 'SUMMER 06', 'summer-06', 'retro', 'Too much sun and zero worries.', '4:3',
    'linear-gradient(160deg, #FFE08A 0%, #D86A4A 100%)', {
      whiteBalance: [1.1, 1.02, 0.9], toneCurve: { shadows: 0.1, midtones: 0.26, highlights: 0.26 }, contrast: 1.08, saturation: 1.22,
      sharpening: 0.5, noise: 0.025, bloom: { strength: 0.42, threshold: 0.78, radius: 18 }, highlightTint: [0.04, 0.02, -0.02],
      vignette: { strength: 0.08 }, detail: 1400, digital: { softness: 0.6, chromaNoise: 0.03 },
    }),
  look('25', 'film-25', 'PHOTO BOOTH', 'photo-booth', 'black-and-white', 'Four flashes, big grin, strong black and white.', '4:5',
    'linear-gradient(160deg, #E9E6E1 0%, #17161A 100%)', {
      monochrome: true, saturation: 0, whiteBalance: [1.08, 1, 0.9], toneCurve: { shadows: -0.2, midtones: 0.22, highlights: 0.2 }, contrast: 1.36,
      grain: { amount: 0.06, size: 1.7, roughness: 0.7 }, flashProfile: 0.45, vignette: { strength: 0.22 },
      detail: 1300, digital: { softness: 0.8, monoTint: [1.04, 1, 0.95] },
    }),
  look('26', 'film-26', 'YEARBOOK', 'yearbook', 'vintage', 'Soft studio light and faded color. Say cheese.', '4:5',
    'linear-gradient(160deg, #A9C3D9 0%, #6B4E5A 100%)', {
      whiteBalance: [1.05, 1, 0.97], toneCurve: { shadows: 0.18, midtones: 0.12, highlights: -0.06, fade: 0.08 }, contrast: 1.02, saturation: 0.88,
      grain: { amount: 0.045, size: 1.8, roughness: 0.7 }, bloom: { strength: 0.36, threshold: 0.7, radius: 20 }, vignette: { strength: 0.26, radius: 0.6, softness: 0.6 },
      shadowTint: [0.008, 0.008, 0.03], highlightTint: [0.03, 0.012, 0.004], detail: 1400, digital: { softness: 1.2 },
    }),
];

const target = fileURLToPath(new URL('../data/cameras.json', import.meta.url));
const content = `${JSON.stringify({ schemaVersion: 1, looks, cameras }, null, 2)}\n`;
if (!process.argv.includes('--check')) fs.writeFileSync(target, content);
else if (fs.readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== content) {
  console.error('data/cameras.json is out of date. Run packages/film-profiles/art/cameras.mjs.');
  process.exitCode = 1;
}
