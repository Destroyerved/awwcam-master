export interface CameraDefinition {
  id: string;
  name: string;
  shortLabel: string;
  category: string;
  description: string;
  meta: string;
  type: 'look' | 'mode';
  engineId: string; // ID for either Filter or PhotoMode registry
}

export const CAMERA_REGISTRY: readonly CameraDefinition[] = [
  // ── MONOCHROME & FILM LOOKS ───────────────────────────────────
  {
    id: 'cam-classic',
    name: 'CLASSIC',
    shortLabel: 'CLASSIC',
    category: 'STANDARD',
    description: 'A timeless high-contrast monochrome profile with moderate grain and subtle vignette.',
    meta: 'ISO 400 · 35MM',
    type: 'look',
    engineId: 'classic',
  },
  {
    id: 'cam-soft-mono',
    name: 'SOFT MONO',
    shortLabel: 'SOFT MONO',
    category: 'STUDIO',
    description: 'Low-contrast gentle grayscale rolloff with lifted shadows and delicate tonal transitions.',
    meta: 'ISO 200 · 85MM',
    type: 'look',
    engineId: 'soft-mono',
  },
  {
    id: 'cam-noir',
    name: 'NOIR',
    shortLabel: 'NOIR',
    category: 'CINEMATIC',
    description: 'Deep crushed blacks, high contrast, and heavy grain. True cinematic film noir.',
    meta: 'PUSH +2 · KODAK',
    type: 'look',
    engineId: 'noir',
  },
  {
    id: 'cam-silver',
    name: 'SILVER',
    shortLabel: 'SILVER',
    category: 'PORTRAIT',
    description: 'Silvery midtones with gentle highlights. Ideal for subtle skin tones and soft light.',
    meta: 'ISO 100 · 50MM',
    type: 'look',
    engineId: 'silver',
  },
  {
    id: 'cam-high-contrast',
    name: 'HIGH CONTRAST',
    shortLabel: 'HI-CONTRAST',
    category: 'EDITORIAL',
    description: 'Pure stark monochrome with aggressive gamma curve and zero shadow rolloff.',
    meta: 'GAMMA 1.6 · SHARP',
    type: 'look',
    engineId: 'high-contrast',
  },
  {
    id: 'cam-faded',
    name: 'FADED',
    shortLabel: 'FADED',
    category: 'ARCHIVAL',
    description: 'Lifted black point, compressed dynamic range, and soft vintage matte paper feel.',
    meta: 'MATTE · 1970S',
    type: 'look',
    engineId: 'faded',
  },
  {
    id: 'cam-deep-black',
    name: 'DEEP BLACK',
    shortLabel: 'DEEP BLACK',
    category: 'DRAMATIC',
    description: 'Rich inky blacks with preserved specular highlights and rich edge vignette.',
    meta: 'INK · DMAX 2.4',
    type: 'look',
    engineId: 'deep-black',
  },

  // ── PHOTO MODES & SPECIALIZED SENSORS ─────────────────────────
  {
    id: 'cam-crt',
    name: 'CRT',
    shortLabel: 'CRT',
    category: 'ANALOG DISPLAY',
    description: 'Curved cathode ray tube with barrel distortion, horizontal scanlines & chromatic bloom.',
    meta: 'SCAN: 60HZ · RGB ABERRATION',
    type: 'mode',
    engineId: 'crt',
  },
  {
    id: 'cam-1bit',
    name: '1-BIT',
    shortLabel: '1-BIT',
    category: 'DIGITAL MATRIX',
    description: 'Bayer ordered dithering with binary black/white quantization matrix.',
    meta: 'BAYER 4X4 · BINARY',
    type: 'mode',
    engineId: '1-bit',
  },
  {
    id: 'cam-night-vision',
    name: 'NIGHT VISION',
    shortLabel: 'NIGHT',
    category: 'SENSOR',
    description: 'High-gain P43 green phosphor tube sensor with scintillation noise and HUD telemetry.',
    meta: 'P43 GREEN · +18DB GAIN',
    type: 'mode',
    engineId: 'night-vision',
  },
  {
    id: 'cam-receipt',
    name: 'RECEIPT',
    shortLabel: 'RECEIPT',
    category: 'THERMAL PRINT',
    description: 'High-speed thermal receipt printhead simulation with fibrous paper grain and feed jitter.',
    meta: '203 DPI · THERMAL',
    type: 'mode',
    engineId: 'receipt',
  },
  {
    id: 'cam-depth',
    name: 'DEPTH MAP',
    shortLabel: 'DEPTH',
    category: 'PSEUDO SENSOR',
    description: 'Luminance-driven topological depth gradient rendering false-color infrared spectrum.',
    meta: 'Z-PLANE · TURBO MAP',
    type: 'mode',
    engineId: 'depth-map',
  },
  {
    id: 'cam-blob',
    name: 'BLOB TRACK',
    shortLabel: 'BLOB',
    category: 'COMPUTER VISION',
    description: 'Real-time computer vision motion and luminance centroid target bounding reticles.',
    meta: 'CV TARGET · REALTIME',
    type: 'mode',
    engineId: 'blob-tracking',
  },
  {
    id: 'cam-datamosh',
    name: 'DATA MOSH',
    shortLabel: 'MOSH',
    category: 'CODEC GLITCH',
    description: 'Temporal compression motion vector feedback without I-frame refresh, creating smears.',
    meta: 'I-FRAME: DROPPED · GLITCH',
    type: 'mode',
    engineId: 'datamosh',
  },
] as const;

export function getCameraById(id?: string | null): CameraDefinition {
  if (!id) return CAMERA_REGISTRY[0];
  const normalizedId = id.toLowerCase().trim();
  const camera = CAMERA_REGISTRY.find((c) => c.id === normalizedId || c.engineId === normalizedId);
  return camera || CAMERA_REGISTRY[0]; // fallback to classic
}
