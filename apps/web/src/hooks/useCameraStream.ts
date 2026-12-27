import { useCallback, useEffect, useRef, useState } from 'react';
import { useCameraStore } from '../stores/cameraStore';
import { NATIVE_RESUME_EVENT } from '../native/events';
import {
  CameraDeviceInfo,
  CameraFacingMode,
  CameraStatus,
  CameraTrackCapabilities,
} from '../types/camera';
import {
  createDemoStream,
  DEMO_CAMERAS,
  demoCameraFor,
  isDemoSceneReady,
  loadDemoScene,
  demoFrameSize,
  isDemoCamera,
  isDemoRequested,
} from '../capture/demoCamera';
import { webPermissionManager } from '../permissions/webPermissionManager';
import {
  applyTrackConstraint,
  inspectTrackCapabilities,
  type TrackHardwareCapabilities,
} from '../capabilities/browserCapabilities';

/** Reads zoom, torch, focus, and exposure support from a live track. Browsers without getCapabilities report none. */
export function readTrackCapabilities(track: MediaStreamTrack): CameraTrackCapabilities {
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
    zoom?: { min?: number; max?: number; step?: number };
    torch?: boolean;
    focusMode?: string[];
    exposureCompensation?: { min?: number; max?: number; step?: number };
  };
  const range = (value: { min?: number; max?: number; step?: number } | undefined, fallbackStep: number) =>
    value && typeof value.min === 'number' && typeof value.max === 'number' && value.max > value.min
      ? { min: value.min, max: value.max, step: value.step && value.step > 0 ? value.step : fallbackStep }
      : null;
  const supported = (navigator.mediaDevices?.getSupportedConstraints?.() ?? {}) as Record<string, boolean>;
  return {
    zoom: range(caps.zoom, 0.1),
    torch: caps.torch === true,
    focusModes: Array.isArray(caps.focusMode) ? caps.focusMode : [],
    pointsOfInterest: supported.pointsOfInterest === true,
    exposure: range(caps.exposureCompensation, 0.1),
  };
}

/**
 * Maps standard DOMException error names to application CameraStatus states.
 */
export function mapCameraErrorToStatus(error: unknown): {
  status: CameraStatus;
  message: string;
} {
  if (error instanceof DOMException || (error && typeof error === 'object' && 'name' in error)) {
    const err = error as DOMException;
    switch (err.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return {
          status: 'denied',
          message: 'Camera access permission was denied.',
        };
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return {
          status: 'no-camera-found',
          message: 'No camera hardware found on this device.',
        };
      case 'NotReadableError':
      case 'TrackStartError':
      case 'AbortError':
        return {
          status: 'unavailable',
          message: 'The camera is currently in use or unavailable.',
        };
      case 'NotSupportedError':
      case 'OverconstrainedError':
      case 'TypeError':
        return {
          status: 'unsupported',
          message: 'Camera format or requested constraints are unsupported.',
        };
      default:
        return {
          status: 'error',
          message: err.message || 'An unexpected camera error occurred.',
        };
    }
  }

  if (typeof navigator !== 'undefined' && (!navigator?.mediaDevices || !navigator.mediaDevices.getUserMedia)) {
    return {
      status: 'unsupported',
      message: 'MediaDevices or getUserMedia is not supported in this environment.',
    };
  }

  return {
    status: 'error',
    message: error instanceof Error ? error.message : 'Unknown camera error',
  };
}

export interface UseCameraStreamOptions {
  enabled?: boolean;
  /** When true, holds at 'idle' until user triggers retry/explainAndRequest if permission is not yet requested. */
  contextualPrePrompt?: boolean;
}

