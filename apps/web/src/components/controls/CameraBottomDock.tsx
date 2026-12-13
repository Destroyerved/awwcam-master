import { type FC, type RefObject } from 'react';
import { ShutterButton } from './ShutterButton';
import { RecordButton } from './RecordButton';
import type { CameraViewHandle } from '../camera/CameraView';
import { useCaptureStore } from '../../stores/captureStore';
import { useGalleryStore } from '../../stores/galleryStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useUIStore } from '../../stores/uiStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { useLatestThumbnail } from '../../hooks/useLatestThumbnail';

export interface CameraBottomDockProps {
  videoRef: RefObject<CameraViewHandle>;
  onToggleFacing?: () => void | Promise<void>;
  className?: string;
}

/**
 * Bottom Shooting Dock.
 *
 * Dedicated strictly to shooting-related controls:
 * 1. Gallery shortcut (recent capture thumbnail / darkroom drawer toggle)
 * 2. Timer cycle (0s / 3s / 10s)
 * 3. Flash mode (off / auto / on, or steady video LED torch in video mode)
 * 4. Large central shutter or record button
 * 5. Format Selector toggle with visual frame previews
 * 6. Camera lens switching (environment / user)
 *
 * Never contains Digicam logos, Filter presets, or Photo Mode options.
 */
