import { type FC, type RefObject } from 'react';
import { ShutterButton } from './ShutterButton';
import type { CameraViewHandle } from '../camera/CameraView';
import { useCaptureStore } from '../../stores/captureStore';
import { useGalleryStore } from '../../stores/galleryStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useUIStore } from '../../stores/uiStore';
import { AspectRatio } from '../../types/capture';

export interface CameraBottomDockProps {
  videoRef: RefObject<CameraViewHandle>;
  onToggleFacing?: () => void | Promise<void>;
  className?: string;
}

const SUPPORTED_RATIOS: AspectRatio[] = ['4:3', '16:9', '1:1', '3:2'];

export const CameraBottomDock: FC<CameraBottomDockProps> = ({
  videoRef,
  onToggleFacing,
  className = '',
}) => {
  const { aspectRatio, setAspectRatio } = useCaptureStore();
  const { photoMetadataList } = useGalleryStore();
  const { facingMode, toggleFacingMode } = useCameraStore();
  const { togglePanel, hudVisible } = useUIStore();

  const latestPhoto = photoMetadataList.length > 0 ? photoMetadataList[0] : null;

  const handleCycleRatio = () => {
    const currentIndex = SUPPORTED_RATIOS.indexOf(aspectRatio);
    const nextRatio = SUPPORTED_RATIOS[(currentIndex + 1) % SUPPORTED_RATIOS.length];
    setAspectRatio(nextRatio);
    togglePanel('aspect_ratio');
  };

  const handleFlipLens = () => {
    if (onToggleFacing) {
      onToggleFacing();
    } else {
      toggleFacingMode();
    }
  };

  return (
    <div
      data-testid="camera-bottom-dock"
      className={`fixed bottom-3 sm:bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 z-30 pointer-events-auto select-none transition-opacity duration-200 pb-[max(0px,env(safe-area-inset-bottom))] ${className}`}
      style={{
        opacity: hudVisible ? 1 : 0.15,
      }}
    >
      <div className="flex items-center gap-3 sm:gap-6 md:gap-7 px-3.5 sm:px-6 md:px-7 py-2 sm:py-2.5 bg-black/60 backdrop-blur-2xl border border-white/10 rounded-full shadow-[0_12px_40px_rgba(0,0,0,0.7)]">
        {/* ── 1. RECENT CAPTURE THUMBNAIL ── */}
        <button
          type="button"
          onClick={() => togglePanel('gallery')}
          data-testid="dock-thumbnail-btn"
          aria-label="View recent photo or open gallery"
          className="relative w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 min-h-[38px] min-w-[38px] rounded-full overflow-hidden border border-white/20 bg-gray-900/80 hover:border-white/40 transition-all duration-150 cursor-pointer flex items-center justify-center shrink-0 group shadow-md"
        >
          {latestPhoto?.thumbnailUrl ? (
            <img
              src={latestPhoto.thumbnailUrl}
              alt="Recent capture"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
            />
          ) : (
            <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-gray-400 group-hover:text-white transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          )}
        </button>

        {/* ── 2. LARGE CENTRAL SHUTTER BUTTON ── */}
        <div className="shrink-0 flex items-center justify-center px-0.5 sm:px-1">
          <ShutterButton videoRef={videoRef} />
        </div>

        {/* ── 3. CAMERA SWITCHING CONTROL ── */}
        <button
          type="button"
          onClick={handleFlipLens}
          data-testid="dock-lens-flip-btn"
          aria-label={`Switch camera facing. Currently ${facingMode}`}
          className="w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 min-h-[38px] min-w-[38px] rounded-full border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-gray-200 hover:text-white transition-all duration-150 cursor-pointer flex items-center justify-center shrink-0 shadow-md group active:rotate-180"
          style={{ transitionProperty: 'transform, background-color, border-color' }}
        >
          <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 group-hover:rotate-45 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 16v4h-4M4 8V4h4" />
            <path d="M4 16c1.5 2.5 4.5 4 8 4 4.5 0 8-3.5 8-8M20 8c-1.5-2.5-4.5-4-8-4-4.5 0-8 3.5-8 8" />
          </svg>
        </button>

        {/* ── 4. ASPECT RATIO SELECTOR ── */}
        <button
          type="button"
          onClick={handleCycleRatio}
          data-testid="toggle-ratio-btn"
          aria-label={`Aspect ratio: ${aspectRatio}. Click to cycle.`}
          className="w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 min-h-[38px] min-w-[38px] rounded-full border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-[#F5F5F0] transition-all duration-150 cursor-pointer flex flex-col items-center justify-center shrink-0 shadow-md font-mono"
        >
          <span className="text-[9px] sm:text-[10px] md:text-[11px] font-bold tracking-wider leading-none">
            {aspectRatio}
          </span>
          <span className="text-[6.5px] sm:text-[7px] text-gray-400 uppercase tracking-widest mt-0.5">
            RATIO
          </span>
        </button>
      </div>
    </div>
  );
};
