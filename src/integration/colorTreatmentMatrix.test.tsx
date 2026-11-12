import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useColorTreatmentStore } from '../stores/colorTreatmentStore';
import { useFilterStore } from '../stores/filterStore';
import { useCaptureStore } from '../stores/captureStore';
import { useDigicamStore } from '../stores/digicamStore';
import { getFilterById } from '../filters/registry';
import { getTintById, getPaletteById, hexToRgbNormalized } from '../filters/tints';
import { applyAdjustments } from '../filters/applyAdjustments';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import { ReviewScreen } from '../components/review/ReviewScreen';
import { photoRepository } from '../storage/photoRepository';
import { getDB, closeDB } from '../storage/db';
import * as fileSaver from '../utils/fileSaver';
import type { CaptureResult } from '../capture/capturePipeline';

describe('Color Treatment Compatibility Matrix (15 Scenarios)', () => {
  beforeEach(async () => {
    useColorTreatmentStore.getState().resetColorTreatment();
    useFilterStore.setState({
      activeFilterId: 'classic',
      activePaletteId: 'none',
      activeTintId: 'none',
      activePhotoModeId: 'normal',
    });
    useCaptureStore.setState({
      aspectRatio: '4:3',
      lastCapturedResult: null,
    });
    const db = await getDB();
    await db.clear('photos');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await closeDB();
  });

  // Scenario 1: Monochrome neutral grayscale
  it('Scenario 1: Monochrome neutral grayscale', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#808080');
    useColorTreatmentStore.getState().setMonochromeStrength(1.0);

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'monochrome',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.colorTreatmentType).toBe(1.0);
    expect(params.monoStrength).toBe(1.0);
    expect(params.monoColor![0]).toBeCloseTo(0.5, 1);
    expect(params.monoColor![1]).toBeCloseTo(0.5, 1);
    expect(params.monoColor![2]).toBeCloseTo(0.5, 1);
  });

  // Scenario 2: Monochrome custom blue
  it('Scenario 2: Monochrome custom blue (#829CB8)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#829CB8');
    useColorTreatmentStore.getState().setMonochromeStrength(0.85);

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'monochrome',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    const [r, g, b] = hexToRgbNormalized('#829CB8');
    expect(params.colorTreatmentType).toBe(1.0);
    expect(params.monoColor![0]).toBeCloseTo(r, 4);
    expect(params.monoColor![1]).toBeCloseTo(g, 4);
    expect(params.monoColor![2]).toBeCloseTo(b, 4);
    expect(params.monoStrength).toBe(0.85);
  });

  // Scenario 3: Monochrome custom red
  it('Scenario 3: Monochrome custom red (#FF0000)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#FF0000');
    useColorTreatmentStore.getState().setMonochromeStrength(0.9);

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'monochrome',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.monoColor).toEqual([1.0, 0.0, 0.0]);
    expect(params.monoStrength).toBe(0.9);
  });

  // Scenario 4: Monochrome custom green
  it('Scenario 4: Monochrome custom green (#00FF00)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#00FF00');

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'monochrome',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.monoColor).toEqual([0.0, 1.0, 0.0]);
  });

  // Scenario 5: Duotone two neutral colors
  it('Scenario 5: Duotone two neutral colors (#111111 / #EEEEEE)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#111111');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#EEEEEE');
    useColorTreatmentStore.getState().setDuotoneStrength(1.0);

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.colorTreatmentType).toBe(2.0);
    const shadowRgb = hexToRgbNormalized('#111111');
    const highlightRgb = hexToRgbNormalized('#EEEEEE');
    expect(params.duoShadowColor![0]).toBeCloseTo(shadowRgb[0], 4);
    expect(params.duoHighlightColor![0]).toBeCloseTo(highlightRgb[0], 4);
  });

  // Scenario 6: Duotone blue shadows / warm highlights
  it('Scenario 6: Duotone blue shadows (#0A1B2C) / warm highlights (#F4E8D0)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#0A1B2C');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#F4E8D0');
    useColorTreatmentStore.getState().setDuotoneMidpoint(0.48);

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.duoMidpoint).toBe(0.48);
    const shadowRgb = hexToRgbNormalized('#0A1B2C');
    const highlightRgb = hexToRgbNormalized('#F4E8D0');
    expect(params.duoShadowColor![0]).toBeCloseTo(shadowRgb[0], 3);
    expect(params.duoHighlightColor![0]).toBeCloseTo(highlightRgb[0], 3);
  });

  // Scenario 7: Duotone two contrasting colors
  it('Scenario 7: Duotone two contrasting colors (#10002B / #FF9E00)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#10002B');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#FF9E00');
    useColorTreatmentStore.getState().setDuotoneSettings({ contrast: 1.25 });

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.duoContrast).toBe(1.25);
    expect(params.colorTreatmentType).toBe(2.0);
  });

  // Scenario 8: Duotone custom HEX values
  it('Scenario 8: Duotone custom HEX values (#829CB8 / #E5B77A)', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#829CB8');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#E5B77A');

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    const shadowRgb = hexToRgbNormalized('#829CB8');
    const highlightRgb = hexToRgbNormalized('#E5B77A');
    expect(params.duoShadowColor).toEqual(shadowRgb);
    expect(params.duoHighlightColor).toEqual(highlightRgb);
  });

  // Scenario 9: Monochrome + Digicam
  it('Scenario 9: Monochrome + Digicam', () => {
    useDigicamStore.setState({ activeDigicamId: 'ccd-03' });
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#507090');

    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'monochrome',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    // Verify both digicam store and color treatment parameters are preserved independently
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(params.colorTreatmentType).toBe(1.0);
    expect(params.monoColor).toEqual(hexToRgbNormalized('#507090'));
  });

  // Scenario 10: Duotone + Noir
  it('Scenario 10: Duotone + Noir', () => {
    useFilterStore.setState({ activeFilterId: 'noir' });
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#1A1A2E');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#E94560');

    const filter = getFilterById('noir');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.colorTreatmentType).toBe(2.0);
    expect(filter.id).toBe('noir');
  });

  // Scenario 11: Duotone + CRT
  it('Scenario 11: Duotone + CRT', () => {
    useFilterStore.setState({ activePhotoModeId: 'crt' });
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#051020');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#00FF66');

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('duotone');
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe('#00FF66');
  });

  // Scenario 12: Digicam + Duotone + 3-zone Palette
  it('Scenario 12: Digicam + Duotone + 3-zone Palette', () => {
    useDigicamStore.setState({ activeDigicamId: 'ccd-01' });
    useFilterStore.setState({ activePaletteId: 'dreamy-lilac' });
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
    useColorTreatmentStore.getState().setDuotoneShadowColor('#220901');
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#F4F1DE');

    const filter = getFilterById('classic');
    const palette = getPaletteById('dreamy-lilac');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      palette,
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.colorTreatmentType).toBe(2.0);
    expect(params.paletteStrength).toBe(1.0);
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
  });

  // Scenario 13: Color change + aspect ratio change
  it('Scenario 13: Color change + aspect ratio change', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('monochrome');
    useColorTreatmentStore.getState().setMonochromeColor('#ABCDEF');

    // Change aspect ratio
    useCaptureStore.getState().setAspectRatio('16:9');
    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');

    // Change color treatment
    useColorTreatmentStore.getState().setMonochromeColor('#FEDCBA');
    expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#FEDCBA');

    // Change aspect ratio again
    useCaptureStore.getState().setAspectRatio('1:1');
    expect(useCaptureStore.getState().aspectRatio).toBe('1:1');
    expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#FEDCBA');
  });

  // Scenario 14: Capture + review + download
  it('Scenario 14: Capture + review + download includes processed color treatment', async () => {
    const mockSaveDevice = vi.spyOn(fileSaver, 'savePhotoToDevice').mockResolvedValue({
      success: true,
      method: 'downloaded',
    });

    const mockBlob = new Blob(['processed-mono-image'], { type: 'image/jpeg' });
    const mockRawBlob = new Blob(['unprocessed-raw-image'], { type: 'image/jpeg' });

    const captureResult: CaptureResult = {
      blob: mockBlob,
      rawBlob: mockRawBlob,
      filename: 'mono_capture.jpg',
      width: 1920,
      height: 1440,
      colorTreatmentType: 'monochrome',
      monochromeColor: '#829CB8',
      monochromeStrength: 0.9,
    };

    render(<ReviewScreen captureResult={captureResult} />);

    // Click download button
    const downloadBtn = screen.getByTestId('review-download-btn');
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(mockSaveDevice).toHaveBeenCalledTimes(1);
    });

    // Ensure it downloads the processed blob (with color treatment applied), NOT the raw unedited frame
    const downloadedBlob = mockSaveDevice.mock.calls[0][0].blob;
    expect(downloadedBlob).toBe(mockBlob);
    expect(downloadedBlob).not.toBe(mockRawBlob);
  });

  // Scenario 15: Reload + restore custom colors
  it('Scenario 15: Reload + restore custom colors in Review and Persistence', async () => {
    const savedPhoto = await photoRepository.savePhoto({
      blob: new Blob(['photo-bytes'], { type: 'image/jpeg' }),
      filterId: 'classic',
      adjustments: { ...DEFAULT_ADJUSTMENT_VALUES },
      aspectRatio: '4:3',
      width: 1920,
      height: 1440,
      colorTreatmentType: 'duotone',
      duotoneShadowColor: '#002244',
      duotoneHighlightColor: '#FFAA55',
      duotoneStrength: 0.88,
      duotoneMidpoint: 0.42,
    });

    // Simulate reload by clearing in-memory store state
    useColorTreatmentStore.getState().resetColorTreatment();
    expect(useColorTreatmentStore.getState().activeColorTreatment).toBe('none');

    // Simulate reviewing the saved photo with restored metadata
    const resultFromGallery: CaptureResult = {
      blob: savedPhoto.blob,
      rawBlob: savedPhoto.rawBlob || savedPhoto.blob,
      filename: savedPhoto.filename,
      width: savedPhoto.width,
      height: savedPhoto.height,
      colorTreatmentType: savedPhoto.colorTreatmentType,
      duotoneShadowColor: savedPhoto.duotoneShadowColor,
      duotoneHighlightColor: savedPhoto.duotoneHighlightColor,
      duotoneStrength: savedPhoto.duotoneStrength,
      duotoneMidpoint: savedPhoto.duotoneMidpoint,
    };

    render(<ReviewScreen captureResult={resultFromGallery} />);

    // ReviewScreen should automatically restore the custom duotone colors from metadata
    await waitFor(() => {
      const state = useColorTreatmentStore.getState();
      expect(state.activeColorTreatment).toBe('duotone');
      expect(state.duotoneSettings.shadowColor).toBe('#002244');
      expect(state.duotoneSettings.highlightColor).toBe('#FFAA55');
      expect(state.duotoneSettings.strength).toBe(0.88);
      expect(state.duotoneSettings.midpoint).toBe(0.42);
    });
  });

  // Scenario 16: Duotone Color Relationships, Swap, and Full Cross-System Persistence
  it('Scenario 16: Duotone Color Relationships, Swap, and Cross-System Persistence', () => {
    useColorTreatmentStore.getState().setActiveColorTreatment('duotone');

    // Populate using a harmonic relationship pair
    const shadowHarmonic = '#1A1829';
    const highlightHarmonic = '#E3D770';
    useColorTreatmentStore.getState().setDuotoneShadowColor(shadowHarmonic);
    useColorTreatmentStore.getState().setDuotoneHighlightColor(highlightHarmonic);

    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe(shadowHarmonic);
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(highlightHarmonic);

    // Swap colors
    useColorTreatmentStore.getState().swapDuotoneColors();
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe(highlightHarmonic);
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(shadowHarmonic);

    // Swap back
    useColorTreatmentStore.getState().swapDuotoneColors();

    // Verify shader parameters reflect the harmonic colors
    const filter = getFilterById('classic');
    const storeState = useColorTreatmentStore.getState();
    const params = applyAdjustments(
      filter,
      {},
      getTintById('none'),
      1.0,
      getPaletteById('none'),
      1.0,
      {
        type: 'duotone',
        monochrome: storeState.monochromeSettings,
        duotone: storeState.duotoneSettings,
      }
    );

    expect(params.colorTreatmentType).toBe(2.0);
    expect(params.duoShadowColor).toEqual(hexToRgbNormalized(shadowHarmonic));
    expect(params.duoHighlightColor).toEqual(hexToRgbNormalized(highlightHarmonic));

    // Switch Digicam
    useDigicamStore.setState({ activeDigicamId: 'ccd-02' });
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe(shadowHarmonic);
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(highlightHarmonic);

    // Switch Photo Mode
    useFilterStore.setState({ activePhotoModeId: 'crt' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe(shadowHarmonic);
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(highlightHarmonic);

    // Switch Aspect Ratio
    useCaptureStore.getState().setAspectRatio('16:9');
    expect(useCaptureStore.getState().aspectRatio).toBe('16:9');
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe(shadowHarmonic);
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(highlightHarmonic);

    // Independently edit shadow slot
    useColorTreatmentStore.getState().setDuotoneShadowColor('#112233');
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe('#112233');
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe(highlightHarmonic);

    // Independently edit highlight slot
    useColorTreatmentStore.getState().setDuotoneHighlightColor('#FFEEDD');
    expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe('#112233');
    expect(useColorTreatmentStore.getState().duotoneSettings.highlightColor).toBe('#FFEEDD');
  });
});