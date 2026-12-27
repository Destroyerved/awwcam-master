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
    name: 'Classic',
    shortLabel: 'Classic',
    category: 'Standard',
    description: 'Clean black and white that suits everything.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'classic',
  },
  {
    id: 'cam-soft-mono',
    name: 'Soft mono',
    shortLabel: 'Soft mono',
    category: 'Studio',
    description: 'Gentle grays for faces and soft light.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'soft-mono',
  },
  {
    id: 'cam-noir',
    name: 'Noir',
    shortLabel: 'Noir',
    category: 'Cinematic',
    description: 'Dark, grainy and dramatic, like an old crime film.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'noir',
  },
  {
    id: 'cam-silver',
    name: 'Silver',
    shortLabel: 'Silver',
    category: 'Portrait',
    description: 'Silvery tones that love skin.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'silver',
  },
  {
    id: 'cam-high-contrast',
    name: 'High contrast',
    shortLabel: 'High contrast',
    category: 'Editorial',
    description: 'Hard black, hard white, nothing in between.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'high-contrast',
  },
  {
    id: 'cam-faded',
    name: 'Faded',
    shortLabel: 'Faded',
    category: 'Archival',
    description: 'Washed out, like a print from the back of a drawer.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'faded',
  },
  {
    id: 'cam-deep-black',
    name: 'Deep black',
    shortLabel: 'Deep black',
    category: 'Dramatic',
    description: 'Rich inky blacks with bright highlights.',
    meta: 'Black and white',
    type: 'look',
    engineId: 'deep-black',
  },

  // ── PHOTO MODES & SPECIALIZED SENSORS ─────────────────────────
  {
    id: 'cam-crt',
    name: 'CRT',
    shortLabel: 'CRT',
    category: 'Analog display',
    description: 'An old tube TV, with lines, glow and curved glass.',
    meta: 'Effect',
    type: 'mode',
    engineId: 'crt',
  },
  {
    id: 'cam-1bit',
    name: '1-bit',
    shortLabel: '1-bit',
    category: 'Digital matrix',
    description: 'Only two colors, like a handheld game from the 90s.',
    meta: 'Effect',
    type: 'mode',
    engineId: '1-bit',
  },
  {
    id: 'cam-night-vision',
    name: 'Night vision',
    shortLabel: 'Night',
    category: 'Sensor',
    description: 'Glowing green, like night vision goggles.',
    meta: 'Effect',
    type: 'mode',
    engineId: 'night-vision',
  },
  {
    id: 'cam-receipt',
    name: 'Receipt',
    shortLabel: 'Receipt',
    category: 'Thermal print',
    description: 'Your photo printed on a shop receipt.',
    meta: 'Effect',
    type: 'mode',
    engineId: 'receipt',
  },
  {
    id: 'cam-depth',
    name: 'Depth map',
    shortLabel: 'Depth',
    category: 'Pseudo sensor',
    description: 'Near and far in bright heat-map colors.',
    meta: 'Effect',
    type: 'mode',
    engineId: 'depth-map',
  },
  {
    id: 'cam-blob',
    name: 'Blob track',
    shortLabel: 'Tracking',
    category: 'Computer vision',
    description: 'Boxes that lock on to whatever moves.',
    meta: 'Effect',
    type: 'mode',
    engineId: 'blob-tracking',
  },
  {
    id: 'cam-datamosh',
    name: 'Glitch',
    shortLabel: 'Glitch',
    category: 'Codec glitch',
    description: 'Move, and the picture smears like a broken video.',
    meta: 'Effect',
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
