/**
 * Resolution and High-DPI calculation utilities for WebGL2 and Canvas2D rendering pipelines.
 */

export const DEFAULT_MAX_EDGE = 2560;
export const MAX_DEVICE_PIXEL_RATIO = 2.0;

/**
 * Returns the current window.devicePixelRatio clamped between 1.0 and maxDpr (default 2.0).
 * Balances razor-sharp rendering on Retina/High-DPI screens without GPU fillrate exhaustion.
 */
export function getClampedDevicePixelRatio(maxDpr = MAX_DEVICE_PIXEL_RATIO): number {
  if (typeof window === 'undefined' || typeof window.devicePixelRatio !== 'number') {
    return 1.0;
  }
  const dpr = window.devicePixelRatio;
  if (!Number.isFinite(dpr) || dpr <= 0) return 1.0;
  return Math.min(Math.max(dpr, 1.0), maxDpr);
}

/**
 * Calculates display and buffer dimensions preserving aspect ratio with a capped maximum edge.
 * @param width Source width
 * @param height Source height
 * @param maxEdge Maximum allowed dimension on the longest edge (default 2560px)
 */
export function calculateCappedDimensions(
  width: number,
  height: number,
  maxEdge = DEFAULT_MAX_EDGE
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }

  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = maxEdge / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

export interface ScaledDimensions {
  logicalWidth: number;
  logicalHeight: number;
  physicalWidth: number;
  physicalHeight: number;
  dpr: number;
}

/**
 * Calculates both logical (CSS) and physical (pixel buffer) dimensions
 * accounting for devicePixelRatio and maxEdge constraints.
 */
export function calculateScaledDimensions(
  width: number,
  height: number,
  dpr?: number,
  maxEdge = DEFAULT_MAX_EDGE
): ScaledDimensions {
  if (width <= 0 || height <= 0) {
    return {
      logicalWidth: 0,
      logicalHeight: 0,
      physicalWidth: 0,
      physicalHeight: 0,
      dpr: 1.0,
    };
  }

  const clampedDpr = typeof dpr === 'number' && Number.isFinite(dpr) && dpr > 0
    ? Math.min(Math.max(dpr, 1.0), MAX_DEVICE_PIXEL_RATIO)
    : getClampedDevicePixelRatio();

  const capped = calculateCappedDimensions(width, height, maxEdge);

  return {
    logicalWidth: capped.width,
    logicalHeight: capped.height,
    physicalWidth: Math.round(capped.width * clampedDpr),
    physicalHeight: Math.round(capped.height * clampedDpr),
    dpr: clampedDpr,
  };
}

/**
 * Extracts actual camera track dimensions from MediaTrackSettings if available,
 * falling back to video/source dimensions or standard defaults.
 */
export function getTrackDimensions(
  trackSettings?: MediaTrackSettings | null,
  fallbackWidth = 1920,
  fallbackHeight = 1080
): { width: number; height: number } {
  const w = trackSettings?.width;
  const h = trackSettings?.height;
  if (typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0) {
    return { width: Math.round(w), height: Math.round(h) };
  }
  return { width: fallbackWidth, height: fallbackHeight };
}