export const CameraBottomDock: FC<CameraBottomDockProps> = ({
  videoRef,
  onToggleFacing,
  className = '',
}) => {
  const {
    aspectRatio,
    timerMode,
    setTimerMode,
    flashMode,
    cycleFlashMode,
  } = useCaptureStore();
  const { photoMetadataList } = useGalleryStore();
  const latestFallbackThumb = useLatestThumbnail();
  const { facingMode, toggleFacingMode, capabilities, torchOn, setTorchOn } = useCameraStore();
  const { togglePanel, toggleSidebar, hudVisible } = useUIStore();
  const captureMode = useSettingsStore((state) => state.captureMode);
  const recording = useRecordingStore((state) => state.status !== 'idle');

  const latestPhoto = photoMetadataList.length > 0 ? photoMetadataList[0] : null;
  const thumbSrc = latestPhoto?.thumbnailUrl || latestFallbackThumb?.url || null;

  const handleToggleRatio = () => {
    togglePanel('aspect_ratio');
  };

  const handleCycleTimer = () => {
    if (timerMode === 0) setTimerMode(3);
    else if (timerMode === 3) setTimerMode(10);
    else setTimerMode(0);
  };

  const handleFlipLens = () => {
    if (onToggleFacing) {
      onToggleFacing();
    } else {
      toggleFacingMode();
    }
  };

  const handleFlashOrTorch = () => {
    if (captureMode === 'video') {
      if (capabilities.torch) setTorchOn(!torchOn);
    } else {
      cycleFlashMode();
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
      <div className="flex items-center gap-1.5 sm:gap-3 md:gap-4 px-2.5 sm:px-5 md:px-6 py-1.5 sm:py-2.5 bg-black/65 backdrop-blur-2xl border border-white/10 rounded-full shadow-[0_12px_40px_rgba(0,0,0,0.7)]">
        {/* ── 1. GALLERY SHORTCUT ── */}
        <button
          type="button"
          onClick={() => toggleSidebar('gallery')}
          data-testid="dock-thumbnail-btn"
          aria-label="View recent photo or open gallery drawer"
          className="relative w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 min-h-[36px] min-w-[36px] rounded-full overflow-hidden border border-white/20 bg-gray-900/80 hover:border-white/40 transition-all duration-150 cursor-pointer flex items-center justify-center shrink-0 group shadow-md"
        >
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt="Recent capture"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
            />
          ) : (
            <svg
              className="w-4 h-4 sm:w-5 sm:h-5 text-gray-400 group-hover:text-white transition-colors"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          )}
        </button>

        {/* ── 2. TIMER CONTROL ── */}
        <button
          type="button"
          onClick={handleCycleTimer}
          disabled={recording || captureMode === 'video'}
          data-testid="dock-timer-btn"
          aria-label={`Timer: ${timerMode > 0 ? `${timerMode}s` : 'OFF'}. Click to cycle.`}
          className={`w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 min-h-[36px] min-w-[36px] rounded-full border transition-all duration-150 cursor-pointer flex flex-col items-center justify-center shrink-0 shadow-md font-mono disabled:opacity-35 ${
            timerMode > 0
              ? 'bg-[#E8492A]/20 border-[#E8492A] text-amber-300'
              : 'border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-gray-300 hover:text-white'
          }`}
        >
          <svg className="w-3.5 h-3.5 mb-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2 2" strokeLinecap="round" />
            <path d="M10 2h4M12 2v3" strokeLinecap="round" />
          </svg>
          <span className="text-[7px] sm:text-[8px] font-bold tracking-wider leading-none">
            {timerMode > 0 ? `${timerMode}s` : 'OFF'}
          </span>
        </button>

        {/* ── 3. FLASH / TORCH CONTROL ── */}
        <button
          type="button"
          onClick={handleFlashOrTorch}
          disabled={captureMode === 'video' && !capabilities.torch}
          data-testid="dock-flash-btn"
          aria-label={
            captureMode === 'video'
              ? capabilities.torch
                ? `Video light: ${torchOn ? 'ON' : 'OFF'}`
                : 'Video light unavailable'
              : `Flash: ${flashMode.toUpperCase()}. Click to cycle.`
          }
          className={`w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 min-h-[36px] min-w-[36px] rounded-full border transition-all duration-150 cursor-pointer flex flex-col items-center justify-center shrink-0 shadow-md font-mono disabled:opacity-35 ${
            (captureMode === 'video' ? torchOn : flashMode === 'on')
              ? 'bg-[#E8492A] text-white border-[#E8492A]'
              : flashMode === 'auto' && captureMode === 'photo'
              ? 'bg-black/50 text-amber-300 border-amber-400/40 hover:bg-black/80'
              : 'border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-gray-400 hover:text-gray-200'
          }`}
        >
          <svg className="w-3.5 h-3.5 mb-0.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 2v11h3v9l7-12h-4l4-8z" />
          </svg>
          <span className="text-[7px] sm:text-[8px] font-bold tracking-wider uppercase leading-none">
            {captureMode === 'video' ? (torchOn ? 'ON' : 'OFF') : flashMode}
          </span>
        </button>

        {/* ── 4. LARGE CENTRAL SHUTTER OR RECORD BUTTON ── */}
        <div className="shrink-0 flex items-center justify-center px-1 sm:px-2">
          {captureMode === 'video' ? (
            <RecordButton videoRef={videoRef} />
          ) : (
            <ShutterButton videoRef={videoRef} />
          )}
        </div>

        {/* ── 5. ASPECT RATIO SELECTOR ── */}
        <button
          type="button"
          onClick={handleToggleRatio}
          disabled={recording}
          data-testid="toggle-ratio-btn"
          aria-label={`Aspect ratio: ${aspectRatio}. Click to open format selector.`}
          className="w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 min-h-[38px] min-w-[38px] rounded-full border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-[#F5F5F0] transition-all duration-150 cursor-pointer flex flex-col items-center justify-center shrink-0 shadow-md font-mono disabled:opacity-35"
        >
          <span className="text-[8px] sm:text-[9.5px] md:text-[10px] font-bold tracking-wider leading-none">
            {aspectRatio}
          </span>
          <span className="text-[6px] sm:text-[6.5px] text-gray-400 uppercase tracking-widest mt-0.5">
            FORMAT
          </span>
        </button>

        {/* ── 6. CAMERA SWITCHING CONTROL ── */}
        <button
          type="button"
          onClick={handleFlipLens}
          disabled={recording}
          data-testid="dock-lens-flip-btn"
          aria-label={`Switch camera facing. Currently ${facingMode}`}
          className="w-9 h-9 sm:w-10 sm:h-10 md:w-11 md:h-11 min-h-[36px] min-w-[36px] rounded-full border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/30 text-gray-200 hover:text-white transition-all duration-150 cursor-pointer flex items-center justify-center shrink-0 shadow-md group active:rotate-180 disabled:opacity-35"
          style={{ transitionProperty: 'transform, background-color, border-color' }}
        >
          <svg className="w-4 h-4 sm:w-4.5 sm:h-4.5 group-hover:rotate-45 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 16v4h-4M4 8V4h4" />
            <path d="M4 16c1.5 2.5 4.5 4 8 4 4.5 0 8-3.5 8-8M20 8c-1.5-2.5-4.5-4-8-4-4.5 0-8 3.5-8 8" />
          </svg>
        </button>
      </div>
    </div>
  );
};
