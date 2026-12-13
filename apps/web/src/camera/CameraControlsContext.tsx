import { createContext, useContext } from 'react';

/**
 * Camera actions owned by the single useCameraStream instance in App, shared with the controls
 * deep in the tree (flip button, lens picker, settings) without prop drilling.
 */
export interface CameraControls {
  stream: MediaStream | null;
  /** Switches between the front and back camera and restarts the stream */
  toggleFacing: () => Promise<void>;
  /** Opens a specific camera (lens) by device id */
  switchDevice: (deviceId: string) => Promise<void>;
  retry: () => void;
  useDemoSensor: () => void;
}

const CameraControlsContext = createContext<CameraControls | null>(null);

export const CameraControlsProvider = CameraControlsContext.Provider;

/** Null outside the camera screen (and in isolated component tests). */
export function useCameraControls(): CameraControls | null {
  return useContext(CameraControlsContext);
}
