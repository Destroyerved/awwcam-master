export type CameraFacingMode = 'user' | 'environment';

export type CameraStatus = 'idle' | 'requesting' | 'ready' | 'error' | 'permission_denied';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
  groupId?: string;
  facingMode?: CameraFacingMode;
}
