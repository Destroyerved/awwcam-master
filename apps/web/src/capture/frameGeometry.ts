import { computeCropRect } from './captureUtils';
import type { AspectRatio, CustomDimensions } from '../types/capture';

export interface FrameGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  vpW: number;
  vpH: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewfinderLayout {
  /** Where the live camera feed is drawn. The feed fills this box like CSS object-fit: cover */
  feed: Box;
  /** The part of it that ends up in the photo or video; null for the uncropped 'original' format */
  frame: FrameGeometry | null;
}

/** Space along the screen edges that belongs to the controls, so the picture stays clear of it */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

interface Size {
  width: number;
  height: number;
}

function centeredBox(viewport: Size, width: number, height: number): Box {
  const w = Math.min(viewport.width, Math.round(width));
  const h = Math.min(viewport.height, Math.round(height));
  return {
    left: Math.max(0, Math.round((viewport.width - w) / 2)),
    top: Math.max(0, Math.round((viewport.height - h) / 2)),
    width: w,
    height: h,
  };
}

/**
 * Lays out the viewfinder so that the whole picture is visible in its real shape. The feed fills
 * the screen when the picture fits on it that way. Otherwise (a phone's screen is narrower than
 * its camera picture) the feed is made just small enough, because a frame cut off by the screen
 * edges looks the same in every format and hides part of what will be saved. The insets keep the
 * picture out from under the controls.
 */
export function computeViewfinderLayout(
  screen: Size,
  video: Size,
  aspectRatio: AspectRatio,
  customDimensions?: CustomDimensions,
  insets: Insets = NO_INSETS
): ViewfinderLayout | null {
  const viewport = {
    width: screen.width - insets.left - insets.right,
    height: screen.height - insets.top - insets.bottom,
  };
  const place = (box: Box): Box => ({ ...box, left: box.left + insets.left, top: box.top + insets.top });
  if (viewport.width <= 0 || viewport.height <= 0 || video.width <= 0 || video.height <= 0) return null;

  const crop = computeCropRect(video.width, video.height, aspectRatio, customDimensions);
  if (crop.sw <= 0 || crop.sh <= 0) return null;

  const fillScreen = Math.max(viewport.width / video.width, viewport.height / video.height);
  const scale = Math.min(fillScreen, viewport.width / crop.sw, viewport.height / crop.sh);

  const feed = place(centeredBox(viewport, video.width * scale, video.height * scale));
  if (aspectRatio === 'original') return { feed, frame: null };

  const frame = place(centeredBox(viewport, crop.sw * scale, crop.sh * scale));
  return {
    feed,
    frame: {
      ...frame,
      right: screen.width - (frame.left + frame.width),
      bottom: screen.height - (frame.top + frame.height),
      vpW: screen.width,
      vpH: screen.height,
    },
  };
}

/**
 * Where the capture frame sits on screen. Shared by the framing guide and the video recorder so
 * a clip shows exactly what was inside the guide. Returns null for the uncropped 'original' format.
 */
export function computeFrameGeometry(
  viewport: Size,
  video: Size,
  aspectRatio: AspectRatio,
  customDimensions?: CustomDimensions
): FrameGeometry | null {
  return computeViewfinderLayout(viewport, video, aspectRatio, customDimensions)?.frame ?? null;
}
