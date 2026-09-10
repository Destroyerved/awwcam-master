import { describe, it, expect, beforeEach } from 'vitest';
import {
  receiptPaperFragmentShader,
  RECEIPT_PAPER_COLOR,
  RECEIPT_INK_COLOR,
  RECEIPT_PAPER_RGB,
  RECEIPT_INK_RGB,
  getNextTransactionNumber,
  resetTransactionCounter,
  formatReceiptTimestamp,
  compositeReceiptImage,
} from './index';

describe('Receipt Paper Photo Mode', () => {
  beforeEach(() => {
    resetTransactionCounter(1);
  });

  describe('Shader', () => {
    it('defines standard GLSL ES 3.00 uniforms and Bayer dither logic', () => {
      expect(receiptPaperFragmentShader).toContain('#version 300 es');
      expect(receiptPaperFragmentShader).toContain('uniform sampler2D u_videoTexture;');
      expect(receiptPaperFragmentShader).toContain('uniform vec2 u_resolution;');
      expect(receiptPaperFragmentShader).toContain('float bayer4(');
      expect(receiptPaperFragmentShader).toContain('vec3 paperColor = vec3(0.941, 0.918, 0.839);');
      expect(receiptPaperFragmentShader).toContain('vec3 inkColor = vec3(0.102, 0.102, 0.102);');
      expect(receiptPaperFragmentShader).toContain('fragColor = vec4(col, 1.0);');
    });

    it('exports proper RGB and HEX constants matching thermal paper tone', () => {
      expect(RECEIPT_PAPER_COLOR).toBe('#F0EAD6');
      expect(RECEIPT_INK_COLOR).toBe('#1A1A1A');
      expect(RECEIPT_PAPER_RGB).toEqual([0.941, 0.918, 0.839]);
      expect(RECEIPT_INK_RGB).toEqual([0.102, 0.102, 0.102]);
    });
  });

  describe('Transaction Counter & Formatting', () => {
    it('increments sequential transaction numbers formatted as TXN #000001', () => {
      const txn1 = getNextTransactionNumber();
      expect(txn1).toBe('TXN #000001');

      const txn2 = getNextTransactionNumber();
      expect(txn2).toBe('TXN #000002');

      const txn3 = getNextTransactionNumber();
      expect(txn3).toBe('TXN #000003');
    });

    it('resets transaction counter to custom starting number', () => {
      resetTransactionCounter(404);
      expect(getNextTransactionNumber()).toBe('TXN #000404');
    });

    it('formats timestamp in standard POS format', () => {
      const date = new Date(2026, 8, 10, 14, 30, 0); // Sep 10, 2026 14:30:00
      expect(formatReceiptTimestamp(date)).toBe('2026-09-10 14:30:00');
    });
  });

  describe('Receipt Chrome Compositor', () => {
    it('composites receipt roll canvas with header, photo, footer and torn edge', () => {
      const mockPhotoCanvas = document.createElement('canvas');
      mockPhotoCanvas.width = 300;
      mockPhotoCanvas.height = 700; // 3:7 ratio

      const composite = compositeReceiptImage(mockPhotoCanvas, {
        storeName: 'TEST STORE',
        txnNumber: 'TXN #000999',
      });

      expect(composite).toBeDefined();
      expect(composite.width).toBe(300);
      expect(composite.height).toBeGreaterThan(700); // Expanded for header + footer + tear
    });
  });
});
