import { useCallback, useEffect, useRef, useState } from 'react';
import { useCameraStore } from '../stores/cameraStore';
import { NATIVE_RESUME_EVENT } from '../native/events';
import {
  CameraDeviceInfo,
  CameraFacingMode,
  CameraStatus,
  CameraTrackCapabilities,
} from '../types/camera';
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

      const deviceIdToUse = targetDeviceId !== undefined ? targetDeviceId : activeDeviceId;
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

  // Switch to a specific device ID, stopping old tracks first
  const switchDevice = useCallback(
    async (deviceId: string) => {
      setActiveDeviceId(deviceId);
      const target = devices.find((d) => d.deviceId === deviceId);
      if (target?.facingMode) {
        setFacingMode(target.facingMode);
      }
      await requestCamera(deviceId);
    },
    [devices, setActiveDeviceId, setFacingMode, requestCamera]
  );

  // Switch facing mode (e.g. user <-> environment)
  const toggleFacing = useCallback(async () => {
    const nextFacing: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    const matchingDevice = devices.find((d) => d.facingMode === nextFacing);
    const targetDeviceId = matchingDevice ? matchingDevice.deviceId : null;
    setActiveDeviceId(targetDeviceId);
    await requestCamera(targetDeviceId, nextFacing);
  }, [facingMode, devices, setFacingMode, setActiveDeviceId, requestCamera]);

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

  // Activate virtual test camera stream (for devices without webcams or restricted browser permissions)
  const useVirtualCamera = useCallback(
    (customWidth = 1920, customHeight = 1080) => {
      operationIdRef.current++;
      if (streamRef.current) {
        stopTracks(streamRef.current);
      }
      const virtualStream = createVirtualCameraStream(customWidth, customHeight);
      streamRef.current = virtualStream;
      setStream(virtualStream);
      setStatus('ready');
      setErrorMessage(null);
      setDevices([
        { deviceId: 'virtual-test-cam', label: 'Virtual Test Camera', facingMode: 'environment' },
      ]);
      setActiveDeviceId('virtual-test-cam');
      setTrackResolution({ width: customWidth, height: customHeight });
      refreshTrackCapabilities(virtualStream);
    },
    [
      stopTracks,
      setStatus,
      setErrorMessage,
      setDevices,
      setActiveDeviceId,
      setTrackResolution,
      refreshTrackCapabilities,
    ]
  );

  // Recover stream after backgrounding or track ended by the OS.
  const statusRef = useRef(status);
  statusRef.current = status;
  const recoverRef = useRef<(reason: 'resume' | 'visible' | 'ended') => void>(() => {});
  recoverRef.current = (reason) => {
    if (!enabled || !isMountedRef.current) return;
    if (activeDeviceId === 'virtual-test-cam') return;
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

      if (
        typeof window !== 'undefined' &&
        (window.location.search.includes('sensor=demo') || window.location.search.includes('demo=1'))
      ) {
        useVirtualCamera();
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
    useVirtualCamera,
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

/**
 * Creates a synthetic high-resolution live video stream from a canvas.
 * Useful as a reliable test sensor for desktop PCs without webcams or restricted browser environments.
 */
export function createVirtualCameraStream(
  customWidth = 1920,
  customHeight = 1080
): MediaStream {
  if (typeof document === 'undefined') return {} as MediaStream;

  const canvas = document.createElement('canvas');
  canvas.width = customWidth;
  canvas.height = customHeight;
  const ctx = canvas.getContext('2d');

  let frame = 0;
  let active = true;

  const draw = () => {
    if (!active || !ctx) return;
    frame++;
    const w = canvas.width;
    const h = canvas.height;

    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#1E293B');
    bgGrad.addColorStop(0.5, '#0F172A');
    bgGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const sunX = w * 0.5 + Math.sin(frame * 0.02) * 260;
    const sunY = h * 0.45 + Math.cos(frame * 0.02) * 90;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 320);
    sunGrad.addColorStop(0, 'rgba(255, 220, 160, 0.95)');
    sunGrad.addColorStop(0.35, 'rgba(235, 120, 70, 0.6)');
    sunGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    const horizon = h * 0.65;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(w, horizon);
    for (let i = -10; i <= 10; i++) {
      ctx.moveTo(w * 0.5, horizon);
      ctx.lineTo(w * 0.5 + i * 220, h);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.5 - 70, h * 0.5 - 50, 140, 100);
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 20, h * 0.5);
    ctx.lineTo(w * 0.5 + 20, h * 0.5);
    ctx.moveTo(w * 0.5, h * 0.5 - 20);
    ctx.lineTo(w * 0.5, h * 0.5 + 20);
    ctx.stroke();

    ctx.fillStyle = '#F5F5F0';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('AWWCAM // VIRTUAL TEST SENSOR', 60, 80);
    ctx.font = '18px monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(new Date().toLocaleTimeString(), 60, 115);

    requestAnimationFrame(draw);
  };

  draw();

  if (typeof canvas.captureStream === 'function') {
    const stream = canvas.captureStream(30);
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      const origGetSettings = videoTrack.getSettings?.bind(videoTrack);
      videoTrack.getSettings = function () {
        const base = origGetSettings ? origGetSettings() : {};
        return {
          ...base,
          width: customWidth,
          height: customHeight,
          aspectRatio: customWidth / customHeight,
          frameRate: 30,
          deviceId: 'virtual-test-cam',
          facingMode: 'environment',
        };
      };
      const origStop = videoTrack.stop;
      videoTrack.stop = function () {
        active = false;
        origStop?.call(this);
      };
    }
    return stream;
  }

  return new MediaStream();
}
