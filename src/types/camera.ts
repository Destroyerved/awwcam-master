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

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  groupId?: string;
  facingMode?: CameraFacingMode;
}
