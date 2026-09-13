export type OneBitMatrixType = '4x4' | '8x8';
export type OneBitPaletteType = 'mono' | 'newspaper' | 'gameboy' | 'amber' | 'cyan';

export interface OneBitParameters {
  /** Master intensity blend [0, 1] */
  intensity: number;
  /** Luminance threshold center bias [0, 1] */
  threshold: number;
  /** Pre-quantization contrast multiplier [0.5, 2.0] */
  contrast: number;
  /** Spatial pixel scale for dither cells [1, 8] */
  ditherSize: number;
  /** Bayer matrix dimension ('4x4' or '8x8') */
  matrix: OneBitMatrixType;
  /** Ink and paper color preset */
  palette: OneBitPaletteType;
}

export interface OneBitShaderParameters {
  oneBitIntensity?: number;
  oneBitThreshold?: number;
  oneBitContrast?: number;
  oneBitDitherSize?: number;
  oneBitMatrixType?: number; // 1.0 = 4x4, 2.0 = 8x8
  oneBitInkColor?: [number, number, number];
  oneBitPaperColor?: [number, number, number];
  ditherMode?: number;
}
