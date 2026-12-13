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
}

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  groupId?: string;
  facingMode?: CameraFacingMode;
}
