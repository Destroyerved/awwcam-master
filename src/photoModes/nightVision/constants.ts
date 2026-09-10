import { NightVisionPhosphorType, NightVisionMaskType } from './types';

export const NIGHT_VISION_PHOSPHOR_COLORS: Record<
  NightVisionPhosphorType,
  [number, number, number]
> = {
  green: [0.45, 1.0, 0.28], // P43 Phosphor yellow-green (~#73FF47)
  white: [0.85, 0.96, 1.0], // Gen 3+ White Phosphor (~#D8F4FF)
  amber: [1.0, 0.75, 0.25], // Amber / Thermal Night Vision (~#FFBF40)
};

export interface NightVisionPhosphorOption {
  id: NightVisionPhosphorType;
  label: string;
  dotColor: string;
}

export const NIGHT_VISION_PHOSPHOR_OPTIONS: readonly NightVisionPhosphorOption[] = [
  { id: 'green', label: 'P43 GREEN', dotColor: '#73FF47' },
  { id: 'white', label: 'WP WHITE', dotColor: '#D8F4FF' },
  { id: 'amber', label: 'AMBER', dotColor: '#FFBF40' },
] as const;

export interface NightVisionMaskOption {
  id: NightVisionMaskType;
  label: string;
  modeValue: number; // 0.0 = full, 1.0 = circle, 2.0 = binocular
}

export const NIGHT_VISION_MASK_OPTIONS: readonly NightVisionMaskOption[] = [
  { id: 'circle', label: 'CIRCLE', modeValue: 1.0 },
  { id: 'binocular', label: 'DUAL', modeValue: 2.0 },
  { id: 'full', label: 'FULL', modeValue: 0.0 },
] as const;

export const DEFAULT_NIGHT_VISION_PHOSPHOR: NightVisionPhosphorType = 'green';
export const DEFAULT_NIGHT_VISION_MASK: NightVisionMaskType = 'circle';
export const DEFAULT_NIGHT_VISION_GAIN = 0.75;
export const DEFAULT_NIGHT_VISION_NOISE = 0.18;
