import { create } from 'zustand';
import { CameraDeviceInfo, CameraFacingMode, CameraStatus } from '../types/camera';

export interface CameraState {
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  status: CameraStatus;
  facingMode: CameraFacingMode;
  mirrorSelfies: boolean;
  errorMessage: string | null;
  trackResolution: { width: number; height: number } | null;

  // Actions
  setDevices: (devices: CameraDeviceInfo[]) => void;
  setActiveDeviceId: (deviceId: string | null) => void;
  setStatus: (status: CameraStatus) => void;
  setFacingMode: (facingMode: CameraFacingMode) => void;
  toggleFacingMode: () => void;
  setMirrorSelfies: (mirror: boolean) => void;
  toggleMirrorSelfies: () => void;
  setErrorMessage: (message: string | null) => void;
  setTrackResolution: (res: { width: number; height: number } | null) => void;
  reset: () => void;
}

const initialState = {
  devices: [] as CameraDeviceInfo[],
  activeDeviceId: null,
  status: 'idle' as CameraStatus,
  facingMode: 'environment' as CameraFacingMode,
  mirrorSelfies: true,
  errorMessage: null,
  trackResolution: null as { width: number; height: number } | null,
};

export const useCameraStore = create<CameraState>((set) => ({
  ...initialState,

  setDevices: (devices) => set({ devices }),
  setActiveDeviceId: (activeDeviceId) => set({ activeDeviceId }),
  setStatus: (status) => set({ status }),
  setFacingMode: (facingMode) => set({ facingMode }),
  toggleFacingMode: () =>
    set((state) => ({
      facingMode: state.facingMode === 'user' ? 'environment' : 'user',
    })),
  setMirrorSelfies: (mirrorSelfies) => set({ mirrorSelfies }),
  toggleMirrorSelfies: () =>
    set((state) => ({
      mirrorSelfies: !state.mirrorSelfies,
    })),
  setErrorMessage: (errorMessage) => set({ errorMessage }),
  setTrackResolution: (trackResolution) => set({ trackResolution }),
  reset: () => set(initialState),
}));
