import { describe, it, expect, beforeEach } from 'vitest';
import { useCaptureStore } from './captureStore';
import { useDigicamStore } from './digicamStore';
import { useFilterStore } from './filterStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';

describe('Requirement 7 & 8 — Digicam Compatibility & Format State Independence', () => {
  beforeEach(() => {
    useCaptureStore.setState({
      aspectRatio: '4:3',
      savedUserAspectRatio: '4:3',
      isFormatLocked: false,
      outputResolution: 'maximum',
    });
    useDigicamStore.setState({
      activeDigicamId: 'ccd-03',
    });
    useFilterStore.setState({
      activeFilterId: 'monochrome',
      activePhotoModeId: 'crt',
      activePaletteId: 'amber',
      activeTintId: 'warm-cyan',
      tintIntensity: 0.8,
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES, exposure: 0.25, contrast: 0.15 },
    });
  });

  it('defaults to 4:3 when a Digicam profile is selected if format is unlocked', () => {
    useCaptureStore.setState({ aspectRatio: '16:9', isFormatLocked: false });

    // Switch digicam profile
    useDigicamStore.getState().setActiveDigicamId('ccd-01');

    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useCaptureStore.getState().aspectRatio).toBe('4:3');
  });

  it('never silently overrides a manually locked aspect ratio on Digicam profile change', () => {
    // User explicitly selects 2.39:1 Anamorphic format
    useCaptureStore.getState().setAspectRatio('2.39:1', true);
    expect(useCaptureStore.getState().isFormatLocked).toBe(true);
    expect(useCaptureStore.getState().aspectRatio).toBe('2.39:1');

    // Switch digicam profile
    useDigicamStore.getState().setActiveDigicamId('ccd-02');

    // Profile switched, but 2.39:1 remains locked!
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useCaptureStore.getState().aspectRatio).toBe('2.39:1');
  });

  it('allows user to override default 4:3 at any time while using a Digicam', () => {
    useDigicamStore.getState().setActiveDigicamId('ccd-03');
    expect(useCaptureStore.getState().aspectRatio).toBe('4:3');

    // User overrides to 1:1 Square
    useCaptureStore.getState().setAspectRatio('1:1', true);
    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
  });

  it('changing format does NOT reset Digicam, Photo Mode, Filter, Palette, or Tone', () => {
    // Initial active states
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(useFilterStore.getState().activeFilterId).toBe('monochrome');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('amber');
    expect(useFilterStore.getState().activeTintId).toBe('warm-cyan');
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.25);

    // Change format to IMAX 1.43:1
    useCaptureStore.getState().setAspectRatio('1.43:1');

    // Verify all other state remains completely intact
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(useFilterStore.getState().activeFilterId).toBe('monochrome');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('amber');
    expect(useFilterStore.getState().activeTintId).toBe('warm-cyan');
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.25);

    // Change format to Custom
    useCaptureStore.getState().setCustomDimensions({ width: 1000, height: 700 });

    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(useFilterStore.getState().activeFilterId).toBe('monochrome');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
  });
});
