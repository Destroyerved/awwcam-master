import { describe, it, expect } from 'vitest';
import {
  PHOTO_MODE_REGISTRY,
  DEFAULT_PHOTO_MODE_ID,
  getPhotoModeById,
} from './registry';

describe('PHOTO_MODE_REGISTRY', () => {
  it('starts with none / OFF default mode', () => {
    expect(PHOTO_MODE_REGISTRY[0].id).toBe('none');
    expect(DEFAULT_PHOTO_MODE_ID).toBe('none');
  });

  it('contains expected starter photo modes', () => {
    const ids = PHOTO_MODE_REGISTRY.map((m) => m.id);
    expect(ids).toContain('none');
    expect(ids).toContain('crt');
    expect(ids).toContain('night-vision');
    expect(ids).toContain('datamosh');
    expect(ids).toContain('receipt');
    expect(ids).toContain('depth-map');
    expect(ids).toContain('blob-tracking');
  });

  it('correctly sets requiresPreviousFrame on datamosh', () => {
    const datamosh = getPhotoModeById('datamosh');
    expect(datamosh.requiresPreviousFrame).toBe(true);
  });

  it('correctly sets requiresAnalysisCanvas on blob-tracking', () => {
    const blobTracking = getPhotoModeById('blob-tracking');
    expect(blobTracking.requiresAnalysisCanvas).toBe(true);
  });

  it('safely falls back to default mode on invalid ID', () => {
    const invalid = getPhotoModeById('non-existent-mode-xyz');
    expect(invalid.id).toBe('none');
  });

  it('looks up mode case-insensitively or by label', () => {
    expect(getPhotoModeById('CRT').id).toBe('crt');
    expect(getPhotoModeById('night vision').id).toBe('night-vision');
    expect(getPhotoModeById('RECEIPT PAPER').id).toBe('receipt');
    expect(getPhotoModeById('receipt-paper').id).toBe('receipt');
  });

  it('correctly configures receipt photo mode with shader, overlay, and 3:7 default aspect ratio', () => {
    const receipt = getPhotoModeById('receipt');
    expect(receipt.id).toBe('receipt');
    expect(receipt.rendererKind).toBe('shader-plus-overlay');
    expect(receipt.defaultAspectRatio).toBe('3:7');
    expect(receipt.fragmentShader).toBeDefined();
    expect(receipt.fragmentShader).toContain('#version 300 es');
  });
});
