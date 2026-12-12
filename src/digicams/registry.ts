import { DigicamProfile } from './types';
import { FILM_STOCKS } from './filmStocks';

// Shared base profiles
export const CCD_01_COOL: DigicamProfile = {
  id: 'ccd-01',
  code: '01',
  name: 'COOL CCD',
  title: '01 — COOL CCD',
  mark: 'cool-ccd',
  description: 'Cooler white balance, cyan skies, hard highlights.',
  icon: 'CCD 01',
  preview: '/previews/ccd01.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.05, -0.05, 0.0,
    0.0, 1.1, -0.1,
    -0.1, 0.1, 1.15
  ],
  whiteBalance: [0.95, 1.0, 1.15],
  contrast: 1.1,
  saturation: 1.05,
  highlightResponse: 0.9,
  shadowResponse: 0.1,
  sharpening: 0.6,
  noise: 0.04,
  jpegStrength: 0.3,
  lensDistortion: 0.02,
  chromaticAberration: 0.003,
  flashProfile: 0.0,
  dateStampSupport: true,
};

export const CCD_02_FLASH: DigicamProfile = {
  id: 'ccd-02',
  code: '02',
  name: 'DIRECT FLASH',
  title: '02 — DIRECT FLASH',
  mark: 'direct-flash',
  description: 'Strong direct flash look for close subjects.',
  icon: 'CCD 02',
  preview: '/previews/ccd02.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.1, -0.05, -0.05,
    -0.05, 1.05, -0.05,
    -0.05, -0.05, 1.1
  ],
  whiteBalance: [1.1, 1.0, 0.95],
  contrast: 1.25,
  saturation: 1.1,
  highlightResponse: 0.95,
  shadowResponse: -0.05, // Crushed shadows for flash falloff
  sharpening: 0.7,
  noise: 0.05,
  jpegStrength: 0.4,
  lensDistortion: 0.04,
  chromaticAberration: 0.004,
  flashProfile: 1.0, // Full direct flash effect
  dateStampSupport: true,
};

export const CCD_03_POCKET: DigicamProfile = {
  id: 'ccd-03',
  code: '03',
  name: 'POCKET COLOR',
  title: '03 — POCKET COLOR',
  mark: 'pocket-color',
  description: 'General consumer compact camera profile.',
  icon: 'CCD 03',
  preview: '/previews/ccd03.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.05, -0.02, -0.02,
    -0.02, 1.05, -0.02,
    -0.02, -0.02, 1.05
  ],
  whiteBalance: [1.02, 1.0, 0.98],
  contrast: 1.15,
  saturation: 1.1,
  highlightResponse: 0.85,
  shadowResponse: 0.05,
  sharpening: 0.5,
  noise: 0.03,
  jpegStrength: 0.2,
  lensDistortion: 0.03,
  chromaticAberration: 0.002,
  flashProfile: 0.0,
  dateStampSupport: true,
};

export const CCD_04_LOWLIGHT: DigicamProfile = {
  id: 'ccd-04',
  code: '04',
  name: 'LOW LIGHT',
  title: '04 — LOW LIGHT',
  mark: 'low-light',
  description: 'Struggling small sensor indoors.',
  icon: 'CCD 04',
  preview: '/previews/ccd04.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.0, 0.0, 0.0,
    0.0, 1.0, 0.0,
    0.0, 0.0, 1.0
  ],
  whiteBalance: [1.15, 0.95, 0.9],
  contrast: 1.05,
  saturation: 0.85,
  highlightResponse: 0.8,
  shadowResponse: 0.15, // Lifted but noisy blacks
  sharpening: 0.8,
  noise: 0.15, // High luminance/chroma noise
  jpegStrength: 0.6,
  lensDistortion: 0.05,
  chromaticAberration: 0.005,
  flashProfile: 0.1, // Slight ambient flash
  dateStampSupport: true,
};

export const CCD_05_SUNNY: DigicamProfile = {
  id: 'ccd-05',
  code: '05',
  name: 'SUNNY COMPACT',
  title: '05 — SUNNY COMPACT',
  mark: 'sunny-compact',
  description: 'Strong daylight response, saturated greens.',
  icon: 'CCD 05',
  preview: '/previews/ccd05.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.05, 0.0, -0.05,
    -0.1, 1.2, -0.1,
    -0.05, 0.0, 1.1
  ],
  whiteBalance: [0.95, 1.0, 1.05],
  contrast: 1.2,
  saturation: 1.25,
  highlightResponse: 0.95, // Bright highlights
  shadowResponse: -0.05, // Deep shadows
  sharpening: 0.65,
  noise: 0.02,
  jpegStrength: 0.2,
  lensDistortion: 0.02,
  chromaticAberration: 0.002,
  flashProfile: 0.0,
  dateStampSupport: true,
};

export const CCD_06_SNAP: DigicamProfile = {
  id: 'ccd-06',
  code: '06',
  name: 'SNAP JPEG',
  title: '06 — SNAP JPEG',
  mark: 'snap-jpeg',
  description: 'Aggressive sharpening and visible compression.',
  icon: 'CCD 06',
  preview: '/previews/ccd06.jpg',
  aspectRatio: 4/3,
  colorMatrix: [
    1.1, -0.1, 0.0,
    0.0, 1.1, -0.1,
    -0.1, 0.0, 1.1
  ],
  whiteBalance: [1.0, 1.0, 1.0],
  contrast: 1.3,
  saturation: 1.15,
  highlightResponse: 0.8,
  shadowResponse: 0.0,
  sharpening: 1.0, // Very strong sharpening
  noise: 0.05,
  jpegStrength: 0.9, // Very strong JPEG artifacts
  lensDistortion: 0.0,
  chromaticAberration: 0.004,
  flashProfile: 0.0,
  dateStampSupport: true,
};

export const DIGICAM_REGISTRY: DigicamProfile[] = [
  CCD_01_COOL,
  CCD_02_FLASH,
  CCD_03_POCKET,
  CCD_04_LOWLIGHT,
  CCD_05_SUNNY,
  CCD_06_SNAP,
  ...FILM_STOCKS,
];

export function getDigicamById(id: string): DigicamProfile {
  return DIGICAM_REGISTRY.find(c => c.id === id) || CCD_03_POCKET;
}
