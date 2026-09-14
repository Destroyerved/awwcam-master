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
 * Calculates drawing buffer dimensions directly for a preview viewport container.
 * Determines renderWidth = viewportWidth * effectiveDPR and renderHeight = viewportHeight * effectiveDPR,
 * capped to maxEdge (2560px default) to prevent GPU fillrate/memory exhaustion on 3x/4K screens.
 */
export function calculatePreviewDimensions(
  containerWidth: number,
  containerHeight: number,
  dpr?: number,
  maxEdge = DEFAULT_MAX_EDGE
): ScaledDimensions {
  if (containerWidth <= 0 || containerHeight <= 0) {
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

  const rawPhysicalWidth = Math.round(containerWidth * clampedDpr);
  const rawPhysicalHeight = Math.round(containerHeight * clampedDpr);

  const capped = calculateCappedDimensions(rawPhysicalWidth, rawPhysicalHeight, maxEdge);

  return {
    logicalWidth: Math.round(containerWidth),
    logicalHeight: Math.round(containerHeight),
    physicalWidth: capped.width,
    physicalHeight: capped.height,
    dpr: clampedDpr,
  };
}

export interface CropCoverScale {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Computes UV scale and offset factors for crop-to-fill (cover) shader projection.
 * Ensures the camera feed fills the viewport without image stretching or black bars.
 */
export function computeCropCoverScale(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number
): CropCoverScale {
  if (srcWidth <= 0 || srcHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return { scaleX: 1.0, scaleY: 1.0, offsetX: 0.0, offsetY: 0.0 };
  }

  const srcAR = srcWidth / srcHeight;
  const targetAR = targetWidth / targetHeight;

  if (Math.abs(srcAR - targetAR) < 0.0001) {
    return { scaleX: 1.0, scaleY: 1.0, offsetX: 0.0, offsetY: 0.0 };
  }

  if (targetAR > srcAR) {
    // Viewport is wider than camera feed: fit width, crop height
    return {
      scaleX: 1.0,
      scaleY: srcAR / targetAR,
      offsetX: 0.0,
      offsetY: 0.0,
    };
  } else {
    // Viewport is taller/narrower than camera feed (e.g. mobile portrait): fit height, crop width
    return {
      scaleX: targetAR / srcAR,
      scaleY: 1.0,
      offsetX: 0.0,
      offsetY: 0.0,
    };
  }
}

/**
 * Polymorphically extracts actual camera track dimensions from MediaTrackSettings,
 * MediaStreamTrack, MediaStream, or HTMLVideoElement, falling back to real video or standard defaults.
 */
export function getTrackDimensions(
  source?: MediaTrackSettings | MediaStreamTrack | MediaStream | HTMLVideoElement | null,
  fallbackWidth = 1920,
  fallbackHeight = 1080
): { width: number; height: number } {
  if (!source) {
    return { width: fallbackWidth, height: fallbackHeight };
  }

  // 1. HTMLVideoElement
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    if (source.videoWidth > 0 && source.videoHeight > 0) {
      return { width: source.videoWidth, height: source.videoHeight };
    }
    const stream = source.srcObject as MediaStream | null;
    if (stream && typeof stream.getVideoTracks === 'function') {
      const track = stream.getVideoTracks()[0];
      if (track?.getSettings) {
        const settings = track.getSettings();
        if (typeof settings.width === 'number' && typeof settings.height === 'number' && settings.width > 0 && settings.height > 0) {
          return { width: Math.round(settings.width), height: Math.round(settings.height) };
        }
      }
    }
  }

  // 2. MediaStream
  if (typeof MediaStream !== 'undefined' && source instanceof MediaStream) {
    const track = source.getVideoTracks()[0];
    if (track?.getSettings) {
      const settings = track.getSettings();
      if (typeof settings.width === 'number' && typeof settings.height === 'number' && settings.width > 0 && settings.height > 0) {
        return { width: Math.round(settings.width), height: Math.round(settings.height) };
      }
    }
  }

  // 3. MediaStreamTrack
  if (typeof MediaStreamTrack !== 'undefined' && source instanceof MediaStreamTrack) {
    const settings = source.getSettings();
    if (typeof settings.width === 'number' && typeof settings.height === 'number' && settings.width > 0 && settings.height > 0) {
      return { width: Math.round(settings.width), height: Math.round(settings.height) };
    }
  }

  // 4. MediaTrackSettings object or plain { width, height }
  if (typeof source === 'object' && source !== null) {
    const w = (source as MediaTrackSettings).width;
    const h = (source as MediaTrackSettings).height;
    if (typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0) {
      return { width: Math.round(w), height: Math.round(h) };
    }
  }

  return { width: fallbackWidth, height: fallbackHeight };
}
