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
 * edges looks the same in every format and hides part of what will be saved.
 */
export function computeViewfinderLayout(
  viewport: Size,
  video: Size,
  aspectRatio: AspectRatio,
  customDimensions?: CustomDimensions
): ViewfinderLayout | null {
  if (viewport.width <= 0 || viewport.height <= 0 || video.width <= 0 || video.height <= 0) return null;

  const crop = computeCropRect(video.width, video.height, aspectRatio, customDimensions);
  if (crop.sw <= 0 || crop.sh <= 0) return null;

  const fillScreen = Math.max(viewport.width / video.width, viewport.height / video.height);
  const scale = Math.min(fillScreen, viewport.width / crop.sw, viewport.height / crop.sh);

  const feed = centeredBox(viewport, video.width * scale, video.height * scale);
  if (aspectRatio === 'original') return { feed, frame: null };

  const frame = centeredBox(viewport, crop.sw * scale, crop.sh * scale);
  return {
    feed,
    frame: {
      ...frame,
      right: viewport.width - (frame.left + frame.width),
      bottom: viewport.height - (frame.top + frame.height),
      vpW: viewport.width,
      vpH: viewport.height,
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
