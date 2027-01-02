import { type FC, useMemo } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { getFormatPreset } from '../../capture/formatPresets';
import { useSettingsStore } from '../../stores/settingsStore';
import { getCameraPaper } from '../../frames/cameraPaper';
import { useFrameOfPhoto } from '../../frames/frameOfPhoto';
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
  const frameId = useFrameOfPhoto().frameId;
  const isPhoto = useSettingsStore((state) => state.captureMode === 'photo');
  const isOnPaper = isPhoto && Boolean(getCameraPaper(frameId));

  // Format label badge text
  const preset = getFormatPreset(aspectRatio);
  const badgeLabel = useMemo(() => {
    if (aspectRatio === 'original') return 'Original feed';
    if (aspectRatio === 'custom') {
      const num = customDimensions ? customDimensions.width / customDimensions.height : 1.78;
      return `Custom ${num.toFixed(2)}:1`;
    }
    if (preset) {
      return `${preset.ratio} ${preset.name}`;
    }
    return String(aspectRatio);
  }, [aspectRatio, preset, customDimensions]);

  if (!frameGeometry) {
    return null;
  }

  const { left, top, width, height } = frameGeometry;

  return (
    <div
      className={`absolute inset-0 pointer-events-none select-none overflow-hidden z-10 transition-all duration-200 ${className}`}
      data-testid="live-framing-guide"
      aria-hidden="true"
    >
      {/* The picture, with soft corners; its huge shadow covers what will not be in the photo */}
      <div
        className={`absolute overflow-hidden shadow-[0_0_0_100vmax_theme(colors.background)] transition-all duration-200 ${
          isOnPaper ? 'rounded-none' : 'rounded-[28px]'
        }`}
        style={{ left, top, width, height }}
      >
        <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white max-sm:sr-only">
          {badgeLabel}
        </span>

        {/* Date imprint preview, where it lands on the photo */}
        <CameraDateStamp width={width} height={height} />
      </div>

      {/* ── LIVE FRAME OVERLAY & VIEWFINDER COMPOSITION GUIDES ── */}
      <LiveFrameOverlay frameBounds={frameGeometry} />
      <ViewfinderGuidesOverlay frameBounds={frameGeometry} />
    </div>
  );
};
