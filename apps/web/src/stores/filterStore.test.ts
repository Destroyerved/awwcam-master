import { describe, it, expect, beforeEach } from 'vitest';
import { useFilterStore } from './filterStore';
import { useCaptureStore } from './captureStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { DEFAULT_TINT_ID } from '../filters/tints';

describe('filterStore, adjustment, and tone lifecycle', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
  });

  it('initializes with none (ORIGINAL) default filter, default adjustments, and neutral tint', () => {
    expect(useFilterStore.getState().activeFilterId).toBe('none');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
    expect(useFilterStore.getState().activeTintId).toBe(DEFAULT_TINT_ID);
    expect(useFilterStore.getState().tintIntensity).toBe(1.0);
  });

  it('updates specific adjustment override', () => {
    useFilterStore.getState().setAdjustmentOverride('exposure', 0.5);
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.5);
    expect(useFilterStore.getState().adjustmentOverrides.intensity).toBe(100);
  });

  it('updates active tint and tint intensity independently from look filters', () => {
    useFilterStore.getState().setActiveTintId('sepia');
    useFilterStore.getState().setTintIntensity(0.65);

    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(useFilterStore.getState().tintIntensity).toBe(0.65);

    // Switching Look filter preserves the active Tone/Tint
    useFilterStore.getState().setActiveFilterId('noir');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(useFilterStore.getState().tintIntensity).toBe(0.65);
  });

  it('automatically resets adjustments to defaults when switching filters', () => {
    useFilterStore.getState().setAdjustmentOverrides({
      intensity: 30,
      exposure: -0.5,
      contrast: 40,
      sharpness: 60,
    });

    expect(useFilterStore.getState().adjustmentOverrides.intensity).toBe(30);

    // Switch filter to noir
    useFilterStore.getState().setActiveFilterId('noir');

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('resets adjustments when calling resetAdjustments()', () => {
    useFilterStore.getState().setAdjustmentOverrides({
      intensity: 20,
      grain: 0,
      vignette: 0,
    });

    useFilterStore.getState().resetAdjustments();

    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('resets tint when calling resetTint()', () => {
    useFilterStore.getState().setActiveTintId('cyanotype');
    useFilterStore.getState().setTintIntensity(0.5);

    useFilterStore.getState().resetTint();

    expect(useFilterStore.getState().activeTintId).toBe(DEFAULT_TINT_ID);
    expect(useFilterStore.getState().tintIntensity).toBe(1.0);
  });

  it('manages toneMode and palette lifecycle with full custom palette channel updates', () => {
    expect(useFilterStore.getState().toneMode).toBe('tint');
    expect(useFilterStore.getState().activePaletteId).toBe('none');
    expect(useFilterStore.getState().paletteStrength).toBe(1.0);

    // Switch toneMode to palette
    useFilterStore.getState().setToneMode('palette');
    expect(useFilterStore.getState().toneMode).toBe('palette');

    // Set active palette and strength
    useFilterStore.getState().setActivePaletteId('golden-hour');
    useFilterStore.getState().setPaletteStrength(0.85);
    expect(useFilterStore.getState().activePaletteId).toBe('golden-hour');
    expect(useFilterStore.getState().paletteStrength).toBe(0.85);

    // Update custom palette channel directly
    useFilterStore.getState().setCustomPaletteChannel('shadow', {
      hue: 240,
      saturation: 80,
      lightness: 20,
    });
    expect(useFilterStore.getState().customPalette.shadow.hue).toBe(240);

    // Update channel via hex
    useFilterStore.getState().setCustomPaletteChannelHex('highlight', '#00FFCC');
    expect(useFilterStore.getState().customPalette.highlight.lightness).toBeGreaterThan(0);

    // Reset palette
    useFilterStore.getState().resetPalette();
    expect(useFilterStore.getState().activePaletteId).toBe('none');
    expect(useFilterStore.getState().paletteStrength).toBe(1.0);
  });

  it('manages activePhotoModeId lifecycle and resets without clearing other state', () => {
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');

    useFilterStore.getState().setActivePhotoMode('crt');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // Setting Photo Mode preserves active filter & tone settings
    useFilterStore.getState().setActiveFilterId('noir');
    useFilterStore.getState().setActiveTintId('sepia');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // Resetting photo mode returns to 'none' while keeping filter/tint intact
    useFilterStore.getState().resetPhotoMode();
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');
  });

  it('strictly preserves orthogonality: LOOK, PALETTE, TONE, and PHOTO MODES do not overwrite each other', () => {
    // 1. Initial State
    useFilterStore.getState().setActivePhotoMode('crt');
    useFilterStore.getState().setActiveFilterId('noir');
    useFilterStore.getState().setActivePaletteId('golden-hour');
    useFilterStore.getState().setAdjustmentOverride('exposure', 0.25);

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePaletteId).toBe('golden-hour');
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.25);

    // 2. Changing LOOK -> chrome preserves PHOTO MODE -> CRT
    useFilterStore.getState().setActiveFilterId('chrome');
    expect(useFilterStore.getState().activeFilterId).toBe('chrome');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 3. Changing PALETTE -> cyberpunk preserves PHOTO MODE -> CRT
    useFilterStore.getState().setActivePaletteId('cyberpunk');
    expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 4. Changing PHOTO MODE -> 1-BIT preserves existing LOOK, PALETTE, and TONE state
    useFilterStore.getState().setAdjustmentOverride('contrast', 15);
    useFilterStore.getState().setActivePhotoMode('1-bit');

    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    expect(useFilterStore.getState().activeFilterId).toBe('chrome');
    expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
  });

  it('locks aspect ratio to 3:7 when receipt mode is selected and restores user ratio when leaving', () => {
    // Start with 16:9 aspect ratio
    useCaptureStore.getState().setAspectRatio('16:9');
    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');

    // Switch to receipt mode
    useFilterStore.getState().setActivePhotoMode('receipt');
    expect(useFilterStore.getState().activePhotoModeId).toBe('receipt');
    expect(useCaptureStore.getState().aspectRatio).toBe('3:7');

    // Switch to another mode (e.g. crt)
    useFilterStore.getState().setActivePhotoMode('crt');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');

    // Switch to receipt again
    useFilterStore.getState().setActivePhotoMode('receipt');
    expect(useCaptureStore.getState().aspectRatio).toBe('3:7');

    // Reset photo mode
    useFilterStore.getState().resetPhotoMode();
    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');
  });

  it('manages depthRamp state (turbo, viridis, grayscale)', () => {
    expect(useFilterStore.getState().depthRamp).toBe('turbo');

    useFilterStore.getState().setDepthRamp('viridis');
    expect(useFilterStore.getState().depthRamp).toBe('viridis');

    useFilterStore.getState().setDepthRamp('grayscale');
    expect(useFilterStore.getState().depthRamp).toBe('grayscale');

    useFilterStore.getState().resetFilter();
    expect(useFilterStore.getState().depthRamp).toBe('turbo');
  });

  it('manages nightVisionPhosphor and nightVisionMask state and resets properly', () => {
    expect(useFilterStore.getState().nightVisionPhosphor).toBe('green');
    expect(useFilterStore.getState().nightVisionMask).toBe('circle');

    useFilterStore.getState().setNightVisionPhosphor('white');
    expect(useFilterStore.getState().nightVisionPhosphor).toBe('white');

    useFilterStore.getState().setNightVisionMask('binocular');
    expect(useFilterStore.getState().nightVisionMask).toBe('binocular');

    useFilterStore.getState().resetFilter();
    expect(useFilterStore.getState().nightVisionPhosphor).toBe('green');
    expect(useFilterStore.getState().nightVisionMask).toBe('circle');
  });

  it('manages receipt paper fine controls (contrast, paper tone, tear amount)', () => {
    expect(useFilterStore.getState().receiptContrast).toBe(1.20);
    expect(useFilterStore.getState().receiptPaperTone).toBe('cream');
    expect(useFilterStore.getState().receiptTearAmount).toBe(0.30);

    useFilterStore.getState().setReceiptContrast(1.50);
    expect(useFilterStore.getState().receiptContrast).toBe(1.50);

    useFilterStore.getState().setReceiptPaperTone('aged');
    expect(useFilterStore.getState().receiptPaperTone).toBe('aged');

    useFilterStore.getState().setReceiptTearAmount(0.65);
    expect(useFilterStore.getState().receiptTearAmount).toBe(0.65);

    useFilterStore.getState().resetFilter();
    expect(useFilterStore.getState().receiptContrast).toBe(1.20);
    expect(useFilterStore.getState().receiptPaperTone).toBe('cream');
    expect(useFilterStore.getState().receiptTearAmount).toBe(0.30);
  });
});
