import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { ReviewScreen } from './ReviewScreen';
import { useCaptureStore } from '../../stores/captureStore';
import type { CaptureResult } from '../../capture/capturePipeline';

import { photoRepository, StorageQuotaExceededError } from '../../storage';
import { useGalleryStore } from '../../stores/galleryStore';
import { useFilterStore } from '../../stores/filterStore';
import { getDB, closeDB } from '../../storage/db';

describe('ReviewScreen Component', () => {
  let mockResult: CaptureResult;
  let createObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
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
    expect(compareBtn).toHaveTextContent('COMPARE');
    fireEvent.click(compareBtn);

    // Now BeforeAfterSlider is visible
    expect(screen.getByTestId('before-after-slider')).toBeInTheDocument();
    expect(compareBtn).toHaveTextContent('SPLIT: ON');

    // Click COMPARE again to toggle off
    fireEvent.click(compareBtn);
    expect(screen.queryByTestId('before-after-slider')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-image')).toBeInTheDocument();
  });

  it('handles RETAKE action: discards image and returns captureStore to idle', () => {
    render(<ReviewScreen />);

    const retakeBtn = screen.getByTestId('review-retake-btn');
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

    fireEvent.click(screen.getByTestId('review-retake-btn'));
    expect(onRetake).toHaveBeenCalledTimes(1);
  });

  it('handles DOWNLOAD action: creates anchor, triggers download with filename, and revokes URL', () => {
    const appendChildSpy = vi.spyOn(document.body, 'appendChild');

    render(<ReviewScreen />);

    const downloadBtn = screen.getByTestId('review-download-btn');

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

    fireEvent.click(downloadBtn);

    expect(clickedAnchor).not.toBeNull();
    expect(clickedAnchor!.download).toBe(mockResult.filename);
    expect(appendChildSpy).toHaveBeenCalledWith(clickedAnchor);

    act(() => {});

    expect(screen.getByTestId('review-feedback')).toHaveTextContent('IMAGE DOWNLOADED');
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
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('SAVED TO GALLERY');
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
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('STORAGE FULL');
    });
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
    expect(screen.getByTestId('review-edit-badge')).toHaveTextContent('EDIT MODE');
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
    expect(screen.getByTestId('review-top-retake-btn')).toHaveTextContent('✕ CANCEL');

    fireEvent.click(screen.getByTestId('review-top-retake-btn'));
    expect(screen.queryByTestId('adjustment-panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('review-top-retake-btn')).toHaveTextContent('← RETAKE');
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
      expect(screen.getByTestId('review-feedback')).toHaveTextContent('ADJUSTMENTS APPLIED');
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

    fireEvent.click(downloadBtn);

    expect(downloadedBlob).toBe(updatedResult!.blob);
    expect(screen.getByTestId('review-feedback')).toHaveTextContent('IMAGE DOWNLOADED');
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
});
