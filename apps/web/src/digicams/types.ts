import type {
  BloomConfig,
  CameraInfo,
  DigitalConfig,
  FilmCategory,
  FilmProcessingStage,
  GrainConfig,
  HalationConfig,
  ToneCurveConfig,
  VignetteConfig,
} from '@awwcam/film-profiles';
import type { StandardAspectRatio } from '../types/capture';

/**
 * Analog film character applied after the sensor pipeline. Every field is optional and 0 means "off",
 * so CCD profiles render exactly as before.
 */
export interface FilmLook {
  /** Matte lift of the black point, like scanned or expired negative film (0–0.25). */
  fade?: number;
  /** Warm glow that bleeds around bright highlights, from light scattering off the film base (0–1). */
  halation?: number;
  /** Halation threshold luminance (0.3–1.0). */
  halationThreshold?: number;
  /** Halation color in linear RGB. */
  halationColor?: [number, number, number];
  /** Soft optical highlight bloom (0–1). */
  bloom?: number;
  /** Bloom threshold luminance (0.3–1.0). */
  bloomThreshold?: number;
  /** Strength of the light leak bleeding in from the frame edge (0–1). */
  lightLeak?: number;
  /** Light leak color in linear RGB. */
  leakColor?: [number, number, number];
  /** Which corner the leak bleeds from: 0 = top-left, 1 = top-right, 2 = bottom-right, 3 = bottom-left. */
  leakCorner?: 0 | 1 | 2 | 3;
  /** Plastic-lens corner darkening (0–1). */
  vignette?: number;
  /** Tint pushed into the shadows, e.g. green for cheap negative stock (RGB offsets, ±0.1). */
  shadowTint?: [number, number, number];
  /** Tint pushed into the highlights, e.g. cream for instant film (RGB offsets, ±0.1). */
  highlightTint?: [number, number, number];
  /** Tone curve parameters applied inside film engine. */
  toneCurve?: ToneCurveConfig;
  /** Collapses output strictly to monochrome Rec.709 luminance. */
  monochrome?: boolean;
}

/** How a profile is drawn in the camera list before the live view loads. */
export interface DigicamSwatch {
  /** CSS background for the preview chip. */
  background: string;
  /** Short label printed on the chip. */
  label: string;
  /** Label color. */
  ink: string;
}

export type DigicamCategory = 'ccd' | 'film';

export interface DigicamProfile {
  /** Grouping in the camera list; defaults to 'ccd'. */
  category?: DigicamCategory;
  /** Rich 8-category classification from @awwcam/film-profiles. */
  filmCategory?: FilmCategory;
  id: string;
  name: string;
  title?: string; // e.g. "01 — COOL CCD"
  code?: string; // e.g. "01"
  mark?: string; // original Awwcam mark identifier
  description: string;
  icon: string;
  preview: string; // url or path to a static image representing this camera
  aspectRatio: number; // e.g., 4/3
  /** Capture format applied when the profile is picked (unless the user locked one); defaults to 4:3. */
  format?: StandardAspectRatio;

  // Image Processing Characteristics
  colorMatrix: [number, number, number, number, number, number, number, number, number]; // 3x3 row-major matrix
  whiteBalance: [number, number, number]; // RGB multipliers
  contrast: number;
  saturation: number;
  highlightResponse: number; // For hard clipping (0-1)
  shadowResponse: number; // For lifting or crushing (0-1)
  sharpening: number; // Amount of unsharp mask
  noise: number; // Sensor noise strength
  jpegStrength: number; // JPEG compression artifact strength
  lensDistortion: number; // Barrel distortion
  chromaticAberration: number;
  flashProfile: number; // 0 = none, 1.0 = direct flash look
  dateStampSupport: boolean;

  /** Shared @awwcam/film-profiles parameters */
  toneCurve?: ToneCurveConfig;
  bloom?: BloomConfig;
  halation?: HalationConfig;
  grain?: GrainConfig;
  vignette?: VignetteConfig;
  /** Pixels along the short side of a photo. Profiles that have it go through the film stage. */
  detail?: number;
  /** What the sensor or the tape did to the picture. */
  digital?: DigitalConfig;
  /** Only the cameras have this: what it was, and the paper its photos come on. */
  camera?: CameraInfo;
  defaultStrength?: number;
  monochrome?: boolean;
  supportedStages?: FilmProcessingStage[];

  /** Optional analog film character (fade, halation, bloom, light leaks, vignette, split tint). */
  film?: FilmLook;
  /** Optional preview chip for profiles without a hand-drawn preview. */
  swatch?: DigicamSwatch;
  /** Custom user variation metadata */
  isCustom?: boolean;
  baseProfileId?: string;
}
