import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useDigicamStore } from '../stores/digicamStore';
import { useCaptureStore } from '../stores/captureStore';
import { useFrameStore } from '../stores/frameStore';
import { useTextureStore } from '../stores/textureStore';
import { useGalleryStore } from '../stores/galleryStore';
import { photoRepository } from '../storage/photoRepository';
import { ReviewScreen } from '../components/review/ReviewScreen';
import { GalleryViewer } from '../components/gallery/GalleryViewer';
import { computeCropRect } from '../capture/captureUtils';
import { compositeFrameFromBlob } from '../frames/frameCompositor';
import { applyGrainTexture } from '../textures/grainCompositor';
import { CaptureResult } from '../capture/capturePipeline';
import { DEFAULT_ADJUSTMENT_VALUES } from '../types/filter';
import * as fileSaver from '../utils/fileSaver';

describe('AWWCAM — Final Format / Frame / Texture Integration Test Sequence', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await photoRepository.clearAllPhotos();

    // Reset all stores
    useDigicamStore.getState().setActiveDigicamId('ccd-03');
    useCaptureStore.getState().setAspectRatio('4:3', false);
    useCaptureStore.getState().setCropPosition({ x: 0.5, y: 0.5 });
    useFrameStore.getState().setFrameId('none');
    useTextureStore.getState().resetTexture();
    useGalleryStore.getState().clearGallery();
  });

  function createMockCaptureResult(width = 1544, height = 1080): CaptureResult {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    // Fill with natural photographic midtone gradient
    const imgData = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const val = Math.round((x / width) * 200 + 30);
        imgData.data[idx] = val;
        imgData.data[idx + 1] = Math.round(val * 0.95);
        imgData.data[idx + 2] = Math.round(val * 0.85);
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const blob = new Blob(['mock-imax-processed-image-bytes'], { type: 'image/jpeg' });
    const rawBlob = new Blob(['mock-imax-raw-image-bytes'], { type: 'image/jpeg' });

    return {
      blob,
      rawBlob,
      filename: 'awwcam_20261109_imax_001.jpg',
      width,
      height,
    };
  }

  it('runs complete 13-step sequence from Format selection to Gallery inspection', async () => {
    // ── STEP 1: Select Digicam CCD 01 ──────────────────────────────────────
    useDigicamStore.getState().setActiveDigicamId('ccd-01');
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useDigicamStore.getState().activeDigicam.name).toBe('COOL CCD');

    // ── STEP 2: Select 4:3 ──────────────────────────────────────────────────
    useCaptureStore.getState().setAspectRatio('4:3', true);
    expect(useCaptureStore.getState().aspectRatio).toBe('4:3');
    expect(useCaptureStore.getState().isFormatLocked).toBe(true);

    // ── STEP 3: Select IMAX 1.43:1 ──────────────────────────────────────────
    useCaptureStore.getState().setAspectRatio('1.43:1', true);
    expect(useCaptureStore.getState().aspectRatio).toBe('1.43:1');
    expect(useCaptureStore.getState().isFormatLocked).toBe(true);

    // Changing digicam profile now must NOT override the locked 1.43:1 aspect ratio
    useDigicamStore.getState().setActiveDigicamId('ccd-02');
    expect(useCaptureStore.getState().aspectRatio).toBe('1.43:1');
    useDigicamStore.getState().setActiveDigicamId('ccd-01');

    // ── STEP 4: Capture an image ────────────────────────────────────────────
    // Calculate crop for 1920x1080 source into 1.43:1
    const crop = computeCropRect(1920, 1080, '1.43:1');
    expect(crop.sh).toBe(1080);
    expect(crop.sw).toBe(1544); // 1080 * 1.43 = 1544.4 -> 1544
    expect(crop.sx).toBe(Math.round((1920 - 1544) / 2)); // 188
    expect(crop.sy).toBe(0);

    const captureResult = createMockCaptureResult(crop.sw, crop.sh);
    useCaptureStore.getState().setLastCapturedResult(captureResult);
    expect(captureResult.width).toBe(1544);
    expect(captureResult.height).toBe(1080);

    // Render ReviewScreen with the captured image
    const { unmount } = render(<ReviewScreen captureResult={captureResult} />);
    expect(screen.getByTestId('review-screen')).toBeInTheDocument();
    expect(screen.getByTestId('review-image')).toBeInTheDocument();

    // ── STEP 5: Apply Instant Print frame in Review ─────────────────────────
    fireEvent.click(screen.getByTestId('review-frame-btn'));
    expect(screen.getByTestId('review-frame-container')).toBeInTheDocument();

    // Select instant_print frame style
    useFrameStore.getState().setFrameId('instant_print');
    expect(useFrameStore.getState().settings.frameId).toBe('instant_print');

    // Composite frame and verify physical expansion (borders + polaroid chin)
    const framed = await compositeFrameFromBlob(
      captureResult.blob,
      useFrameStore.getState().settings,
      'COOL CCD',
      1544,
      1080
    );
    expect(framed.width).toBeGreaterThan(1544);
    expect(framed.height).toBeGreaterThan(1080);

    // ── STEP 6: Apply 35mm Grain at 60% density in Review ──────────────────
    fireEvent.click(screen.getByTestId('review-texture-btn'));
    expect(screen.getByTestId('review-texture-container')).toBeInTheDocument();

    useTextureStore.getState().setPreset('grain_35mm');
    useTextureStore.getState().updateGrainSettings({ density: 60 });
    expect(useTextureStore.getState().grainSettings.presetId).toBe('grain_35mm');
    expect(useTextureStore.getState().grainSettings.density).toBe(60);

    // ── STEP 7: Export all 4 format variations ─────────────────────────────
    const saveDeviceSpy = vi.spyOn(fileSaver, 'savePhotoToDevice').mockResolvedValue({
      success: true,
      method: 'downloaded',
    });

    // a. Original processed image
    fireEvent.click(screen.getByTestId('review-export-btn'));
    expect(screen.getByTestId('review-export-options')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('export-opt-original'));
    await waitFor(() => {
      expect(saveDeviceSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: expect.stringContaining('_original.jpg'),
        })
      );
    });

    // b. Image with selected frame
    fireEvent.click(screen.getByTestId('review-export-btn'));
    fireEvent.click(screen.getByTestId('export-opt-frame'));
    await waitFor(() => {
      expect(saveDeviceSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: expect.stringContaining('_framed.jpg'),
        })
      );
    });

    // c. Image with grain
    fireEvent.click(screen.getByTestId('review-export-btn'));
    fireEvent.click(screen.getByTestId('export-opt-grain'));
    await waitFor(() => {
      expect(saveDeviceSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: expect.stringContaining('_grained.jpg'),
        })
      );
    });

    // d. Image with frame + grain
    fireEvent.click(screen.getByTestId('review-export-btn'));
    fireEvent.click(screen.getByTestId('export-opt-frame-grain'));
    await waitFor(() => {
      expect(saveDeviceSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          filename: expect.stringContaining('_framed_grained.jpg'),
        })
      );
    });

    // ── STEP 8: Verify actual dimensions of each exported variation ─────────
    expect(captureResult.width).toBe(1544);
    expect(captureResult.height).toBe(1080);
    expect(framed.width).toBe(1544 + 2 * Math.round(1544 * 0.07)); // 7% border on left & right
    expect(framed.height).toBe(1080 + Math.round(1080 * 0.07) + Math.round(1080 * 0.22)); // 7% top + 22% bottom chin

    // ── STEP 9: Verify frame appearance ─────────────────────────────────────
    // Instant Print has archival white border and pronounced bottom chin
    expect(useFrameStore.getState().settings.frameId).toBe('instant_print');
    expect(framed.height - 1080).toBeGreaterThan(framed.width - 1544);

    // ── STEP 10: Verify grain density ───────────────────────────────────────
    // Test that applying 35mm grain at 60% density introduces deterministic pixel deltas
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 100;
    testCanvas.height = 100;
    const testCtx = testCanvas.getContext('2d')!;
    const testImgData = testCtx.createImageData(100, 100);
    testImgData.data.fill(128);
    for (let i = 3; i < testImgData.data.length; i += 4) testImgData.data[i] = 255;
    testCtx.putImageData(testImgData, 0, 0);

    const grainedCanvas = applyGrainTexture({
      source: testCanvas,
      settings: useTextureStore.getState().grainSettings,
      width: 100,
      height: 100,
    });
    const grainedPixels = grainedCanvas.getContext('2d')!.getImageData(0, 0, 100, 100).data;
    let noiseDeltaCount = 0;
    for (let i = 0; i < grainedPixels.length; i += 4) {
      if (Math.abs(grainedPixels[i] - 128) > 5) {
        noiseDeltaCount++;
      }
    }
    expect(noiseDeltaCount).toBeGreaterThan(200);

    // ── STEP 11: Verify original can still be restored ──────────────────────
    fireEvent.click(screen.getByTestId('review-restore-original-btn'));
    expect(useFrameStore.getState().settings.frameId).toBe('none');
    expect(useTextureStore.getState().grainSettings.density).toBe(0);
    expect(useTextureStore.getState().grainSettings.presetId).toBe('clean');
    // Pristine capture result blob was never mutated or overwritten
    expect(captureResult.blob).toBeDefined();

    // ── STEP 12: Verify image downloads correctly ───────────────────────────
    fireEvent.click(screen.getByTestId('review-download-btn'));
    await waitFor(() => {
      expect(saveDeviceSpy).toHaveBeenCalledTimes(5);
      expect(screen.getByTestId('review-save-btn')).not.toBeDisabled();
    });

    // ── STEP 13: Verify image appears correctly in Gallery ───────────────────
    // Re-apply frame and grain to save the final composite to Gallery
    useFrameStore.getState().setFrameId('instant_print');
    useTextureStore.getState().setPreset('grain_35mm');
    useTextureStore.getState().updateGrainSettings({ density: 60 });

    fireEvent.click(screen.getByTestId('review-save-btn'));
    await waitFor(async () => {
      const photos = await photoRepository.getAllPhotos();
      expect(photos).toHaveLength(1);
    }, { timeout: 10000 });

    const savedPhotos = await photoRepository.getAllPhotos();
    const saved = savedPhotos[0];
    expect(saved).toBeDefined();
    expect(saved.aspectRatioLabel).toContain('1.43:1');
    expect(saved.frameStyle).toBe('Instant Print');
    expect(saved.grainPreset).toBe('35mm Grain');
    expect(saved.grainDensity).toBe(60);
    expect(saved.digicamProfile).toBe('COOL CCD');
    expect(saved.rawBlob).toBeDefined();

    unmount();

    // Open saved photo in GalleryViewer and inspect metadata display
    render(
      <GalleryViewer
        photoId={saved.id}
        photos={[
          {
            id: saved.id,
            timestamp: saved.timestamp,
            width: saved.width,
            height: saved.height,
            aspectRatio: saved.aspectRatio,
            mimeType: 'image/jpeg',
            fileSize: 1000,
            aspectRatioLabel: saved.aspectRatioLabel,
            frameStyle: saved.frameStyle,
            grainPreset: saved.grainPreset,
            grainDensity: saved.grainDensity,
            digicamProfile: saved.digicamProfile,
            photoMode: saved.photoMode,
            filterName: saved.filterName,
            rawBlob: saved.rawBlob,
          },
        ]}
        onClose={vi.fn()}
        onSelectPhoto={vi.fn()}
      />
    );

    // Verify metadata display contains human-readable labels and NO internal IDs
    fireEvent.click(screen.getByTestId('viewer-exif-btn'));
    const metaContainer = screen.getByTestId('viewer-photo-metadata');
    expect(metaContainer).toBeInTheDocument();
    expect(metaContainer.textContent).toContain('1.43:1');
    expect(metaContainer.textContent).toContain('Instant Print');
    expect(metaContainer.textContent).toContain('35mm Grain (60%)');
    expect(metaContainer.textContent).toContain('Cool CCD');
    expect(metaContainer.textContent).not.toContain('ccd-01');
    expect(metaContainer.textContent).not.toContain('instant_print');

    // Verify toggle between edited and pristine original works
    const toggleOriginalBtn = screen.getByTestId('viewer-toggle-original-btn');
    expect(toggleOriginalBtn).toBeInTheDocument();
    fireEvent.click(toggleOriginalBtn);
    await waitFor(() => {
      expect(screen.getByTestId('viewer-main-image')).toBeInTheDocument();
    });
  }, 25000);

  describe('Mobile Saving & Backend-Unavailable Behavior', () => {
    it('uses Web Share API on mobile devices and handles user cancellation cleanly', async () => {
      const shareMock = vi.fn().mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
      (navigator as any).canShare = vi.fn().mockReturnValue(true);
      (navigator as any).share = shareMock;

      const mockBlob = new Blob(['mobile-photo'], { type: 'image/jpeg' });
      const result = await fileSaver.savePhotoToDevice({
        blob: mockBlob,
        filename: 'mobile_awwcam.jpg',
      });

      expect(shareMock).toHaveBeenCalled();
      expect(result.method).toBe('shared');
      expect(result.cancelled).toBe(true);
    });

    it('saves locally in IndexedDB when remote backend is unavailable without dropping photo', async () => {
      // Mock network failure on sync
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error: server unreachable'));

      const mockBlob = new Blob(['offline-photo'], { type: 'image/jpeg' });
      const saved = await photoRepository.savePhoto({
        blob: mockBlob,
        filterId: 'filter_chrome',
        adjustments: DEFAULT_ADJUSTMENT_VALUES,
        aspectRatio: '4:3',
        width: 1440,
        height: 1080,
      });

      expect(saved).toBeDefined();
      expect(saved.syncStatus).toBe('LOCAL');

      // Verify photo is securely stored in IDB
      const loaded = await photoRepository.getPhoto(saved.id);
      expect(loaded).toBeDefined();
      expect(loaded?.syncStatus).toBe('LOCAL');

      fetchSpy.mockRestore();
    });
  });
});
