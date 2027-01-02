import {
  FILM_CATEGORIES,
  FILM_PROFILES,
  findFilmProfileById,
  type CameraInfo,
  type DetailedProfile,
  type FilmCategory,
  type FilmProfile,
} from '@awwcam/film-profiles';
import type { StandardAspectRatio } from '../types/capture';
import type { DigicamProfile, FilmLook } from './types';

type AnyProfile = FilmProfile | (DetailedProfile & { camera?: CameraInfo });

function resolveExactAspectRatio(profile: AnyProfile): number {
  switch (profile.format) {
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    case '16:9':
      return 16 / 9;
    case '1:1':
      return 1;
    case '3:4':
      return 3 / 4;
    case '4:5':
      return 4 / 5;
    default:
      return profile.aspectRatio;
  }
}

export function mapFilmProfileToDigicam(profile: AnyProfile): DigicamProfile {
  const isFilmGroup = profile.engineGroup === 'film';
  const isDetailed = 'detail' in profile;
  const hasAnalogLook =
    isFilmGroup ||
    isDetailed ||
    profile.bloom.strength > 0 ||
    profile.halation.strength > 0 ||
    profile.lightLeak.strength > 0 ||
    profile.toneCurve.fade > 0 ||
    profile.monochrome;

  const filmLook: FilmLook | undefined = hasAnalogLook
    ? {
        fade: profile.toneCurve.fade,
        halation: profile.halation.strength,
        halationThreshold: profile.halation.threshold,
        halationColor: [...profile.halation.color] as [number, number, number],
        bloom: profile.bloom.strength,
        bloomThreshold: profile.bloom.threshold,
        lightLeak: profile.lightLeak.strength,
        leakColor: [...profile.lightLeak.color] as [number, number, number],
        leakCorner: profile.lightLeak.corner,
        vignette: profile.vignette.strength,
        shadowTint: [...profile.shadowTint] as [number, number, number],
        highlightTint: [...profile.highlightTint] as [number, number, number],
        toneCurve: { ...profile.toneCurve },
        monochrome: profile.monochrome,
      }
    : undefined;

  return {
    id: profile.id,
    category: profile.engineGroup,
    filmCategory: profile.category,
    code: profile.code,
    name: profile.name,
    title: profile.title,
    mark: profile.mark,
    description: profile.description,
    icon: `${profile.engineGroup === 'ccd' ? 'CCD' : 'FILM'} ${profile.code}`,
    preview: profile.engineGroup === 'ccd' && !isDetailed ? `/previews/ccd${profile.code}.jpg` : '',
    aspectRatio: resolveExactAspectRatio(profile),
    format: profile.format as StandardAspectRatio,
    colorMatrix: [...profile.colorMatrix] as DigicamProfile['colorMatrix'],
    whiteBalance: [...profile.whiteBalance] as [number, number, number],
    contrast: profile.contrast,
    saturation: profile.saturation,
    highlightResponse: profile.highlightResponse,
    shadowResponse: profile.shadowResponse,
    sharpening: profile.sharpening,
    noise: profile.noise,
    jpegStrength: profile.jpegStrength,
    lensDistortion: profile.lensDistortion,
    chromaticAberration: profile.chromaticAberration,
    flashProfile: profile.flashProfile,
    dateStampSupport: profile.dateStampSupport,
    toneCurve: { ...profile.toneCurve },
    bloom: { ...profile.bloom },
    halation: { ...profile.halation, color: [...profile.halation.color] as [number, number, number] },
    grain: { ...profile.grain },
    ...(isDetailed && {
      vignette: { ...profile.vignette },
      detail: profile.detail,
      digital: { ...profile.digital },
      ...(profile.camera && { camera: { ...profile.camera } }),
    }),
    defaultStrength: profile.defaultStrength,
    monochrome: profile.monochrome,
    supportedStages: [...profile.supportedStages],
    film: filmLook,
    swatch: { ...profile.swatch },
  };
}

export function mustMapFilmProfile(id: string): DigicamProfile {
  const found = findFilmProfileById(id);
  if (!found) {
    throw new Error(`Missing film profile in @awwcam/film-profiles catalog: ${id}`);
  }
  return mapFilmProfileToDigicam(found);
}

export const FILM_CATEGORY_LABELS: Record<FilmCategory, string> = {
  analog: 'Analog',
  vintage: 'Vintage',
  cinematic: 'Cinematic',
  disposable: 'Disposable',
  retro: 'Retro CCD',
  'black-and-white': 'B&W',
  experimental: 'Experimental',
  natural: 'Natural',
};

export { FILM_CATEGORIES, FILM_PROFILES };
