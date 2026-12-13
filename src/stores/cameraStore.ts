import { create } from 'zustand';
import { CameraDeviceInfo, CameraFacingMode, CameraStatus, CameraTrackCapabilities } from '../types/camera';

/** Digital zoom limit when the camera has no zoom control of its own. */
export const MAX_DIGITAL_ZOOM = 5;

export interface CameraState {
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  status: CameraStatus;
  facingMode: CameraFacingMode;
  mirrorSelfies: boolean;
  errorMessage: string | null;
  trackResolution: { width: number; height: number } | null;
  capabilities: CameraTrackCapabilities;
  /** Current zoom factor; 1 is the lens's normal field of view */
  zoom: number;
  torchOn: boolean;
  /** Exposure compensation in EV (0 = camera's own metering) */
  exposure: number;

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
  setCapabilities: (capabilities: CameraTrackCapabilities) => void;
  setZoom: (zoom: number) => void;
  setTorchOn: (on: boolean) => void;
  setExposure: (exposure: number) => void;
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
  capabilities: { zoom: null, torch: false } as CameraTrackCapabilities,
  zoom: 1,
  torchOn: false,
  exposure: 0,
};

/** The zoom range the UI offers: the hardware range when there is one, else 1× to MAX_DIGITAL_ZOOM. */
export function getZoomRange(capabilities: CameraTrackCapabilities): { min: number; max: number } {
  if (capabilities.zoom) {
    return { min: capabilities.zoom.min, max: Math.max(capabilities.zoom.min, capabilities.zoom.max) };
  }
  return { min: 1, max: MAX_DIGITAL_ZOOM };
}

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
  setCapabilities: (capabilities) => set({ capabilities }),
  setZoom: (zoom) =>
    set((state) => {
      const { min, max } = getZoomRange(state.capabilities);
      return { zoom: Math.min(max, Math.max(min, Number.isFinite(zoom) ? zoom : 1)) };
    }),
  setTorchOn: (torchOn) => set({ torchOn }),
  setExposure: (exposure) =>
    set((state) => {
      const range = state.capabilities.exposure;
      if (!range) return { exposure: 0 };
      return { exposure: Math.min(range.max, Math.max(range.min, exposure)) };
    }),
  reset: () => set(initialState),
}));
