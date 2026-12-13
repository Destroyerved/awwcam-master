import { describe, it, expect } from 'vitest';
import {
  PHOTO_MODE_REGISTRY,
  DEFAULT_PHOTO_MODE_ID,
  getPhotoModeById,
  validatePhotoMode,
  doesModeRequirePreviousFrame,
  doesModeRequireAnalysis,
  resolvePhotoModeAspectRatio,
} from './index';

describe('PHOTO_MODE_REGISTRY', () => {
  it('starts with none / OFF default mode', () => {
    expect(PHOTO_MODE_REGISTRY[0].id).toBe('none');
    expect(DEFAULT_PHOTO_MODE_ID).toBe('none');
  });

  it('contains all 8 dedicated photo modes with unique IDs and categories', () => {
    expect(PHOTO_MODE_REGISTRY).toHaveLength(8);
    const ids = PHOTO_MODE_REGISTRY.map((m) => m.id);
    expect(ids).toEqual([
      'none',
      'crt',
      '1-bit',
      'night-vision',
      'receipt',
      'depth-map',
      'blob-tracking',
      'datamosh',
    ]);

    PHOTO_MODE_REGISTRY.forEach((mode) => {
      expect(mode.id).toBeDefined();
      expect(mode.name).toBeDefined();
      expect(mode.label).toBeDefined();
      expect(mode.description).toBeDefined();
      expect(mode.category).toBeDefined();
      expect(mode.processingType).toBeDefined();
      expect(mode.rendererKind).toBeDefined();
    });
  });

  it('correctly configures 1-BIT photo mode with shader and retro category', () => {
    const oneBit = getPhotoModeById('1-bit');
    expect(oneBit.id).toBe('1-bit');
    expect(oneBit.name).toBe('1-BIT');
    expect(oneBit.category).toBe('retro');
    expect(oneBit.processingType).toBe('shader');
    expect(oneBit.fragmentShader).toBeDefined();
    expect(oneBit.fragmentShader).toContain('#version 300 es');
    expect(oneBit.fragmentShader).toContain('bayer8x8');
  });

  it('correctly sets requiresPreviousFrame and requiresFramebuffer on datamosh', () => {
    const datamosh = getPhotoModeById('datamosh');
    expect(datamosh.requiresPreviousFrame).toBe(true);
    expect(datamosh.requiresFramebuffer).toBe(true);
    expect(doesModeRequirePreviousFrame('datamosh')).toBe(true);
    expect(doesModeRequirePreviousFrame('crt')).toBe(false);
  });

  it('correctly sets requiresAnalysisCanvas and requiresCpuProcessing on blob-tracking', () => {
    const blobTracking = getPhotoModeById('blob-tracking');
    expect(blobTracking.requiresAnalysisCanvas).toBe(true);
    expect(blobTracking.requiresCpuProcessing).toBe(true);
    expect(doesModeRequireAnalysis('blob-tracking')).toBe(true);
    expect(doesModeRequireAnalysis('1-bit')).toBe(false);
  });

  it('safely falls back to default mode on invalid ID', () => {
    const invalid = getPhotoModeById('non-existent-mode-xyz');
    expect(invalid.id).toBe('none');
    expect(validatePhotoMode('non-existent-mode-xyz').id).toBe('none');
    expect(validatePhotoMode(null).id).toBe('none');
  });

  it('looks up mode case-insensitively or by label/alias', () => {
    expect(getPhotoModeById('CRT').id).toBe('crt');
    expect(getPhotoModeById('1-BIT').id).toBe('1-bit');
    expect(getPhotoModeById('1bit').id).toBe('1-bit');
    expect(getPhotoModeById('night vision').id).toBe('night-vision');
    expect(getPhotoModeById('RECEIPT').id).toBe('receipt');
    expect(getPhotoModeById('receipt-paper').id).toBe('receipt');
    expect(getPhotoModeById('BLOB TRACK').id).toBe('blob-tracking');
  });

  it('correctly configures receipt photo mode with shader, overlay, and 3:7 default aspect ratio', () => {
    const receipt = getPhotoModeById('receipt');
    expect(receipt.id).toBe('receipt');
    expect(receipt.rendererKind).toBe('shader-plus-overlay');
    expect(receipt.defaultAspectRatio).toBe('3:7');
    expect(receipt.forceAspectRatio).toBeCloseTo(3 / 7);
    expect(receipt.fragmentShader).toBeDefined();
    expect(receipt.fragmentShader).toContain('#version 300 es');
    expect(resolvePhotoModeAspectRatio('receipt', '4:3')).toBe('3:7');
    expect(resolvePhotoModeAspectRatio('crt', '4:3')).toBe('4:3');
  });

  it('supports continuous switching: CRT -> 1-BIT -> NIGHT VISION -> NONE', () => {
    const sequence = ['crt', '1-bit', 'night-vision', 'none'];
    sequence.forEach((modeId) => {
      const mode = getPhotoModeById(modeId);
      expect(mode.id).toBe(modeId);
      expect(mode.name).toBeDefined();
      expect(mode.description).toBeDefined();
    });
  });

  it('verifies all 7 independent photo modes + NONE have dedicated definitions', () => {
    const expectedModes = [
      { id: 'none', category: 'standard', rendererKind: 'shader' },
      { id: 'crt', category: 'retro', rendererKind: 'shader' },
      { id: '1-bit', category: 'retro', rendererKind: 'shader' },
      { id: 'night-vision', category: 'sensor', rendererKind: 'shader-plus-overlay' },
      { id: 'receipt', category: 'print', rendererKind: 'shader-plus-overlay' },
      { id: 'depth-map', category: 'sensor', rendererKind: 'shader' },
      { id: 'blob-tracking', category: 'vision', rendererKind: 'shader-plus-overlay' },
      { id: 'datamosh', category: 'experimental', rendererKind: 'shader-multipass' },
    ];

    expectedModes.forEach(({ id, category, rendererKind }) => {
      const mode = getPhotoModeById(id);
      expect(mode.id).toBe(id);
      expect(mode.category).toBe(category);
      expect(mode.rendererKind).toBe(rendererKind);
    });
  });
});

