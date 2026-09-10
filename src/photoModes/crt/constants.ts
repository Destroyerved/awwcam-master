import { CrtPhosphorType } from './types';

export const CRT_PHOSPHOR_COLORS: Record<CrtPhosphorType, [number, number, number]> = {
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
  { id: 'white', label: 'WHITE', dotColor: '#E5F0FF' },
  { id: 'green', label: 'GREEN', dotColor: '#33FF55' },
  { id: 'amber', label: 'AMBER', dotColor: '#FFAA22' },
] as const;
