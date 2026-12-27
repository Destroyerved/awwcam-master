import { AspectRatio, FormatCategory } from '../types/capture';

export interface FormatPreset {
  id: AspectRatio;
  ratio: string;
  name: string;
  category: FormatCategory;
  numericRatio?: number; // width / height
  subtitle?: string;
  description?: string;
}

export interface FormatCategoryGroup {
  id: FormatCategory;
  title: string;
  description: string;
  presets: FormatPreset[];
}

export const FORMAT_PRESETS: FormatPreset[] = [
  // ── PHOTO ──
  {
    id: '1:1',
    ratio: '1:1',
    name: 'Square',
    category: 'photo',
    numericRatio: 1.0,
    description: 'Works everywhere'
  },
  {
    id: '4:3',
    ratio: '4:3',
    name: 'Classic Digicam',
    category: 'photo',
    numericRatio: 4 / 3,
    description: 'How the first digicams saw the world'
  },
  {
    id: '5:4',
    ratio: '5:4',
    name: 'Fine Art',
    category: 'photo',
    numericRatio: 5 / 4,
    description: 'A calm, slightly wide classic'
  },
  {
    id: '3:2',
    ratio: '3:2',
    name: 'Photography',
    category: 'photo',
    numericRatio: 3 / 2,
    description: 'Real 35mm film proportions'
  },
  {
    id: '16:9',
    ratio: '16:9',
    name: 'Modern Widescreen',
    category: 'photo',
    numericRatio: 16 / 9,
    description: 'Like a TV or laptop screen'
  },

  // ── PORTRAIT ──
  {
    id: '3:4',
    ratio: '3:4',
    name: 'Portrait Classic',
    category: 'portrait',
    numericRatio: 3 / 4,
    description: 'The digicam format, upright'
  },
  {
    id: '2:3',
    ratio: '2:3',
    name: 'Vertical Photo',
    category: 'portrait',
    numericRatio: 2 / 3,
    description: 'Real 35mm film, upright'
  },
  {
    id: '4:5',
    ratio: '4:5',
    name: 'Social',
    category: 'portrait',
    numericRatio: 4 / 5,
    description: 'The tall format for feeds'
  },
  {
    id: '9:16',
    ratio: '9:16',
    name: 'Full Vertical',
    category: 'portrait',
    numericRatio: 9 / 16,
    description: 'Fills a phone screen, made for stories'
  },

  // ── CLASSIC CINEMA ──
  {
    id: '1.33:1',
    ratio: '1.33:1',
    name: 'Academy TV',
    category: 'classic_cinema',
    numericRatio: 1.33,
    description: 'Old TV proportions'
  },
  {
    id: '1.37:1',
    ratio: '1.37:1',
    name: 'Academy',
    category: 'classic_cinema',
    numericRatio: 1.37,
    description: 'The shape of films from 1932'
  },
  {
    id: '1.66:1',
    ratio: '1.66:1',
    name: 'European Widescreen',
    category: 'classic_cinema',
    numericRatio: 1.66,
    description: 'Slightly wider European cinema'
  },
  {
    id: '1.85:1',
    ratio: '1.85:1',
    name: 'Flat Cinema',
    category: 'classic_cinema',
    numericRatio: 1.85,
    description: 'The usual cinema screen'
  },
  {
    id: '2:1',
    ratio: '2:1',
    name: 'Univisium',
    category: 'classic_cinema',
    numericRatio: 2.0,
    description: 'A quiet, modern cinema shape'
  },

  // ── IMAX ──
  {
    id: '1.43:1',
    ratio: '1.43:1',
    name: 'IMAX Full Frame',
    category: 'imax',
    numericRatio: 1.43,
    subtitle: 'Framing preset only',
    description: 'The giant IMAX film frame'
  },
  {
    id: '1.90:1',
    ratio: '1.90:1',
    name: 'IMAX Digital',
    category: 'imax',
    numericRatio: 1.90,
    subtitle: 'Framing preset only',
    description: 'The IMAX shape in most cinemas'
  },

  // ── WIDE CINEMA ──
  {
    id: '2.20:1',
    ratio: '2.20:1',
    name: '70mm',
    category: 'wide_cinema',
    numericRatio: 2.20,
    description: 'Big, bright 70mm epics'
  },
  {
    id: '2.35:1',
    ratio: '2.35:1',
    name: 'CinemaScope',
    category: 'wide_cinema',
    numericRatio: 2.35,
    description: 'Wide 1950s cinema'
  },
  {
    id: '2.39:1',
    ratio: '2.39:1',
    name: 'Anamorphic',
    category: 'wide_cinema',
    numericRatio: 2.39,
    description: 'The wide shape of today’s films'
  },
  {
    id: '2.55:1',
    ratio: '2.55:1',
    name: 'Historical CinemaScope',
    category: 'wide_cinema',
    numericRatio: 2.55,
    description: 'The first wide cinema format, from 1953'
  },
  {
    id: '2.76:1',
    ratio: '2.76:1',
    name: 'Ultra Panavision',
    category: 'wide_cinema',
    numericRatio: 2.76,
    description: 'As wide as cinema ever got'
  },
  {
    id: '3:1',
    ratio: '3:1',
    name: 'Panorama',
    category: 'wide_cinema',
    numericRatio: 3.0,
    description: 'A long strip for landscapes'
  },

  // ── OTHER ──
  {
    id: 'original',
    ratio: 'Original',
    name: 'Camera Feed (Native)',
    category: 'other',
    description: 'Everything your camera sees'
  },
  {
    id: 'custom',
    ratio: 'Custom',
    name: 'Custom Dimensions',
    category: 'other',
    description: 'Type your own width and height'
  },
];

