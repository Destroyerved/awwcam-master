import { type FC, useMemo, useEffect, useState } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore } from '../../stores/cameraStore';
import { computeCropRect } from '../../capture/captureUtils';
import { getFormatPreset } from '../../capture/formatPresets';
import { LiveFrameOverlay } from './LiveFrameOverlay';
import { ViewfinderGuidesOverlay } from './ViewfinderGuidesOverlay';

export interface FramingGuideProps {
  className?: string;
  videoElement?: HTMLVideoElement | null;
}

export const FramingGuide: FC<FramingGuideProps> = ({ className = '', videoElement }) => {
  const { aspectRatio, customDimensions } = useCaptureStore();
  const { trackResolution } = useCameraStore();

  const [windowDimensions, setWindowDimensions] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1920,
    height: typeof window !== 'undefined' ? window.innerHeight : 1080,
  });

  useEffect(() => {
    const handleResize = () => {
      setWindowDimensions({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  // Compute video dimensions (from element, trackResolution, or fallback 1920x1080)
  const videoDims = useMemo(() => {
    if (videoElement && videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
      return { width: videoElement.videoWidth, height: videoElement.videoHeight };
    }
    if (trackResolution && trackResolution.width > 0 && trackResolution.height > 0) {
      return trackResolution;
    }
    return { width: 1920, height: 1080 };
  }, [videoElement, trackResolution]);

  // Compute framing box in screen coordinates
  const frameGeometry = useMemo(() => {
    const vpW = windowDimensions.width;
    const vpH = windowDimensions.height;
    if (vpW <= 0 || vpH <= 0) return null;

    if (aspectRatio === 'original') {
      return null; // Full uncropped feed
    }

    const videoAR = videoDims.width / videoDims.height;
    const vpAR = vpW / vpH;

    // Viewport scaling with object-cover:
    let displayedW: number;
    let displayedH: number;

    if (vpAR > videoAR) {
      // Viewport is wider than video: fit width, crop height
      displayedW = vpW;
      displayedH = vpW / videoAR;
    } else {
      // Viewport is taller than video: fit height, crop width
      displayedH = vpH;
      displayedW = vpH * videoAR;
    }

    // Crop in video coordinates
    const crop = computeCropRect(videoDims.width, videoDims.height, aspectRatio, customDimensions);
    if (crop.sw <= 0 || crop.sh <= 0) return null;

    const normW = crop.sw / videoDims.width;
    const normH = crop.sh / videoDims.height;

    // Map to screen pixels
    const screenCropW = Math.round(normW * displayedW);
    const screenCropH = Math.round(normH * displayedH);

    // Clamp to viewport
    const clampedW = Math.min(vpW, screenCropW);
    const clampedH = Math.min(vpH, screenCropH);

    const left = Math.max(0, Math.round((vpW - clampedW) / 2));
    const top = Math.max(0, Math.round((vpH - clampedH) / 2));
    const right = vpW - (left + clampedW);
    const bottom = vpH - (top + clampedH);

    return {
      left,
      top,
      width: clampedW,
      height: clampedH,
      right,
      bottom,
      vpW,
      vpH,
    };
  }, [windowDimensions, videoDims, aspectRatio, customDimensions]);

  // Format label badge text
  const preset = getFormatPreset(aspectRatio);
  const badgeLabel = useMemo(() => {
    if (aspectRatio === 'original') return 'ORIGINAL FEED';
    if (aspectRatio === 'custom') {
      const num = customDimensions ? customDimensions.width / customDimensions.height : 1.78;
      return `CUSTOM ${num.toFixed(2)}:1`;
    }
    if (preset) {
      return `${preset.ratio} ${preset.name.toUpperCase()}`;
    }
    return String(aspectRatio).toUpperCase();
  }, [aspectRatio, preset, customDimensions]);

  if (!frameGeometry) {
    return null;
  }

  const { left, top, width, height, right, bottom } = frameGeometry;

  return (
    <div
      className={`absolute inset-0 pointer-events-none select-none overflow-hidden z-10 transition-all duration-200 ${className}`}
      data-testid="live-framing-guide"
      aria-hidden="true"
    >
      {/* ── MATTE MASKS (Letterbox / Pillarbox dark shading) ── */}
      {top > 0 && (
        <div
          className="absolute left-0 right-0 top-0 bg-black/75 backdrop-blur-[1px] transition-all duration-200"
          style={{ height: `${top}px` }}
        />
      )}
      {bottom > 0 && (
        <div
          className="absolute left-0 right-0 bottom-0 bg-black/75 backdrop-blur-[1px] transition-all duration-200"
          style={{ height: `${bottom}px` }}
        />
      )}
      {left > 0 && (
        <div
          className="absolute left-0 bg-black/75 backdrop-blur-[1px] transition-all duration-200"
          style={{ top: `${top}px`, height: `${height}px`, width: `${left}px` }}
        />
      )}
      {right > 0 && (
        <div
          className="absolute right-0 bg-black/75 backdrop-blur-[1px] transition-all duration-200"
          style={{ top: `${top}px`, height: `${height}px`, width: `${right}px` }}
        />
      )}

      {/* ── ACTIVE FRAMING BOUNDARY BOX ── */}
      <div
        className="absolute border border-white/30 transition-all duration-200"
        style={{
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        }}
      >
        {/* Corner Reticle Markers */}
        <div className="absolute -top-[1px] -left-[1px] w-3 h-3 border-t-2 border-l-2 border-amber-400" />
        <div className="absolute -top-[1px] -right-[1px] w-3 h-3 border-t-2 border-r-2 border-amber-400" />
        <div className="absolute -bottom-[1px] -left-[1px] w-3 h-3 border-b-2 border-l-2 border-amber-400" />
        <div className="absolute -bottom-[1px] -right-[1px] w-3 h-3 border-b-2 border-r-2 border-amber-400" />

        {/* Center Crosshair Marker */}
        <div className="absolute inset-0 flex items-center justify-center opacity-30 pointer-events-none">
          <div className="w-2.5 h-[1px] bg-white" />
          <div className="h-2.5 w-[1px] bg-white absolute" />
        </div>

        {/* Subtle Framing Badge (pushed below the top HUD bar when the frame starts under it) */}
        <div
          className="absolute left-2 bg-black/60 backdrop-blur-md px-1.5 py-0.5 rounded border border-white/10 font-mono text-[8px] font-bold text-amber-300 tracking-wider"
          style={{ top: `max(0.5rem, calc(4rem + env(safe-area-inset-top) - ${top}px))` }}
        >
          {badgeLabel}
        </div>
      </div>

      {/* ── LIVE FRAME OVERLAY & VIEWFINDER COMPOSITION GUIDES ── */}
      <LiveFrameOverlay frameBounds={frameGeometry} />
      <ViewfinderGuidesOverlay frameBounds={frameGeometry} />
    </div>
  );
};
