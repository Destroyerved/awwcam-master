import { OneBitMatrixType, OneBitPaletteType, OneBitParameters } from './types';

export const ONE_BIT_DEFAULTS: Readonly<OneBitParameters> = {
  intensity: 1.0,
  threshold: 0.50,
  contrast: 1.20,
  ditherSize: 2,
  matrix: '8x8',
  palette: 'mono',
} as const;

export const ONE_BIT_CONTROL_LIMITS = {
  threshold: { min: 0.0, max: 1.0, step: 0.01, default: 0.50 },
  contrast: { min: 0.5, max: 2.0, step: 0.05, default: 1.20 },
  ditherSize: { min: 1, max: 8, step: 1, default: 2 },
  intensity: { min: 0.0, max: 1.0, step: 0.01, default: 1.0 },
} as const;

export interface OneBitPaletteOption {
  id: OneBitPaletteType;
  label: string;
  ink: [number, number, number];
  paper: [number, number, number];
  inkHex: string;
  paperHex: string;
}

export const ONE_BIT_PALETTES: Record<OneBitPaletteType, OneBitPaletteOption> = {
  mono: {
    id: 'mono',
    label: 'MONO',
    ink: [0.04, 0.04, 0.04],
    paper: [0.96, 0.96, 0.94],
    inkHex: '#0A0A0A',
    paperHex: '#F5F5F0',
  },
  newspaper: {
    id: 'newspaper',
    label: 'NEWSPAPER',
    ink: [0.10, 0.10, 0.10],
    paper: [0.92, 0.90, 0.86],
    inkHex: '#1A1A1A',
    paperHex: '#EAE6DC',
  },
  gameboy: {
    id: 'gameboy',
    label: 'GAMEBOY',
    ink: [0.06, 0.22, 0.06],
    paper: [0.55, 0.67, 0.06],
    inkHex: '#0F380F',
    paperHex: '#8BAC0F',
  },
  amber: {
    id: 'amber',
    label: 'AMBER',
    ink: [0.10, 0.05, 0.00],
    paper: [1.00, 0.69, 0.00],
    inkHex: '#1A0D00',
    paperHex: '#FFB000',
  },
  cyan: {
    id: 'cyan',
    label: 'CYAN',
    ink: [0.02, 0.06, 0.10],
    paper: [0.00, 0.94, 1.00],
    inkHex: '#05101A',
    paperHex: '#00F0FF',
  },
};

export const ONE_BIT_PALETTE_OPTIONS: readonly OneBitPaletteOption[] = [
  ONE_BIT_PALETTES.mono,
  ONE_BIT_PALETTES.newspaper,
  ONE_BIT_PALETTES.gameboy,
  ONE_BIT_PALETTES.amber,
  ONE_BIT_PALETTES.cyan,
] as const;

export interface OneBitMatrixOption {
  id: OneBitMatrixType;
  label: string;
}

export const ONE_BIT_MATRIX_OPTIONS: readonly OneBitMatrixOption[] = [
  { id: '4x4', label: '4×4' },
  { id: '8x8', label: '8×8' },
] as const;