export const FORMAT_CATEGORIES: FormatCategoryGroup[] = [
  {
    id: 'photo',
    title: 'Photo',
    description: 'Classic photographic aspect ratios',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'photo'),
  },
  {
    id: 'portrait',
    title: 'Portrait',
    description: 'Vertical still and social formats',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'portrait'),
  },
  {
    id: 'classic_cinema',
    title: 'Classic cinema',
    description: 'Academy and golden age motion picture standards',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'classic_cinema'),
  },
  {
    id: 'imax',
    title: 'IMAX',
    description: 'IMAX framing presets (framing guides only)',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'imax'),
  },
  {
    id: 'wide_cinema',
    title: 'Wide cinema',
    description: 'Anamorphic and ultra-wide cinematic ratios',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'wide_cinema'),
  },
  {
    id: 'other',
    title: 'Other',
    description: 'Native camera sensor & custom framing',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'other'),
  },
];

export function getFormatPreset(id: AspectRatio): FormatPreset | undefined {
  return FORMAT_PRESETS.find((p) => p.id === id);
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  numericRatio: number;
  formattedRatio: string;
}

export const MIN_CUSTOM_DIMENSION = 10;
export const MAX_CUSTOM_DIMENSION = 8000;

/**
 * Validates custom width and height inputs.
 * Prevents zero, negative, NaN, or excessively large (> 8000) dimensions.
 * Calculates the resulting ratio immediately.
 */
export function validateCustomDimensions(width: number, height: number): ValidationResult {
  if (typeof width !== 'number' || typeof height !== 'number' || isNaN(width) || isNaN(height)) {
    return {
      valid: false,
      error: 'Width and height must be valid numbers',
      numericRatio: 1.0,
      formattedRatio: '1:1',
    };
  }

  if (width <= 0 || height <= 0) {
    return {
      valid: false,
      error: 'Dimensions must be greater than zero',
      numericRatio: 1.0,
      formattedRatio: '1:1',
    };
  }

  if (width < MIN_CUSTOM_DIMENSION || height < MIN_CUSTOM_DIMENSION) {
    return {
      valid: false,
      error: `Minimum dimension is ${MIN_CUSTOM_DIMENSION}px`,
      numericRatio: width / height,
      formattedRatio: formatNumericRatio(width / height),
    };
  }

  if (width > MAX_CUSTOM_DIMENSION || height > MAX_CUSTOM_DIMENSION) {
    return {
      valid: false,
      error: `Maximum dimension is ${MAX_CUSTOM_DIMENSION}px`,
      numericRatio: width / height,
      formattedRatio: formatNumericRatio(width / height),
    };
  }

  const numericRatio = width / height;
  const formattedRatio = formatNumericRatio(numericRatio);

  return {
    valid: true,
    numericRatio,
    formattedRatio,
  };
}

/** The upright twin of the everyday formats, for a phone held upright */
const UPRIGHT_TWINS: Record<string, string> = { '4:3': '3:4', '3:2': '2:3', '5:4': '4:5', '16:9': '9:16' };
const LYING_TWINS = Object.fromEntries(Object.entries(UPRIGHT_TWINS).map(([lying, upright]) => [upright, lying]));

/** Turns a format the way the screen is held: 4:3 becomes 3:4 on an upright phone, and back. */
export function formatForScreen(format: AspectRatio, screen: { width: number; height: number }): AspectRatio {
  const twins = screen.height > screen.width ? UPRIGHT_TWINS : LYING_TWINS;
  return twins[format] ?? format;
}

/**
 * Formats a decimal ratio into a clean representation (e.g. 1.43:1, 2.39:1, 1:1).
 */
export function formatNumericRatio(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '1:1';

  // Check common whole/simple fractions
  if (Math.abs(ratio - 1.0) < 0.001) return '1:1';
  if (Math.abs(ratio - 4 / 3) < 0.002) return '4:3';
  if (Math.abs(ratio - 3 / 4) < 0.002) return '3:4';
  if (Math.abs(ratio - 16 / 9) < 0.002) return '16:9';
  if (Math.abs(ratio - 9 / 16) < 0.002) return '9:16';
  if (Math.abs(ratio - 3 / 2) < 0.002) return '3:2';
  if (Math.abs(ratio - 2 / 3) < 0.002) return '2:3';
  if (Math.abs(ratio - 5 / 4) < 0.002) return '5:4';
  if (Math.abs(ratio - 4 / 5) < 0.002) return '4:5';
  if (Math.abs(ratio - 2.0) < 0.001) return '2:1';
  if (Math.abs(ratio - 3.0) < 0.001) return '3:1';

  // Otherwise format as X.XX:1
  const rounded = ratio.toFixed(2);
  return `${rounded.replace(/\.?0+$/, '')}:1`;
}

/**
 * Returns a clean, human-readable display label for an aspect ratio (no internal codes).
 * e.g. "IMAX 1.43:1", "4:3 Classic Digicam", "1:1 Square"
 */
export function getFormatLabel(ratio: AspectRatio | string, customDims?: { width: number; height: number }): string {
  if (ratio === 'custom' && customDims) {
    const r = customDims.width / Math.max(1, customDims.height);
    return `Custom ${customDims.width}×${customDims.height} (${formatNumericRatio(r)})`;
  }
  if (ratio === 'original') {
    return 'Original Sensor';
  }
  const preset = getFormatPreset(ratio as AspectRatio);
  if (preset) {
    return `${preset.ratio} ${preset.name}`;
  }
  return String(ratio);
}
