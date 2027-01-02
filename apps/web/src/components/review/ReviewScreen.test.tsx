import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ReviewScreen } from './ReviewScreen';
import { useCaptureStore } from '../../stores/captureStore';
import type { CaptureResult } from '../../capture/capturePipeline';

import { photoRepository, StorageQuotaExceededError } from '../../storage';
import { useGalleryStore } from '../../stores/galleryStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useFrameStore } from '../../stores/frameStore';
import { getDB, closeDB } from '../../storage/db';

describe('ReviewScreen Component', () => {
  let mockResult: CaptureResult;
  let createObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let originalNavigator: typeof navigator;

  beforeEach(async () => {
    originalNavigator = globalThis.navigator;
    const db = await getDB();
    await db.clear('photos');
    useGalleryStore.getState().clearGallery();
    useFilterStore.getState().resetFilter();

    mockResult = {
      blob: new Blob(['fake-processed-bytes'], { type: 'image/jpeg' }),
      rawBlob: new Blob(['fake-raw-bytes'], { type: 'image/jpeg' }),
      filename: 'mono-2026-09-08-11-45-00.jpg',
      width: 1920,
      height: 1440,
    };

    let urlCounter = 0;
    createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      urlCounter += 1;
      return `blob:http://localhost/test-photo-${urlCounter}`;
    });
    revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    useCaptureStore.setState({
      flowState: 'reviewing',
      aspectRatio: '4:3',
      lastCapturedResult: mockResult,
    });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      writable: true,
      configurable: true,
    });
    await closeDB();
  });

  it('renders nothing when no capture result is available', () => {
    useCaptureStore.setState({ lastCapturedResult: null });
    const { container } = render(<ReviewScreen captureResult={null} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders full-bleed image with created object URL and metadata', () => {
    render(<ReviewScreen />);

    expect(screen.getByTestId('review-screen')).toBeInTheDocument();
    const img = screen.getByTestId('review-image');
    expect(img).toBeInTheDocument();

    const metadata = screen.getByTestId('review-metadata');
    expect(metadata).toHaveTextContent('1920×1440');
    expect(metadata).toHaveTextContent('4:3');
    expect(metadata).toHaveTextContent('mono-2026-09-08-11-45-00.jpg');
  });

  it('cleans up object URLs on unmount to prevent memory leaks', () => {
    const { unmount } = render(<ReviewScreen />);
    expect(createObjectURLSpy).toHaveBeenCalledWith(mockResult.blob);
    expect(createObjectURLSpy).toHaveBeenCalledWith(mockResult.rawBlob);

    unmount();
    expect(revokeObjectURLSpy).toHaveBeenCalledTimes(2);
  });

  it('toggles BeforeAfterSlider when clicking COMPARE button', () => {
    render(<ReviewScreen />);

    // Initially single image
    expect(screen.getByTestId('review-image')).toBeInTheDocument();
    expect(screen.queryByTestId('before-after-slider')).not.toBeInTheDocument();

    // Click COMPARE
    const compareBtn = screen.getByTestId('review-compare-btn');
    expect(compareBtn).toHaveTextContent('Compare');
    fireEvent.click(compareBtn);

    // Now BeforeAfterSlider is visible
    expect(screen.getByTestId('before-after-slider')).toBeInTheDocument();
    expect(compareBtn).toHaveTextContent('Split: on');

    // Click COMPARE again to toggle off
    fireEvent.click(compareBtn);
    expect(screen.queryByTestId('before-after-slider')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-image')).toBeInTheDocument();
  });

  it('handles RETAKE action: discards image and returns captureStore to idle', () => {
    render(<ReviewScreen />);

    const retakeBtn = screen.getByTestId('review-top-retake-btn');
    fireEvent.click(retakeBtn);

    expect(useCaptureStore.getState().flowState).toBe('idle');
    expect(useCaptureStore.getState().lastCapturedResult).toBeNull();
  });

  it('handles top RETAKE button equivalently', () => {
    render(<ReviewScreen />);

    const topRetakeBtn = screen.getByTestId('review-top-retake-btn');
    fireEvent.click(topRetakeBtn);

    expect(useCaptureStore.getState().flowState).toBe('idle');
    expect(useCaptureStore.getState().lastCapturedResult).toBeNull();
  });

  it('handles custom onRetake prop when provided', () => {
    const onRetake = vi.fn();
    render(<ReviewScreen onRetake={onRetake} />);

    fireEvent.click(screen.getByTestId('review-top-retake-btn'));
    expect(onRetake).toHaveBeenCalledTimes(1);
  });

  it('handles DOWNLOAD action on desktop: creates anchor, triggers download with filename, and revokes URL', async () => {
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');

    render(<ReviewScreen />);

    const downloadBtn = screen.getByTestId('review-download-btn');
    expect(downloadBtn).toHaveTextContent('Download');

    let clickedAnchor: HTMLAnchorElement | null = null;
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName);
      if (tagName.toLowerCase() === 'a') {
        clickedAnchor = el as HTMLAnchorElement;
        vi.spyOn(clickedAnchor, 'click').mockImplementation(() => {});
      }
      return el;
    });

    await act(async () => {
      fireEvent.click(downloadBtn);
    });

    expect(clickedAnchor).not.toBeNull();
    expect(clickedAnchor!.download).toBe(mockResult.filename);
    expect(appendChildSpy).toHaveBeenCalledWith(clickedAnchor);

    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Image downloaded');
    });
  });

  it('labels export button as SAVE and invokes navigator.share when Web Share API is supported', async () => {
    const mockShare = vi.fn().mockResolvedValue(undefined);
    const mockCanShare = vi.fn().mockReturnValue(true);

    const originalNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        ...originalNavigator,
        share: mockShare,
        canShare: mockCanShare,
      },
      writable: true,
      configurable: true,
    });

    render(<ReviewScreen />);

    const exportBtn = screen.getByTestId('review-download-btn');
    expect(exportBtn).toHaveTextContent('Save');

    const galleryBtn = screen.getByTestId('review-save-btn');
    expect(galleryBtn).toHaveTextContent('Keep in gallery');

    await act(async () => {
      fireEvent.click(exportBtn);
    });

    expect(mockShare).toHaveBeenCalledTimes(1);
    const shareArg = mockShare.mock.calls[0][0];
    expect(shareArg.files[0]).toBeInstanceOf(File);
    expect(shareArg.files[0].name).toBe(mockResult.filename);

    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Photo saved');
    });
  });

  it('prevents duplicate share calls on rapid double taps with pending state', async () => {
    let resolveShare: () => void = () => {};
    const sharePromise = new Promise<void>((res) => {
      resolveShare = res;
    });
    const mockShare = vi.fn().mockReturnValue(sharePromise);
    const mockCanShare = vi.fn().mockReturnValue(true);

    const originalNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        ...originalNavigator,
        share: mockShare,
        canShare: mockCanShare,
      },
      writable: true,
      configurable: true,
    });

    render(<ReviewScreen />);

    const exportBtn = screen.getByTestId('review-download-btn');

    // First click initiates share
    fireEvent.click(exportBtn);
    expect(exportBtn).toHaveTextContent('Saving…');
    expect(exportBtn).toBeDisabled();

    // Second click during pending state should be blocked
    fireEvent.click(exportBtn);
    expect(mockShare).toHaveBeenCalledTimes(1);

    // Resolve share
    await act(async () => {
      resolveShare();
    });

    await waitFor(() => {
      expect(exportBtn).not.toBeDisabled();
      expect(exportBtn).toHaveTextContent('Save');
    });
  });

  it('handles custom onDownload prop when provided', () => {
    const onDownload = vi.fn();
    render(<ReviewScreen onDownload={onDownload} />);

    fireEvent.click(screen.getByTestId('review-download-btn'));
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('handles custom onSave prop when provided', () => {
    const onSave = vi.fn();
    render(<ReviewScreen onSave={onSave} />);

    fireEvent.click(screen.getByTestId('review-save-btn'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('persists photo to photoRepository and updates galleryStore on default SAVE action', async () => {
    render(<ReviewScreen />);

    const saveBtn = screen.getByTestId('review-save-btn');
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Saved to gallery');
    });

    // Verify stored in IndexedDB
    const allPhotos = await photoRepository.getAllPhotos();
    expect(allPhotos).toHaveLength(1);
    expect(allPhotos[0].filename).toBe(mockResult.filename);
    expect(allPhotos[0].width).toBe(1920);
    expect(allPhotos[0].height).toBe(1440);

    // Verify synchronized to galleryStore
    const galleryItems = useGalleryStore.getState().photoMetadataList;
    expect(galleryItems).toHaveLength(1);
    expect(galleryItems[0].id).toBe(allPhotos[0].id);
  });

  it('displays STORAGE FULL feedback when quota is exceeded on SAVE', async () => {
    vi.spyOn(photoRepository, 'savePhoto').mockRejectedValueOnce(
      new StorageQuotaExceededError('Storage quota exceeded')
    );

    render(<ReviewScreen />);

    const saveBtn = screen.getByTestId('review-save-btn');
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Storage full');
    });
  });

  it('displays SAVE FAILED - TRY AGAIN feedback on generic save failure without dropping photo', async () => {
    vi.spyOn(photoRepository, 'savePhoto').mockRejectedValueOnce(
      new Error('Disk I/O failure')
    );

    render(<ReviewScreen />);

    const saveBtn = screen.getByTestId('review-save-btn');
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Couldn’t save, try again');
    });

    // Capture result is retained on screen
    expect(screen.getByTestId('review-screen')).toBeInTheDocument();
  });

  it('handles custom onEdit prop when provided', () => {
    const onEdit = vi.fn();
    render(<ReviewScreen onEdit={onEdit} />);

    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
  });

  it('enters EDIT mode on clicking EDIT button and displays AdjustmentPanel and edit canvas', () => {
    render(<ReviewScreen />);

    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
    expect(screen.queryByTestId('review-edit-canvas')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('review-edit-btn'));

    expect(screen.getByTestId('adjustment-panel')).toBeInTheDocument();
    expect(screen.getByTestId('review-edit-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('review-edit-badge')).toHaveTextContent('Edit mode');
    expect(screen.getByTestId('review-confirm-edit-btn')).toBeInTheDocument();
    expect(screen.getByTestId('review-cancel-edit-btn')).toBeInTheDocument();
  });

  it('exits EDIT mode without changing photo when clicking CANCEL', () => {
    render(<ReviewScreen />);

    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(screen.getByTestId('adjustment-panel')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('review-cancel-edit-btn'));
    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-image')).toBeInTheDocument();
    expect(useCaptureStore.getState().lastCapturedResult?.blob).toBe(mockResult.blob);
  });

  it('exits EDIT mode when clicking top cancel button', () => {
    render(<ReviewScreen />);

    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(screen.getByTestId('review-top-retake-btn')).toHaveTextContent('✕ Cancel');

    fireEvent.click(screen.getByTestId('review-top-retake-btn'));
    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-top-retake-btn')).toHaveTextContent('← Retake');
  });

  it('re-encodes via toBlob on CONFIRM, updates capture store with new blob, keeps raw frame, and updates reviewed image', async () => {
    const originalBlob = mockResult.blob;
    const originalRawBlob = mockResult.rawBlob;

    render(<ReviewScreen />);

    // Enter EDIT mode
    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(screen.getByTestId('adjustment-panel')).toBeInTheDocument();

    // Adjust exposure slider
    const exposureSlider = screen.getByRole('slider', { name: /EXPOSURE/i });
    fireEvent.change(exposureSlider, { target: { value: '0.6' } });

    // Click CONFIRM
    const confirmBtn = screen.getByTestId('review-confirm-edit-btn');
    await act(async () => {
      fireEvent.click(confirmBtn);
    });

    // Should display feedback and exit edit mode
    await waitFor(() => {
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Adjustments applied');
    });
    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-image')).toBeInTheDocument();

    // The captureStore lastCapturedResult must have a new blob while preserving rawBlob!
    const storeResult = useCaptureStore.getState().lastCapturedResult;
    expect(storeResult).not.toBeNull();
    expect(storeResult!.blob).not.toBe(originalBlob);
    expect(storeResult!.rawBlob).toBe(originalRawBlob);
    expect(storeResult!.width).toBe(mockResult.width);
    expect(storeResult!.height).toBe(mockResult.height);
  });

  it('reflects edited result in DOWNLOAD action', async () => {
    render(<ReviewScreen />);

    // Enter EDIT and confirm
    fireEvent.click(screen.getByTestId('review-edit-btn'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-confirm-edit-btn'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('review-download-btn')).toBeInTheDocument();
    });

    const updatedResult = useCaptureStore.getState().lastCapturedResult;

    // Download action
    const downloadBtn = screen.getByTestId('review-download-btn');
    let downloadedBlob: Blob | null = null;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob | MediaSource) => {
      downloadedBlob = blob as Blob;
      return 'blob:http://localhost/download-edited';
    });

    await act(async () => {
      fireEvent.click(downloadBtn);
    });

    await waitFor(() => {
      expect(downloadedBlob).toBe(updatedResult!.blob);
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('Image downloaded');
    });
  });

  it('reflects edited result in COMPARE BeforeAfterSlider', async () => {
    render(<ReviewScreen />);

    // Enter EDIT and confirm
    fireEvent.click(screen.getByTestId('review-edit-btn'));
    await act(async () => {
      fireEvent.click(screen.getByTestId('review-confirm-edit-btn'));
    });

    // Click COMPARE
    await waitFor(() => {
      expect(screen.getByTestId('review-compare-btn')).toBeInTheDocument();
    });
    const compareBtn = screen.getByTestId('review-compare-btn');
    fireEvent.click(compareBtn);

    expect(screen.getByTestId('before-after-slider')).toBeInTheDocument();
    expect(screen.getByTestId('slider-raw-image')).toBeInTheDocument();
    expect(screen.getByTestId('slider-processed-image')).toBeInTheDocument();
  });

  describe('Framed Captures & Dual Export Support', () => {
    it('displays Export With Frame and Export Without Frame options when framedBlob is present', async () => {
      const framedResult: CaptureResult = {
        blob: new Blob(['fake-clean-photo'], { type: 'image/jpeg' }),
        rawBlob: new Blob(['fake-raw'], { type: 'image/jpeg' }),
        framedBlob: new Blob(['fake-framed-photo'], { type: 'image/jpeg' }),
        filename: 'framed-capture-001.jpg',
        width: 1920,
        height: 1440,
        framedWidth: 2040,
        framedHeight: 1560,
        frameId: 'clean_border',
      };

      useCaptureStore.setState({ lastCapturedResult: framedResult });
      render(<ReviewScreen />);

      // Both export buttons and frame toggle button should be present
      expect(screen.getByTestId('review-export-frame-btn')).toBeInTheDocument();
      expect(screen.getByTestId('review-export-clean-btn')).toBeInTheDocument();
      expect(screen.getByTestId('review-frame-toggle-btn')).toBeInTheDocument();
      expect(screen.getByTestId('review-frame-toggle-btn')).toHaveTextContent('Frame: on');

      // Toggling frame changes badge and preview src
      const toggleBtn = screen.getByTestId('review-frame-toggle-btn');
      fireEvent.click(toggleBtn);
      expect(toggleBtn).toHaveTextContent('Frame: off');
    });

    it('shows the photo without the frame again once you remove it', async () => {
      render(<ReviewScreen />);
      const plain = screen.getByTestId('review-image').getAttribute('src');

      act(() => useFrameStore.getState().setFrameId('gallery_print'));
      await waitFor(() => expect(screen.getByTestId('review-frame-toggle-btn')).toHaveTextContent('Frame: on'));
      expect(screen.getByTestId('review-image').getAttribute('src')).not.toBe(plain);

      fireEvent.click(screen.getByTestId('review-reset-frame-btn'));
      expect(screen.getByTestId('review-image').getAttribute('src')).toBe(plain);
      expect(screen.queryByTestId('review-frame-toggle-btn')).toBeNull();
    });

    it('puts photos of an instant camera on its paper and takes them off again', async () => {
      useDigicamStore.getState().setActiveDigicamId('cam-sunset');
      render(<ReviewScreen />);
      await waitFor(() => expect(screen.getByTestId('review-frame-toggle-btn')).toHaveTextContent('Frame: on'));

      fireEvent.click(screen.getByTestId('review-reset-frame-btn'));
      expect(screen.getByTestId('review-frame-toggle-btn')).toHaveTextContent('Frame: off');
      fireEvent.click(screen.getByTestId('review-frame-toggle-btn'));
      expect(screen.getByTestId('review-frame-toggle-btn')).toHaveTextContent('Frame: on');

      act(() => useDigicamStore.getState().setActiveDigicamId('ccd-03'));
    });

    it('downloads framedBlob when clicking Export With Frame and clean blob when clicking Export Without Frame', async () => {
      const cleanBlob = new Blob(['clean-photo'], { type: 'image/jpeg' });
      const framedBlob = new Blob(['framed-photo'], { type: 'image/jpeg' });

      const framedResult: CaptureResult = {
        blob: cleanBlob,
        rawBlob: new Blob(['raw'], { type: 'image/jpeg' }),
        framedBlob,
        filename: 'awwcam_photo.jpg',
        width: 1920,
        height: 1440,
        framedWidth: 2000,
        framedHeight: 1520,
        frameId: 'instant_print',
      };

      useCaptureStore.setState({ lastCapturedResult: framedResult });
      render(<ReviewScreen />);

      let downloadedBlob: Blob | null = null;
      vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob | MediaSource) => {
        downloadedBlob = blob as Blob;
        return 'blob:http://localhost/download-test';
      });

      // 1. Export with frame
      await act(async () => {
        fireEvent.click(screen.getByTestId('review-export-frame-btn'));
      });
      expect(downloadedBlob).toBe(framedBlob);

      // 2. Export without frame
      await act(async () => {
        fireEvent.click(screen.getByTestId('review-export-clean-btn'));
      });
      expect(downloadedBlob).toBe(cleanBlob);
    });
  });

  describe('Post-Capture Texture & Film Grain System', () => {
    it('opens TexturePanel when clicking TEXTURE button in ReviewScreen', () => {
      render(<ReviewScreen />);

      const textureBtn = screen.getByTestId('review-texture-btn');
      expect(textureBtn).toBeInTheDocument();
      expect(textureBtn).toHaveTextContent('Texture');

      // Click TEXTURE
      fireEvent.click(textureBtn);
      expect(screen.getByTestId('review-texture-panel')).toBeInTheDocument();
      expect(screen.getByTestId('texture-density-slider')).toBeInTheDocument();

      // Click DONE to close
      fireEvent.click(screen.getByTestId('texture-done-btn'));
      expect(screen.queryByTestId('review-texture-panel')).not.toBeInTheDocument();
    });

    it('updates TEXTURE button with density indicator when grain is active and resets on RESET TEXTURE', () => {
      render(<ReviewScreen />);

      fireEvent.click(screen.getByTestId('review-texture-btn'));

      // Select 35mm grain preset (density 52)
      fireEvent.click(screen.getByTestId('preset-grain_35mm'));

      const textureBtn = screen.getByTestId('review-texture-btn');
      expect(textureBtn).toHaveTextContent('Texture 52');

      // Click RESET TEXTURE
      fireEvent.click(screen.getByTestId('texture-reset-btn'));
      expect(textureBtn).toHaveTextContent('Texture');
    });
  });
});
