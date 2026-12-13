import type { CameraTrackCapabilities } from '../types/camera';

/** Anything that can zoom the picture digitally (the WebGL renderer). */
export interface DigitalZoomTarget {
  setDigitalZoom: (zoom: number) => void;
}

export function hasDigitalZoom(renderer: unknown): renderer is DigitalZoomTarget {
  return (
    typeof renderer === 'object' &&
    renderer !== null &&
    typeof (renderer as Partial<DigitalZoomTarget>).setDigitalZoom === 'function'
  );
}

/**
 * Applies a zoom factor. Cameras that expose a zoom control (most Android phones in Chrome) zoom
 * in hardware, which keeps full sensor detail; everything else crops digitally in the renderer.
 * Returns the factor the renderer should crop by, so captures can match the preview.
 */
export async function applyCameraZoom(
  track: MediaStreamTrack | undefined,
  capabilities: CameraTrackCapabilities,
  zoom: number,
  renderer: unknown
): Promise<number> {
  if (capabilities.zoom && track && typeof track.applyConstraints === 'function') {
    const { min, max } = capabilities.zoom;
    const value = Math.min(max, Math.max(min, zoom));
    try {
      await track.applyConstraints({ advanced: [{ zoom: value } as MediaTrackConstraintSet] });
      if (hasDigitalZoom(renderer)) renderer.setDigitalZoom(1);
      return 1;
    } catch {
      // Some devices advertise zoom but reject it; fall back to cropping
    }
  }
  const digital = Math.max(1, zoom);
  if (hasDigitalZoom(renderer)) renderer.setDigitalZoom(digital);
  return digital;
}

/** Switches the flash LED on or off as a torch. Resolves false when the camera has no torch. */
export async function setTorch(track: MediaStreamTrack | undefined, on: boolean): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

/**
 * Quick-pick zoom steps for the zoom pill, like a phone camera's 0.5 / 1 / 2 / 5 buttons.
 * A step below 1 only appears when the hardware can zoom out (an ultra-wide behind one camera).
 */
export function getZoomPresets(range: { min: number; max: number }): number[] {
  const presets: number[] = [];
  if (range.min < 0.95) presets.push(Math.round(range.min * 10) / 10);
  presets.push(1);
  if (range.max >= 2) presets.push(2);
  if (range.max >= 5) presets.push(5);
  else if (range.max >= 3) presets.push(3);
  return presets;
}

/** "0.5", "1×", "2.4×": whole and preset values read like a camera app's zoom buttons. */
export function formatZoom(zoom: number): string {
  const rounded = Math.round(zoom * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return rounded < 1 ? text : `${text}×`;
}

/** Zoom after a pinch: scales the starting zoom by how much the finger distance changed. */
export function zoomFromPinch(
  startZoom: number,
  startDistance: number,
  distance: number,
  range: { min: number; max: number }
): number {
  if (startDistance <= 0) return startZoom;
  const next = startZoom * (distance / startDistance);
  return Math.min(range.max, Math.max(range.min, next));
}
