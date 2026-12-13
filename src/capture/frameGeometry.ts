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

/**
 * Where the capture frame sits on screen. The camera feed fills the viewport like CSS
 * object-fit: cover, and the frame is the aspect-ratio crop of that feed, centered and clamped
 * to the viewport. Shared by the framing guide and the video recorder so a clip shows exactly
 * what was inside the guide. Returns null for the uncropped 'original' format.
 */
export function computeFrameGeometry(
  viewport: { width: number; height: number },
  video: { width: number; height: number },
  aspectRatio: AspectRatio,
  customDimensions?: CustomDimensions
): FrameGeometry | null {
  const vpW = viewport.width;
  const vpH = viewport.height;
  if (vpW <= 0 || vpH <= 0 || video.width <= 0 || video.height <= 0) return null;
  if (aspectRatio === 'original') return null;

  const videoAR = video.width / video.height;
  const vpAR = vpW / vpH;

  // Size of the whole feed on screen under object-fit: cover
  let displayedW: number;
  let displayedH: number;
  if (vpAR > videoAR) {
    displayedW = vpW;
    displayedH = vpW / videoAR;
  } else {
    displayedH = vpH;
    displayedW = vpH * videoAR;
  }

  const crop = computeCropRect(video.width, video.height, aspectRatio, customDimensions);
  if (crop.sw <= 0 || crop.sh <= 0) return null;

  const screenCropW = Math.round((crop.sw / video.width) * displayedW);
  const screenCropH = Math.round((crop.sh / video.height) * displayedH);
  const width = Math.min(vpW, screenCropW);
  const height = Math.min(vpH, screenCropH);
  const left = Math.max(0, Math.round((vpW - width) / 2));
  const top = Math.max(0, Math.round((vpH - height) / 2));

  return {
    left,
    top,
    width,
    height,
    right: vpW - (left + width),
    bottom: vpH - (top + height),
    vpW,
    vpH,
  };
}
