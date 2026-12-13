import { ReceiptChromeConfig } from './types';

/**
 * Thermal receipt paper color tones.
 * Base paper: Warm eggshell / cream (#F0EAD6)
 * Printed ink: Near-black thermal pigment (#1A1A1A)
 */
export const RECEIPT_PAPER_COLOR = '#F0EAD6';
export const RECEIPT_INK_COLOR = '#1A1A1A';

export const RECEIPT_PAPER_RGB: [number, number, number] = [0.941, 0.918, 0.839];
export const RECEIPT_INK_RGB: [number, number, number] = [0.102, 0.102, 0.102];

export type ReceiptPaperTone = 'cream' | 'white' | 'aged';

export interface ReceiptPaperOption {
  id: ReceiptPaperTone;
  label: string;
  hex: string;
  rgb: [number, number, number];
}

export const RECEIPT_PAPER_OPTIONS: readonly ReceiptPaperOption[] = [
  { id: 'cream', label: 'CREAM', hex: '#F0EAD6', rgb: [0.941, 0.918, 0.839] },
  { id: 'white', label: 'WHITE', hex: '#FAFAFA', rgb: [0.980, 0.980, 0.980] },
  { id: 'aged', label: 'AGED', hex: '#E8DCB8', rgb: [0.910, 0.863, 0.722] },
] as const;

export const DEFAULT_RECEIPT_CHROME_CONFIG: ReceiptChromeConfig = {
  paperColor: RECEIPT_PAPER_COLOR,
  inkColor: RECEIPT_INK_COLOR,
  sideMarginPercent: 0.06,
  headerHeightRatio: 0.18,
  footerHeightRatio: 0.22,
  tornEdgeDepthRatio: 0.03,
};

export const RECEIPT_STORE_NAME = '* * *  A W W C A M  * * *';
export const RECEIPT_STORE_ADDRESS = 'STORE #0404 // 127.0.0.1';
export const RECEIPT_STORE_TAGLINE = 'THERMAL RECEIPT PRINTER EMULATION';
export const RECEIPT_THANK_YOU = 'THANK YOU FOR YOUR VISIT';
export const RECEIPT_HAVE_NICE_DAY = '* * * HAVE A NICE DAY * * *';
export const RECEIPT_ITEM_DESC = 'ITEM: 1x SNAPSHOT (1-BIT)';
export const RECEIPT_AUTH_CODE = 'AUTH: 200 OK // AUTO-LOG';