export function useCameraStream(options: UseCameraStreamOptions = {}) {
  const { enabled = true, contextualPrePrompt = false } = options;
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [trackCapabilities, setTrackCapabilities] = useState<TrackHardwareCapabilities>(() =>
    inspectTrackCapabilities(null)
  );
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const operationIdRef = useRef<number>(0);
  const activeDeviceTrackRef = useRef<string | null>(null);
  // Set when Android or iOS closes the camera while the app is in the background
  const needsRestartRef = useRef(false);

  const {
    activeDeviceId,
    facingMode,
    status,
    errorMessage,
    devices,
    trackResolution,
    setStatus,
    setDevices,
    setActiveDeviceId,
    setFacingMode,
    setErrorMessage,
    setTrackResolution,
    setCapabilities,
    setZoom,
    setTorchOn,
  } = useCameraStore();

  // Safely stop all tracks on a MediaStream
  const stopTracks = useCallback((mediaStream: MediaStream | null) => {
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
    }
  }, []);

  // Enumerate all available video devices and populate the store
  const enumerateVideoDevices = useCallback(async () => {
    if (!navigator?.mediaDevices?.enumerateDevices) return;
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
      const cameraList: CameraDeviceInfo[] = videoInputs.map((d, index) => {
        const lowerLabel = d.label.toLowerCase();
        const detectedFacing: CameraFacingMode =
          lowerLabel.includes('front') ||
          lowerLabel.includes('user') ||
          lowerLabel.includes('facetime') ||
          lowerLabel.includes('selfie')
            ? 'user'
            : 'environment';

        return {
          deviceId: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
          groupId: d.groupId,
          facingMode: detectedFacing,
        };
      });
      setDevices(cameraList);
    } catch {
      // Non-critical device enumeration error
    }
  }, [setDevices]);

  const refreshTrackCapabilities = useCallback((mediaStream: MediaStream | null) => {
    const videoTrack = mediaStream?.getVideoTracks?.()[0] ?? null;
    setTrackCapabilities(inspectTrackCapabilities(videoTrack));
  }, []);

  // Main stream acquisition with anti-leak and race condition protection
  const requestCamera = useCallback(
    async (targetDeviceId?: string | null, targetFacing?: CameraFacingMode) => {
      const currentOpId = ++operationIdRef.current;

      // 1. Fully stop and teardown any existing tracks BEFORE requesting new ones
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        if (isMountedRef.current) {
          setStream(null);
          setTrackCapabilities(inspectTrackCapabilities(null));
        }
      }

      if (!navigator?.mediaDevices?.getUserMedia) {
        const mapped = mapCameraErrorToStatus(
          new DOMException('getUserMedia unsupported', 'NotSupportedError')
        );
        setStatus(mapped.status);
        setErrorMessage(mapped.message);
        return;
      }

      webPermissionManager.markExplained();
      setStatus('requesting');
      setErrorMessage(null);

      const wantedDeviceId = targetDeviceId !== undefined ? targetDeviceId : activeDeviceId;
      const deviceIdToUse = isDemoCamera(wantedDeviceId) ? null : wantedDeviceId;
      const facingToUse = targetFacing !== undefined ? targetFacing : facingMode;

      const constraints: MediaStreamConstraints = {
        video: deviceIdToUse
          ? {
              deviceId: { exact: deviceIdToUse },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: facingToUse },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
        audio: false,
      };

      try {
        const newStream = await navigator.mediaDevices.getUserMedia(constraints);

        // Check if unmounted or if another switch request supersedes this one
        if (!isMountedRef.current || operationIdRef.current !== currentOpId) {
          stopTracks(newStream);
          return;
        }

        webPermissionManager.recordOutcome('granted');
        streamRef.current = newStream;
        needsRestartRef.current = false;
        setStream(newStream);
        setStatus('ready');
        setErrorMessage(null);

        const videoTrack = newStream.getVideoTracks()[0];
        if (videoTrack) {
          setCapabilities(readTrackCapabilities(videoTrack));
          setZoom(1);
          setTorchOn(false);
          useCameraStore.getState().setExposure(0);
          // The OS ends the track when another app takes the camera or the app is backgrounded;
          // restart it as soon as Awwcam is visible again instead of leaving a frozen viewfinder.
          videoTrack.addEventListener?.('ended', () => {
            if (streamRef.current !== newStream || !isMountedRef.current) return;
            needsRestartRef.current = true;
            if (typeof document === 'undefined' || document.visibilityState === 'visible') {
              recoverRef.current('ended');
            }
          });
          const trackSettings = videoTrack.getSettings?.() || {};
          if (trackSettings.deviceId) {
            activeDeviceTrackRef.current = trackSettings.deviceId;
            if (trackSettings.deviceId !== activeDeviceId) {
              setActiveDeviceId(trackSettings.deviceId);
            }
          }
          if (
            trackSettings.facingMode &&
            (trackSettings.facingMode === 'user' ||
              trackSettings.facingMode === 'environment')
          ) {
            setFacingMode(trackSettings.facingMode as CameraFacingMode);
          }
          if (typeof trackSettings.width === 'number' && typeof trackSettings.height === 'number') {
            setTrackResolution({ width: trackSettings.width, height: trackSettings.height });
          }
        }
        refreshTrackCapabilities(newStream);

        await enumerateVideoDevices();
      } catch (err) {
        if (!isMountedRef.current || operationIdRef.current !== currentOpId) return;

        if (deviceIdToUse) {
          setStatus('switch-failure');
          setErrorMessage(
            'Failed to activate the requested camera device. It may be disconnected or in use.'
          );
        } else {
          const { status: mappedStatus, message } = mapCameraErrorToStatus(err);
          if (mappedStatus === 'denied') {
            webPermissionManager.recordOutcome('denied');
          }
          setStatus(mappedStatus);
          setErrorMessage(message);
        }

        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        setStream(null);
        setTrackCapabilities(inspectTrackCapabilities(null));
      }
    },
    [
      activeDeviceId,
      facingMode,
      stopTracks,
      setStatus,
      setErrorMessage,
      setActiveDeviceId,
      setFacingMode,
      setTrackResolution,
      setCapabilities,
      setZoom,
      setTorchOn,
      enumerateVideoDevices,
      refreshTrackCapabilities,
    ]
  );

  const applyHardwareConstraint = useCallback(
    async (patch: Record<string, unknown>): Promise<boolean> => {
      const track = streamRef.current?.getVideoTracks?.()[0];
      const ok = await applyTrackConstraint(track, patch);
      if (ok) {
        refreshTrackCapabilities(streamRef.current);
      }
      return ok;
    },
    [refreshTrackCapabilities]
  );

  // Shows one of the demo scenes instead of a real camera (no camera, no permission needed)
  const startDemoCamera = useCallback(
    async (facing: CameraFacingMode = 'environment') => {
      const operationId = ++operationIdRef.current;
      const camera = demoCameraFor(facing);
      if (!isDemoSceneReady(camera.deviceId)) {
        await loadDemoScene(camera.deviceId);
        if (operationId !== operationIdRef.current || !isMountedRef.current) return;
      }
      stopTracks(streamRef.current);
      const size = demoFrameSize();
      const demoStream = createDemoStream(camera.deviceId, size);
      streamRef.current = demoStream;
      activeDeviceTrackRef.current = camera.deviceId;
      setStream(demoStream);
      setStatus('ready');
      setErrorMessage(null);
      setDevices(DEMO_CAMERAS.map(({ deviceId, label, facingMode }) => ({ deviceId, label, facingMode })));
      setActiveDeviceId(camera.deviceId);
      setFacingMode(camera.facingMode);
      setTrackResolution(size);
      setCapabilities({ zoom: null, torch: false });
      setZoom(1);
      setTorchOn(false);
      refreshTrackCapabilities(demoStream);
    },
    [
      stopTracks,
      setStatus,
      setErrorMessage,
      setDevices,
      setActiveDeviceId,
      setFacingMode,
      setTrackResolution,
      setCapabilities,
      setZoom,
      setTorchOn,
      refreshTrackCapabilities,
    ]
  );

  // Switch to a specific device ID, stopping old tracks first
  const switchDevice = useCallback(
    async (deviceId: string) => {
      const target = devices.find((d) => d.deviceId === deviceId);
      if (isDemoCamera(deviceId)) {
        await startDemoCamera(target?.facingMode);
        return;
      }
      setActiveDeviceId(deviceId);
      if (target?.facingMode) {
        setFacingMode(target.facingMode);
      }
      await requestCamera(deviceId);
    },
    [devices, setActiveDeviceId, setFacingMode, requestCamera, startDemoCamera]
  );

  // Switch facing mode (e.g. user <-> environment)
  const toggleFacing = useCallback(async () => {
    const nextFacing: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    if (isDemoCamera(activeDeviceId)) {
      await startDemoCamera(nextFacing);
      return;
    }
    setFacingMode(nextFacing);
    const matchingDevice = devices.find((d) => d.facingMode === nextFacing);
    const targetDeviceId = matchingDevice ? matchingDevice.deviceId : null;
    setActiveDeviceId(targetDeviceId);
    await requestCamera(targetDeviceId, nextFacing);
  }, [
    activeDeviceId,
    facingMode,
    devices,
    setFacingMode,
    setActiveDeviceId,
    requestCamera,
    startDemoCamera,
  ]);

  // Recover stream after backgrounding or track ended by the OS.
  const statusRef = useRef(status);
  statusRef.current = status;
  const recoverRef = useRef<(reason: 'resume' | 'visible' | 'ended') => void>(() => {});
  recoverRef.current = (reason) => {
    if (!enabled || !isMountedRef.current) return;
    if (isDemoCamera(activeDeviceId)) return;
    const current = statusRef.current;
    const track = streamRef.current?.getVideoTracks?.()[0];
    const ended = needsRestartRef.current || (current === 'ready' && track?.readyState === 'ended');
    if (ended) {
      needsRestartRef.current = false;
      void requestCamera();
    } else if (current === 'requesting' || (reason === 'resume' && current === 'denied')) {
      void requestCamera(null);
    }
  };
  useEffect(() => {
    if (!enabled) return;
    const handleResume = () => recoverRef.current('resume');
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') recoverRef.current('visible');
    };
    window.addEventListener(NATIVE_RESUME_EVENT, handleResume);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener(NATIVE_RESUME_EVENT, handleResume);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);

  useEffect(() => {
    const handleDeviceChange = () => {
      void enumerateVideoDevices();
    };

    if (navigator?.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    }

    return () => {
      if (navigator?.mediaDevices?.removeEventListener) {
        navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      }
    };
  }, [enumerateVideoDevices]);

  // Initial mount and enabled status trigger with request-once permission awareness
  useEffect(() => {
    isMountedRef.current = true;
    let cancelled = false;

    const startup = async () => {
      if (!enabled) {
        if (streamRef.current) {
          stopTracks(streamRef.current);
          streamRef.current = null;
          activeDeviceTrackRef.current = null;
          setStream(null);
          setTrackCapabilities(inspectTrackCapabilities(null));
          setCapabilities({ zoom: null, torch: false });
          setZoom(1);
          setTorchOn(false);
        }
        return;
      }

      if (isDemoRequested()) {
        startDemoCamera();
        return;
      }

      // Check persisted / browser permission state to avoid auto-prompt loops on denial
      const permissionCheck = await webPermissionManager.shouldAutoRequestCamera();
      if (cancelled || !isMountedRef.current) return;

      if (!permissionCheck.allowAutoRequest) {
        setStatus('denied');
        setErrorMessage(webPermissionManager.getGuidanceText(permissionCheck.flowState));
        return;
      }

      if (contextualPrePrompt && permissionCheck.flowState === 'not-requested') {
        setStatus('idle');
        setErrorMessage(null);
        return;
      }

      await requestCamera();
    };

    void startup();

    return () => {
      cancelled = true;
      isMountedRef.current = false;
      operationIdRef.current++;
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
      }
    };
  }, [enabled]);

  const retry = useCallback(() => requestCamera(null), [requestCamera]);

  return {
    stream,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    facingMode,
    trackResolution,
    trackCapabilities,
    applyHardwareConstraint,
    retry,
    startDemoCamera,
    switchDevice,
    toggleFacing,
    stopStream: () => {
      operationIdRef.current++;
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        setStream(null);
        setTrackCapabilities(inspectTrackCapabilities(null));
        setCapabilities({ zoom: null, torch: false });
        setZoom(1);
        setTorchOn(false);
      }
    },
  };
}
