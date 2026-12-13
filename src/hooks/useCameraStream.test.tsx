import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useCameraStream, mapCameraErrorToStatus } from './useCameraStream';
import { useCameraStore } from '../stores/cameraStore';
import { NATIVE_RESUME_EVENT } from '../native/events';

describe('mapCameraErrorToStatus', () => {
  it('maps NotAllowedError to denied', () => {
    const err = new DOMException('Permission denied', 'NotAllowedError');
    expect(mapCameraErrorToStatus(err)).toEqual({
      status: 'denied',
      message: 'Camera access permission was denied.',
    });
  });

  it('maps PermissionDeniedError to denied', () => {
    const err = new DOMException('Permission denied', 'PermissionDeniedError');
    expect(mapCameraErrorToStatus(err).status).toBe('denied');
  });

  it('maps NotFoundError to no-camera-found', () => {
    const err = new DOMException('No camera', 'NotFoundError');
    expect(mapCameraErrorToStatus(err)).toEqual({
      status: 'no-camera-found',
      message: 'No camera hardware found on this device.',
    });
  });

  it('maps NotReadableError to unavailable', () => {
    const err = new DOMException('Device busy', 'NotReadableError');
    expect(mapCameraErrorToStatus(err)).toEqual({
      status: 'unavailable',
      message: 'The camera is currently in use or unavailable.',
    });
  });

  it('maps NotSupportedError to unsupported', () => {
    const err = new DOMException('Constraint not supported', 'NotSupportedError');
    expect(mapCameraErrorToStatus(err)).toEqual({
      status: 'unsupported',
      message: 'Camera format or requested constraints are unsupported.',
    });
  });

  it('maps unexpected errors to error', () => {
    const err = new Error('Random camera crash');
    expect(mapCameraErrorToStatus(err).status).toBe('error');
  });
});

