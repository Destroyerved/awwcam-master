import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ShutterButton } from './ShutterButton';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useCameraStore } from '../../stores/cameraStore';
import * as capturePipeline from '../../capture/capturePipeline';
import * as instantSave from '../../capture/instantSave';
import { useSettingsStore } from '../../stores/settingsStore';
import type { CameraViewHandle } from '../camera/CameraView';

describe('ShutterButton Component', () => {
  let mockVideo: HTMLVideoElement;
  let videoRef: { current: CameraViewHandle };

  beforeEach(() => {
    vi.useFakeTimers();
    useCaptureStore.setState({
      flowState: 'idle',
      timerMode: 0,
      countdownRemaining: 0,
      aspectRatio: '4:3',
      lastCapturedResult: null,
    });
    useCameraStore.setState({
      facingMode: 'environment',
      mirrorSelfies: true,
    });
    useFilterStore.getState().resetFilter();
    // Most tests here cover the review flow; the instant-save flow has its own test below
    useSettingsStore.setState({ reviewAfterCapture: true });

    mockVideo = document.createElement('video');
    Object.defineProperty(mockVideo, 'readyState', { value: 4, writable: true });
    Object.defineProperty(mockVideo, 'videoWidth', { value: 1920, writable: true });
    Object.defineProperty(mockVideo, 'videoHeight', { value: 1080, writable: true });

    videoRef = {
      current: {
        getVideoElement: () => mockVideo,
        getRenderer: () => null,
        getTrackedBlobs: () => [],
        setToneParametersDirect: () => {},
        getCanvas: () => null,
        setFrameListener: () => {},
      },
    };
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders dominant circular shutter button with outer ring and inner core', () => {
    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    expect(button).toBeInTheDocument();
    expect(button).toHaveClass('w-20', 'h-20');
    expect(screen.getByTestId('shutter-outer-ring')).toBeInTheDocument();
    expect(screen.getByTestId('shutter-inner-core')).toBeInTheDocument();
  });

  it('scales to ~0.94 on pointerdown with spring curve, and snaps back on pointerup', () => {
    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    expect(button.style.transform).toBe('scale(1)');

    // Press down
    fireEvent.pointerDown(button, { pointerId: 1 });
    expect(button.style.transform).toBe('scale(0.94)');
    expect(button.style.transition).toContain('cubic-bezier(0.34, 1.56, 0.64, 1)');

    // Release
    fireEvent.pointerUp(button, { pointerId: 1 });
    expect(button.style.transform).toBe('scale(1)');
  });

  it('triggers immediate captureFrame and transitions to reviewing on success', async () => {
    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'mono-test.jpg',
      width: 1440,
      height: 1080,
    };

    let onFrameGrabCallback: (() => void) | undefined;
    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockImplementation(
      async (_vid, _ratio, _params, onGrab) => {
        onFrameGrabCallback = onGrab;
        onGrab?.();
        return mockResult;
      }
    );

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');

    await act(async () => {
      fireEvent.click(button);
    });

    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    expect(typeof onFrameGrabCallback).toBe('function');
    expect(useCaptureStore.getState().flowState).toBe('reviewing');
    expect(useCaptureStore.getState().lastCapturedResult).toEqual(mockResult);
  });

  it('saves straight away and is ready for the next shot when review is off', async () => {
    useSettingsStore.setState({ reviewAfterCapture: false });
    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'instant.jpg',
      width: 1440,
      height: 1080,
    };
    vi.spyOn(capturePipeline, 'captureFrame').mockResolvedValue(mockResult);
    const saveSpy = vi.spyOn(instantSave, 'saveCaptureInBackground').mockResolvedValue(undefined);

    render(<ShutterButton videoRef={videoRef} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('shutter-button'));
    });

    expect(saveSpy).toHaveBeenCalledWith(mockResult);
    expect(useCaptureStore.getState().flowState).toBe('idle');
    expect(useCaptureStore.getState().lastCapturedResult).toBeNull();
  });

  it('strictly blocks double-capture on multiple rapid clicks', async () => {
    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'mono-test.jpg',
      width: 1440,
      height: 1080,
    };

    // Simulate async latency
    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(mockResult), 50))
    );

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');

    // Fire 5 rapid clicks in immediate succession
    await act(async () => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
    });

    // Advance async capture timer
    await act(async () => {
      vi.advanceTimersByTime(60);
    });

    // Only one single capture should have executed
    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    expect(useCaptureStore.getState().flowState).toBe('reviewing');
  });

  it('runs countdown timer when timerMode > 0 and captures at zero', async () => {
    useCaptureStore.setState({ timerMode: 3 });

    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'mono-test.jpg',
      width: 1440,
      height: 1080,
    };

    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockResolvedValue(mockResult);

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');

    // Click to start countdown
    await act(async () => {
      fireEvent.click(button);
    });

    expect(useCaptureStore.getState().flowState).toBe('counting_down');
    expect(useCaptureStore.getState().countdownRemaining).toBe(3);
    expect(captureFrameSpy).not.toHaveBeenCalled();

    // Advance 1s -> 2 remaining
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useCaptureStore.getState().countdownRemaining).toBe(2);

    // Advance 1s -> 1 remaining (final second cue)
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useCaptureStore.getState().countdownRemaining).toBe(1);

    // Advance 1s -> 0 (triggers capture)
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });

    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    expect(useCaptureStore.getState().flowState).toBe('reviewing');
  });

  it('cancels countdown and returns to idle when clicked during countdown', async () => {
    useCaptureStore.setState({ timerMode: 5 });

    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame');

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');

    // Start countdown
    await act(async () => {
      fireEvent.click(button);
    });
    expect(useCaptureStore.getState().flowState).toBe('counting_down');

    // Advance 1 second
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useCaptureStore.getState().countdownRemaining).toBe(4);

    // Tap shutter to cancel
    await act(async () => {
      fireEvent.click(button);
    });

    expect(useCaptureStore.getState().flowState).toBe('idle');
    expect(useCaptureStore.getState().countdownRemaining).toBe(0);

    // Advance remaining time - ensure captureFrame was never called
    await act(async () => {
      vi.advanceTimersByTime(10000);
    });
    expect(captureFrameSpy).not.toHaveBeenCalled();
  });

  it('resets flow to idle when clicked in reviewing state', async () => {
    useCaptureStore.setState({ flowState: 'reviewing' });

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    expect(button).toHaveAttribute('data-flow', 'reviewing');

    await act(async () => {
      fireEvent.click(button);
    });

    expect(useCaptureStore.getState().flowState).toBe('idle');
  });

  it('passes mirror = true to captureFrame when facingMode is user and mirrorSelfies is true', async () => {
    useCameraStore.setState({
      facingMode: 'user',
      mirrorSelfies: true,
    });

    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'selfie-test.jpg',
      width: 1440,
      height: 1080,
    };

    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockResolvedValue(mockResult);

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    await act(async () => {
      fireEvent.click(button);
    });

    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    // Verify 7th argument `mirror` is true
    expect(captureFrameSpy).toHaveBeenCalledWith(
      mockVideo,
      '4:3',
      expect.anything(),
      expect.any(Function),
      expect.anything(),
      expect.anything(),
      true,
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      1 // digital zoom
    );
  });

  it('passes mirror = false to captureFrame when facingMode is environment', async () => {
    useCameraStore.setState({
      facingMode: 'environment',
      mirrorSelfies: true,
    });

    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'rear-test.jpg',
      width: 1440,
      height: 1080,
    };

    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockResolvedValue(mockResult);

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    await act(async () => {
      fireEvent.click(button);
    });

    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    // Verify 7th argument `mirror` is false
    expect(captureFrameSpy).toHaveBeenCalledWith(
      mockVideo,
      '4:3',
      expect.anything(),
      expect.any(Function),
      expect.anything(),
      expect.anything(),
      false,
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      1 // digital zoom
    );
  });

  it('passes mirror = false to captureFrame when facingMode is user but mirrorSelfies is false', async () => {
    useCameraStore.setState({
      facingMode: 'user',
      mirrorSelfies: false,
    });

    const mockResult = {
      blob: new Blob(['dummy']),
      rawBlob: new Blob(['raw-dummy']),
      filename: 'unmirrored-selfie.jpg',
      width: 1440,
      height: 1080,
    };

    const captureFrameSpy = vi.spyOn(capturePipeline, 'captureFrame').mockResolvedValue(mockResult);

    render(<ShutterButton videoRef={videoRef} />);

    const button = screen.getByTestId('shutter-button');
    await act(async () => {
      fireEvent.click(button);
    });

    expect(captureFrameSpy).toHaveBeenCalledTimes(1);
    // Verify 7th argument `mirror` is false
    expect(captureFrameSpy).toHaveBeenCalledWith(
      mockVideo,
      '4:3',
      expect.anything(),
      expect.any(Function),
      expect.anything(),
      expect.anything(),
      false,
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      expect.anything(),
      1 // digital zoom
    );
  });
});
