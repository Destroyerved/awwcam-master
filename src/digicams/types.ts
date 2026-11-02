export interface DigicamProfile {
  id: string;
  name: string;
  title?: string; // e.g. "01 — COOL CCD"
  code?: string;  // e.g. "01"
  mark?: string;  // original Awwcam mark identifier
  description: string;
  icon: string;
  preview: string; // url or path to a static image representing this camera
  aspectRatio: number; // e.g., 4/3

  // Image Processing Characteristics
  colorMatrix: [number, number, number, number, number, number, number, number, number]; // 3x3 matrix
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
}
