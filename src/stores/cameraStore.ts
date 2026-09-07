import { create } from 'zustand';
import { CameraDeviceInfo, CameraFacingMode, CameraStatus } from '../types/camera';

export interface CameraState {
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  status: CameraStatus;
  facingMode: CameraFacingMode;
  errorMessage: string | null;

  // Actions
  setDevices: (devices: CameraDeviceInfo[]) => void;
  setActiveDeviceId: (deviceId: string | null) => void;
  setStatus: (status: CameraStatus) => void;
  setFacingMode: (facingMode: CameraFacingMode) => void;
  toggleFacingMode: () => void;
  setErrorMessage: (message: string | null) => void;
  reset: () => void;
}

const initialState = {
  devices: [] as CameraDeviceInfo[],
  activeDeviceId: null,
  status: 'idle' as CameraStatus,
  facingMode: 'environment' as CameraFacingMode,
  errorMessage: null,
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
  setErrorMessage: (errorMessage) => set({ errorMessage }),
  reset: () => set(initialState),
}));
