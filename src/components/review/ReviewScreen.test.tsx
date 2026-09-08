import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ReviewScreen } from './ReviewScreen';
import { useCaptureStore } from '../../stores/captureStore';
import type { CaptureResult } from '../../capture/capturePipeline';

describe('ReviewScreen Component', () => {
  let mockResult: CaptureResult;
  let createObjectURLSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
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

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('handles SAVE action with feedback or custom onSave', () => {
    const onSave = vi.fn();
    const { rerender } = render(<ReviewScreen onSave={onSave} />);

    fireEvent.click(screen.getByTestId('review-save-btn'));
    expect(onSave).toHaveBeenCalledTimes(1);

    // Default handler
    rerender(<ReviewScreen />);
    fireEvent.click(screen.getByTestId('review-save-btn'));
    expect(screen.getByTestId('review-feedback')).toHaveTextContent('SAVED TO STORAGE (STUB)');
  });

  it('handles EDIT action with feedback or custom onEdit', () => {
    const onEdit = vi.fn();
    const { rerender } = render(<ReviewScreen onEdit={onEdit} />);

    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(onEdit).toHaveBeenCalledTimes(1);

    // Default handler
    rerender(<ReviewScreen />);
    fireEvent.click(screen.getByTestId('review-edit-btn'));
    expect(screen.getByTestId('review-feedback')).toHaveTextContent('EDIT / ADJUST MODE (STUB)');
  });
});