describe('useCameraStream lifecycle, track cleanup and device switching', () => {
  let createdTracks: { track: MediaStreamTrack; stop: ReturnType<typeof vi.fn> }[] = [];
  let deviceChangeListeners: (() => void)[] = [];

  const createMockStream = (deviceId = 'dev-default') => {
    const stopFn = vi.fn();
    const track = {
      stop: stopFn,
      readyState: 'live',
      getSettings: () => ({ deviceId, facingMode: 'environment' }),
    } as unknown as MediaStreamTrack;

    createdTracks.push({ track, stop: stopFn });

    return {
      getTracks: () => [track],
      getVideoTracks: () => [track],
    } as unknown as MediaStream;
  };

  beforeEach(() => {
    useCameraStore.getState().reset();
    createdTracks = [];
    deviceChangeListeners = [];

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockImplementation(async (constraints: MediaStreamConstraints) => {
          const vid = constraints.video as MediaTrackConstraints;
          const devId = (vid?.deviceId as { exact?: string })?.exact || 'dev-default';
          return createMockStream(devId);
        }),
        enumerateDevices: vi.fn().mockResolvedValue([
          { deviceId: 'dev-1', kind: 'videoinput', label: 'Back Main Camera', groupId: 'group1' },
          { deviceId: 'dev-2', kind: 'videoinput', label: 'Front FaceTime Camera', groupId: 'group2' },
        ]),
        addEventListener: vi.fn().mockImplementation((event: string, listener: () => void) => {
          if (event === 'devicechange') deviceChangeListeners.push(listener);
        }),
        removeEventListener: vi.fn().mockImplementation((event: string, listener: () => void) => {
          if (event === 'devicechange') {
            deviceChangeListeners = deviceChangeListeners.filter((l) => l !== listener);
          }
        }),
      },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries a request the Android WebView left pending once the app resumes after the permission dialog', async () => {
    const getUserMedia = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    // First call hangs forever, like the WebView after the system permission dialog
    getUserMedia.mockImplementationOnce(() => new Promise<MediaStream>(() => {}));

    const { result } = renderHook(() => useCameraStream());
    await waitFor(() => expect(result.current.status).toBe('requesting'));

    await act(async () => {
      window.dispatchEvent(new Event(NATIVE_RESUME_EVENT));
    });

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('restarts a camera the system ended while the app was in the background', async () => {
    const getUserMedia = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    const endedListeners: Array<() => void> = [];
    getUserMedia.mockImplementationOnce(async () => {
      const stream = createMockStream('dev-1');
      const track = stream.getVideoTracks()[0] as unknown as {
        addEventListener: (event: string, listener: () => void) => void;
      };
      track.addEventListener = (event, listener) => {
        if (event === 'ended') endedListeners.push(listener);
      };
      return stream;
    });

    const { result } = renderHook(() => useCameraStream());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(endedListeners).toHaveLength(1);

    await act(async () => {
      endedListeners[0]();
    });

    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('reads hardware zoom and torch support from the track', async () => {
    const getUserMedia = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    getUserMedia.mockImplementationOnce(async () => {
      const stream = createMockStream('dev-1');
      const track = stream.getVideoTracks()[0] as unknown as { getCapabilities: () => unknown };
      track.getCapabilities = () => ({
        zoom: { min: 1, max: 8, step: 0.1 },
        torch: true,
        focusMode: ['continuous', 'single-shot'],
        exposureCompensation: { min: -2, max: 2, step: 0.3333 },
      });
      return stream;
    });
    const media = navigator.mediaDevices as unknown as { getSupportedConstraints?: () => unknown };
    const originalSupported = media.getSupportedConstraints;
    media.getSupportedConstraints = () => ({ pointsOfInterest: true });

    const { result } = renderHook(() => useCameraStream());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    media.getSupportedConstraints = originalSupported;

    expect(useCameraStore.getState().capabilities).toEqual({
      zoom: { min: 1, max: 8, step: 0.1 },
      torch: true,
      focusModes: ['continuous', 'single-shot'],
      pointsOfInterest: true,
      exposure: { min: -2, max: 2, step: 0.3333 },
    });
  });

  it('ignores app resumes once the camera is running', async () => {
    const getUserMedia = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    const { result } = renderHook(() => useCameraStream());
    await waitFor(() => expect(result.current.status).toBe('ready'));

    await act(async () => {
      window.dispatchEvent(new Event(NATIVE_RESUME_EVENT));
    });

    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('grants camera access and enumerates devices into cameraStore', async () => {
    const { result } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
      expect(useCameraStore.getState().devices).toHaveLength(2);
      expect(useCameraStore.getState().devices[0].facingMode).toBe('environment');
      expect(useCameraStore.getState().devices[1].facingMode).toBe('user');
    });
  });

  it('fully stops old tracks before requesting new ones when switching devices', async () => {
    const { result } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
      expect(createdTracks).toHaveLength(1);
    });

    const firstTrackStop = createdTracks[0].stop;
    expect(firstTrackStop).not.toHaveBeenCalled();

    // Switch to second device
    await act(async () => {
      await result.current.switchDevice('dev-2');
    });

    await waitFor(() => {
      expect(firstTrackStop).toHaveBeenCalledTimes(1);
      expect(createdTracks).toHaveLength(2);
      expect(result.current.status).toBe('ready');
    });
  });

  it('leaves zero leaked active tracks when switching devices rapidly', async () => {
    const { result } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    // Fire 5 rapid switches in succession
    await act(async () => {
      result.current.switchDevice('dev-1');
      result.current.switchDevice('dev-2');
      result.current.switchDevice('dev-1');
      result.current.switchDevice('dev-2');
      await result.current.switchDevice('dev-1');
    });

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    // Every previously created track before the final active stream MUST have had stop() called
    const allExceptLast = createdTracks.slice(0, -1);
    allExceptLast.forEach(({ stop }) => {
      expect(stop).toHaveBeenCalled();
    });
  });

  it('handles switch-failure when switching to an invalid or failing device', async () => {
    const { result } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
    });

    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new DOMException('Overconstrained', 'OverconstrainedError')
    );

    await act(async () => {
      await result.current.switchDevice('dev-non-existent');
    });

    await waitFor(() => {
      expect(result.current.status).toBe('switch-failure');
      expect(result.current.stream).toBeNull();
    });
  });

  it('handles devicechange event to refresh devices list', async () => {
    const { result } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(result.current.status).toBe('ready');
      expect(useCameraStore.getState().devices).toHaveLength(2);
    });

    // Simulate plugging in a third camera
    (navigator.mediaDevices.enumerateDevices as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      { deviceId: 'dev-1', kind: 'videoinput', label: 'Back Main Camera', groupId: 'group1' },
      { deviceId: 'dev-2', kind: 'videoinput', label: 'Front FaceTime Camera', groupId: 'group2' },
      { deviceId: 'dev-3', kind: 'videoinput', label: 'External USB Camera', groupId: 'group3' },
    ]);

    act(() => {
      deviceChangeListeners.forEach((listener) => listener());
    });

    await waitFor(() => {
      expect(useCameraStore.getState().devices).toHaveLength(3);
    });
  });

  it('stops all tracks when hook unmounts', async () => {
    const { unmount } = renderHook(() => useCameraStream());

    await waitFor(() => {
      expect(useCameraStore.getState().status).toBe('ready');
      expect(createdTracks).toHaveLength(1);
    });

    const activeStop = createdTracks[0].stop;

    act(() => {
      unmount();
    });

    expect(activeStop).toHaveBeenCalledTimes(1);
  });
});
