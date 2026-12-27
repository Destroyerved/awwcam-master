import { type FC, useMemo } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { getFormatPreset } from '../../capture/formatPresets';
import { useViewfinderLayout } from '../../hooks/useViewfinderLayout';
import { LiveFrameOverlay } from './LiveFrameOverlay';
import { ViewfinderGuidesOverlay } from './ViewfinderGuidesOverlay';
import { CameraDateStamp } from './CameraDateStamp';

export interface FramingGuideProps {
  className?: string;
  videoElement?: HTMLVideoElement | null;
}

export const FramingGuide: FC<FramingGuideProps> = ({ className = '', videoElement }) => {
  const { aspectRatio, customDimensions } = useCaptureStore();
  const frameGeometry = useViewfinderLayout(videoElement)?.frame;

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

        {/* Date imprint preview, where it lands on the photo */}
        <CameraDateStamp placement="frame" />
      </div>

      {/* ── LIVE FRAME OVERLAY & VIEWFINDER COMPOSITION GUIDES ── */}
      <LiveFrameOverlay frameBounds={frameGeometry} />
      <ViewfinderGuidesOverlay frameBounds={frameGeometry} />
    </div>
  );
};
