import { CrtParameters, CrtPhosphorType } from './types';

export const CRT_DEFAULTS: Readonly<CrtParameters> = {
  intensity: 1.0,
  barrelDistortion: 0.08,
  scanlineStrength: 0.40,
  scanlineDensity: 1.0,
  chromaticAberration: 0.005,
  bloom: 0.30,
  jitter: 0.01,
  phosphor: 'white',
} as const;

export const CRT_CONTROL_LIMITS = {
  intensity: { min: 0, max: 1, step: 0.01, default: 1.0 },
  barrelDistortion: { min: 0, max: 0.20, step: 0.005, default: 0.08 },
  scanlineStrength: { min: 0, max: 1, step: 0.01, default: 0.40 },
  scanlineDensity: { min: 0.2, max: 2.0, step: 0.05, default: 1.0 },
  chromaticAberration: { min: 0, max: 0.02, step: 0.001, default: 0.005 },
  bloom: { min: 0, max: 1, step: 0.01, default: 0.30 },
  jitter: { min: 0, max: 0.05, step: 0.001, default: 0.01 },
} as const;

export const CRT_PHOSPHOR_COLORS: Record<CrtPhosphorType, [number, number, number]> = {
  color: [1.0, 1.0, 1.0],
  white: [0.96, 0.98, 1.0],
  green: [0.2, 1.0, 0.35],
  amber: [1.0, 0.72, 0.2],
};

export interface CrtPhosphorOption {
  id: CrtPhosphorType;
  label: string;
  dotColor: string;
}

export const CRT_PHOSPHOR_OPTIONS: readonly CrtPhosphorOption[] = [
  { id: 'color', label: 'RGB', dotColor: '#38BDF8' },
  { id: 'white', label: 'WHITE', dotColor: '#E5F0FF' },
  { id: 'green', label: 'GREEN', dotColor: '#33FF55' },
  { id: 'amber', label: 'AMBER', dotColor: '#FFAA22' },
] as const;

