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
import { FlashIcon, TimerIcon } from '../icons/CameraIcons';

export interface CameraBottomDockProps {
  videoRef: RefObject<CameraViewHandle>;
  onToggleFacing?: () => void | Promise<void>;
  className?: string;
}

const ROUND_BUTTON =
  'relative flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full bg-gray-800 text-white outline-none transition-colors hover:bg-gray-700 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-35 cursor-pointer';

/** The shutter with the buttons you reach for while shooting: last photo, timer, flash, format, flip. */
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
  const { togglePanel, setActivePanel } = useUIStore();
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

  const flashOn = captureMode === 'video' ? torchOn : flashMode === 'on';
  const flashAuto = captureMode === 'photo' && flashMode === 'auto';

  return (
    <div
      data-testid="camera-bottom-dock"
      className={`grid w-full grid-cols-[1fr_auto_1fr] items-center gap-6 px-6 sm:w-auto pointer-events-auto select-none short:!flex short:w-auto short:flex-col-reverse short:!gap-3 short:px-0 ${className}`}
    >
      <div className="flex items-center justify-start gap-3 sm:justify-end">
        <button
          type="button"
          onClick={() => setActivePanel('gallery')}
          data-testid="dock-thumbnail-btn"
          aria-label="Your photos"
          className={`${ROUND_BUTTON} rounded-2xl overflow-hidden`}
        >
          {thumbSrc ? (
            <img src={thumbSrc} alt="Your last photo" className="h-full w-full object-cover" />
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={handleCycleTimer}
          disabled={recording || captureMode === 'video'}
          data-testid="dock-timer-btn"
          aria-label={`Timer: ${timerMode > 0 ? `${timerMode} seconds` : 'off'}`}
          className={`${ROUND_BUTTON} max-sm:hidden short:!hidden ${timerMode > 0 ? 'text-amber-300' : ''}`}
        >
          <TimerIcon className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold leading-none">{timerMode > 0 ? `${timerMode}s` : 'Off'}</span>
        </button>

        <button
          type="button"
          onClick={handleFlashOrTorch}
          disabled={captureMode === 'video' && !capabilities.torch}
          data-testid="dock-flash-btn"
          aria-label={
            captureMode === 'video'
              ? capabilities.torch
                ? `Video light: ${torchOn ? 'on' : 'off'}`
                : 'Video light unavailable'
              : `Flash: ${flashMode}`
          }
          className={`${ROUND_BUTTON} max-sm:hidden short:!hidden ${flashOn || flashAuto ? 'text-amber-300' : ''}`}
        >
          <FlashIcon state={flashOn ? 'on' : flashAuto ? 'auto' : 'off'} className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold capitalize leading-none">
            {captureMode === 'video' ? (torchOn ? 'On' : 'Off') : flashMode}
          </span>
        </button>
      </div>

      {captureMode === 'video' ? <RecordButton videoRef={videoRef} /> : <ShutterButton videoRef={videoRef} />}

      <div className="flex items-center justify-end gap-3 sm:justify-start">
        <button
          type="button"
          onClick={handleToggleRatio}
          disabled={recording}
          data-testid="toggle-ratio-btn"
          aria-label={`Format: ${aspectRatio}. Choose another`}
          className={`${ROUND_BUTTON} min-h-[38px] max-sm:hidden short:!hidden`}
        >
          <span className="text-[13px] font-bold leading-none">{aspectRatio === 'original' ? 'Full' : aspectRatio}</span>
          <span className="mt-1 text-[10px] leading-none text-gray-300">Format</span>
        </button>

        <button
          type="button"
          onClick={handleFlipLens}
          disabled={recording}
          data-testid="dock-lens-flip-btn"
          aria-label={`Switch camera. Now using the ${facingMode === 'user' ? 'front' : 'back'} one`}
          className={`${ROUND_BUTTON} group`}
        >
          <svg className="h-6 w-6 transition-transform duration-300 group-active:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 16v4h-4M4 8V4h4" />
            <path d="M4 16c1.5 2.5 4.5 4 8 4 4.5 0 8-3.5 8-8M20 8c-1.5-2.5-4.5-4-8-4-4.5 0-8 3.5-8 8" />
          </svg>
        </button>
      </div>
    </div>
  );
};
