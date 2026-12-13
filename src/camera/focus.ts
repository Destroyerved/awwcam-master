import type { CameraTrackCapabilities } from '../types/camera';

export interface FocusPoint {
  /** 0..1 across the camera picture */
  x: number;
  /** 0..1 down the camera picture */
  y: number;
}

/** Tap to focus works when the camera takes a focus point and has an automatic focus mode. */
export function canTapToFocus(capabilities: CameraTrackCapabilities): boolean {
  const modes = capabilities.focusModes ?? [];
  return (
    capabilities.pointsOfInterest === true &&
    (modes.includes('continuous') || modes.includes('single-shot'))
  );
}

export function canAdjustExposure(capabilities: CameraTrackCapabilities): boolean {
  return Boolean(capabilities.exposure);
}

/**
 * Maps a tap on screen to a point on the camera picture. The picture fills the screen like
 * CSS object-fit: cover, may be zoomed digitally around its center, and is mirrored for selfies.
 */
export function screenToCameraPoint(
  tap: { x: number; y: number },
  viewport: { width: number; height: number },
  video: { width: number; height: number },
  options: { digitalZoom?: number; mirrored?: boolean } = {}
): FocusPoint {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  if (viewport.width <= 0 || viewport.height <= 0 || video.width <= 0 || video.height <= 0) {
    return { x: 0.5, y: 0.5 };
  }
  const scale = Math.max(viewport.width / video.width, viewport.height / video.height);
  const shownWidth = video.width * scale;
  const shownHeight = video.height * scale;
  let x = (tap.x - (viewport.width - shownWidth) / 2) / shownWidth;
  let y = (tap.y - (viewport.height - shownHeight) / 2) / shownHeight;

  const zoom = options.digitalZoom && options.digitalZoom > 1 ? options.digitalZoom : 1;
  x = 0.5 + (x - 0.5) / zoom;
  y = 0.5 + (y - 0.5) / zoom;
  if (options.mirrored) x = 1 - x;
  return { x: clamp(x), y: clamp(y) };
}

/**
 * Focuses and meters at a point. Continuous autofocus is kept when the camera has it, so focus
 * follows the subject around the tapped spot like a phone camera; otherwise focus is done once.
 */
export async function focusAt(
  track: MediaStreamTrack | undefined,
  capabilities: CameraTrackCapabilities,
  point: FocusPoint
): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function' || !canTapToFocus(capabilities)) return false;
  const modes = capabilities.focusModes ?? [];
  const focusMode = modes.includes('continuous') ? 'continuous' : 'single-shot';
  try {
    await track.applyConstraints({
      advanced: [{ pointsOfInterest: [point], focusMode } as unknown as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export async function applyExposure(track: MediaStreamTrack | undefined, exposure: number): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      advanced: [{ exposureCompensation: exposure } as unknown as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/** "+0.7", "0", "−1.3" for the exposure slider */
export function formatExposure(ev: number): string {
  const rounded = Math.round(ev * 10) / 10;
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)}`;
}
