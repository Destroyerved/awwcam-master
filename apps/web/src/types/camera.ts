export type CameraFacingMode = 'user' | 'environment';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'ready'
  | 'denied'
  | 'no-camera-found'
  | 'unavailable'
  | 'unsupported'
  | 'switch-failure'
  | 'error';

export type ErrorStateVariant =
  | 'denied'
  | 'pending'
  | 'no-camera'
  | 'unavailable'
  | 'unsupported'
  | 'switch-failure'
  | 'error';

/** What the live camera track can do beyond plain video (read from MediaStreamTrack.getCapabilities). */
export interface CameraTrackCapabilities {
  /** Optical/sensor zoom range when the browser exposes it (Chrome on Android); null means digital zoom only */
  zoom: { min: number; max: number; step: number } | null;
  /** Whether the flash LED can be switched on as a torch */
  torch: boolean;
  /** Focus modes the camera accepts, e.g. ['continuous', 'single-shot', 'manual'] */
  focusModes?: string[];
  /** Whether a point on the picture can be given for focus and metering (tap to focus) */
  pointsOfInterest?: boolean;
  /** Exposure compensation range in EV when the camera supports it */
  exposure?: { min: number; max: number; step: number } | null;
}

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  groupId?: string;
  facingMode?: CameraFacingMode;
}
