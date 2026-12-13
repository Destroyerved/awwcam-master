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
    description: 'Medium format 6x6 / Hasselblad square proportion',
  },
  {
    id: '4:3',
    ratio: '4:3',
    name: 'Classic Digicam',
    category: 'photo',
    numericRatio: 4 / 3,
    description: 'CCD sensor & Four Thirds authentic ratio',
  },
  {
    id: '5:4',
    ratio: '5:4',
    name: 'Fine Art',
    category: 'photo',
    numericRatio: 5 / 4,
    description: 'Large format 8x10 & 4x5 sheet film',
  },
  {
    id: '3:2',
    ratio: '3:2',
    name: 'Photography',
    category: 'photo',
    numericRatio: 3 / 2,
    description: 'Standard 35mm film & full-frame DSLR capture',
  },
  {
    id: '16:9',
    ratio: '16:9',
    name: 'Modern Widescreen',
    category: 'photo',
    numericRatio: 16 / 9,
    description: '1.78:1 High-definition display & video framing',
  },

  // ── PORTRAIT ──
  {
    id: '3:4',
    ratio: '3:4',
    name: 'Portrait Classic',
    category: 'portrait',
    numericRatio: 3 / 4,
    description: 'Vertical Digicam / Four Thirds portrait framing',
  },
  {
    id: '2:3',
    ratio: '2:3',
    name: 'Vertical Photo',
    category: 'portrait',
    numericRatio: 2 / 3,
    description: 'Vertical 35mm photography standard',
  },
  {
    id: '4:5',
    ratio: '4:5',
    name: 'Social',
    category: 'portrait',
    numericRatio: 4 / 5,
    description: 'Instagram standard vertical feed crop',
  },
  {
    id: '9:16',
    ratio: '9:16',
    name: 'Full Vertical',
    category: 'portrait',
    numericRatio: 9 / 16,
    description: 'Modern smartphone screen vertical framing',
  },

  // ── CLASSIC CINEMA ──
  {
    id: '1.33:1',
    ratio: '1.33:1',
    name: 'Academy TV',
    category: 'classic_cinema',
    numericRatio: 1.33,
    description: 'Standard definition 4:3 broadcast television',
  },
  {
    id: '1.37:1',
    ratio: '1.37:1',
    name: 'Academy',
    category: 'classic_cinema',
    numericRatio: 1.37,
    description: 'Academy Ratio established by AMPAS in 1932',
  },
  {
    id: '1.66:1',
    ratio: '1.66:1',
    name: 'European Widescreen',
    category: 'classic_cinema',
    numericRatio: 1.66,
    description: 'European theatrical widescreen standard',
  },
  {
    id: '1.85:1',
    ratio: '1.85:1',
    name: 'Flat Cinema',
    category: 'classic_cinema',
    numericRatio: 1.85,
    description: 'US theatrical standard flat widescreen',
  },
  {
    id: '2:1',
    ratio: '2:1',
    name: 'Univisium',
    category: 'classic_cinema',
    numericRatio: 2.0,
    description: 'Vittorio Storaro Univisium cinema format',
  },

  // ── IMAX ──
  {
    id: '1.43:1',
    ratio: '1.43:1',
    name: 'IMAX Full Frame',
    category: 'imax',
    numericRatio: 1.43,
    subtitle: 'Framing preset only',
    description: '15/70mm IMAX dual-laser full frame framing preset',
  },
  {
    id: '1.90:1',
    ratio: '1.90:1',
    name: 'IMAX Digital',
    category: 'imax',
    numericRatio: 1.90,
    subtitle: 'Framing preset only',
    description: 'IMAX Digital xenon & single-laser theatrical framing preset',
  },

  // ── WIDE CINEMA ──
  {
    id: '2.20:1',
    ratio: '2.20:1',
    name: '70mm',
    category: 'wide_cinema',
    numericRatio: 2.20,
    description: 'Super Panavision 70 & Todd-AO cinema standard',
  },
  {
    id: '2.35:1',
    ratio: '2.35:1',
    name: 'CinemaScope',
    category: 'wide_cinema',
    numericRatio: 2.35,
    description: 'Classic 1950s-1970s anamorphic theatrical widescreen',
  },
  {
    id: '2.39:1',
    ratio: '2.39:1',
    name: 'Anamorphic',
    category: 'wide_cinema',
    numericRatio: 2.39,
    description: 'Modern SMPTE theatrical anamorphic scope',
  },
  {
    id: '2.55:1',
    ratio: '2.55:1',
    name: 'Historical CinemaScope',
    category: 'wide_cinema',
    numericRatio: 2.55,
    description: 'Original 1953 CinemaScope 4-track magnetic sound ratio',
  },
  {
    id: '2.76:1',
    ratio: '2.76:1',
    name: 'Ultra Panavision',
    category: 'wide_cinema',
    numericRatio: 2.76,
    description: 'Ultra Panavision 70 (The Hateful Eight / Ben-Hur)',
  },
  {
    id: '3:1',
    ratio: '3:1',
    name: 'Panorama',
    category: 'wide_cinema',
    numericRatio: 3.0,
    description: 'Ultra-wide panoramic strip format',
  },

  // ── OTHER ──
  {
    id: 'original',
    ratio: 'Original',
    name: 'Camera Feed (Native)',
    category: 'other',
    description: 'Uncropped camera sensor native field of view',
  },
  {
    id: 'custom',
    ratio: 'Custom',
    name: 'Custom Dimensions',
    category: 'other',
    description: 'User-specified width × height pixel frame',
  },
];

export const FORMAT_CATEGORIES: FormatCategoryGroup[] = [
  {
    id: 'photo',
    title: 'PHOTO',
    description: 'Classic photographic aspect ratios',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'photo'),
  },
  {
    id: 'portrait',
    title: 'PORTRAIT',
    description: 'Vertical still and social formats',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'portrait'),
  },
  {
    id: 'classic_cinema',
    title: 'CLASSIC CINEMA',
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
    title: 'WIDE CINEMA',
    description: 'Anamorphic and ultra-wide cinematic ratios',
    presets: FORMAT_PRESETS.filter((p) => p.category === 'wide_cinema'),
  },
  {
    id: 'other',
    title: 'OTHER',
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
