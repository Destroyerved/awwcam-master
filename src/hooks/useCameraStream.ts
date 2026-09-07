import { useCallback, useEffect, useRef, useState } from 'react';
import { useCameraStore } from '../stores/cameraStore';
import { CameraDeviceInfo, CameraFacingMode, CameraStatus } from '../types/camera';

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

export function useCameraStream() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const operationIdRef = useRef<number>(0);
  const activeDeviceTrackRef = useRef<string | null>(null);

  const {
    activeDeviceId,
    facingMode,
    status,
    errorMessage,
    devices,
    setStatus,
    setDevices,
    setActiveDeviceId,
    setFacingMode,
    setErrorMessage,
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

  // Main stream acquisition with anti-leak and race condition protection
  const requestCamera = useCallback(
    async (targetDeviceId?: string | null, targetFacing?: CameraFacingMode) => {
      const currentOpId = ++operationIdRef.current;

      // 1. Fully stop and teardown any existing tracks BEFORE requesting new ones
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        if (isMountedRef.current) setStream(null);
      }

      if (!navigator?.mediaDevices?.getUserMedia) {
        const mapped = mapCameraErrorToStatus(
          new DOMException('getUserMedia unsupported', 'NotSupportedError')
        );
        setStatus(mapped.status);
        setErrorMessage(mapped.message);
        return;
      }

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
          // Immediately stop orphaned tracks to prevent leaks
          stopTracks(newStream);
          return;
        }

        streamRef.current = newStream;
        setStream(newStream);
        setStatus('ready');
        setErrorMessage(null);

        // Inspect active video track settings for deviceId and facingMode
        const videoTrack = newStream.getVideoTracks()[0];
        if (videoTrack) {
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
        }

        // Enumerate devices on grant to update labels and available inputs
        await enumerateVideoDevices();
      } catch (err) {
        if (!isMountedRef.current || operationIdRef.current !== currentOpId) return;

        // If a specific device switch was requested and failed, flag as switch-failure
        if (deviceIdToUse) {
          setStatus('switch-failure');
          setErrorMessage(
            'Failed to activate the requested camera device. It may be disconnected or in use.'
          );
        } else {
          const { status: mappedStatus, message } = mapCameraErrorToStatus(err);
          setStatus(mappedStatus);
          setErrorMessage(message);
        }

        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        setStream(null);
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
      enumerateVideoDevices,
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
    // Find matching device if available
    const matchingDevice = devices.find((d) => d.facingMode === nextFacing);
    const targetDeviceId = matchingDevice ? matchingDevice.deviceId : null;
    setActiveDeviceId(targetDeviceId);
    await requestCamera(targetDeviceId, nextFacing);
  }, [facingMode, devices, setFacingMode, setActiveDeviceId, requestCamera]);

  // Listen to devicechange events
  useEffect(() => {
    const handleDeviceChange = () => {
      enumerateVideoDevices();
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

  // Initial mount trigger
  useEffect(() => {
    isMountedRef.current = true;
    requestCamera();

    return () => {
      isMountedRef.current = false;
      operationIdRef.current++;
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    stream,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    facingMode,
    retry: () => requestCamera(null),
    switchDevice,
    toggleFacing,
    stopStream: () => {
      operationIdRef.current++;
      if (streamRef.current) {
        stopTracks(streamRef.current);
        streamRef.current = null;
        activeDeviceTrackRef.current = null;
        setStream(null);
      }
    },
  };
}
