import { type FC, type RefObject } from 'react';
import { ShutterButton } from './ShutterButton';
import { RecordButton } from './RecordButton';
import type { CameraViewHandle } from '../camera/CameraView';
import { useLatestThumbnail } from '../../hooks/useLatestThumbnail';
import { useCameraStore } from '../../stores/cameraStore';
import { useUIStore } from '../../stores/uiStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';

export interface CameraBottomDockProps {
  videoRef: RefObject<CameraViewHandle>;
  onToggleFacing?: () => void | Promise<void>;
  className?: string;
}

/**
 * The shooting row, laid out like a phone camera: last photo on the left (opens the gallery),
 * the shutter (or record button in video mode) in the middle, front/back switch on the right.
 */
export const CameraBottomDock: FC<CameraBottomDockProps> = ({ videoRef, onToggleFacing, className = '' }) => {
  const latestThumb = useLatestThumbnail();
  const { facingMode, toggleFacingMode } = useCameraStore();
  const togglePanel = useUIStore((state) => state.togglePanel);
  const captureMode = useSettingsStore((state) => state.captureMode);
  const recording = useRecordingStore((state) => state.status !== 'idle');

  const handleFlipLens = () => {
    if (onToggleFacing) void onToggleFacing();
    else toggleFacingMode();
  };

  return (
    <div
      data-testid="camera-bottom-dock"
      className={`flex w-full max-w-sm items-center justify-between px-8 select-none ${className}`}
    >
      <button
        type="button"
        onClick={() => togglePanel('gallery')}
        disabled={recording}
        data-testid="dock-thumbnail-btn"
        aria-label="Open gallery"
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-white/80 bg-neutral-900/80 shadow-lg transition-opacity disabled:opacity-30"
      >
        {latestThumb ? (
          <img
            key={latestThumb.id}
            src={latestThumb.url}
            alt="Last photo"
            className="h-full w-full object-cover animate-[thumb-in_260ms_ease-out]"
          />
        ) : (
          <svg className="h-5 w-5 text-white/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        )}
      </button>

      {captureMode === 'video' ? <RecordButton videoRef={videoRef} /> : <ShutterButton videoRef={videoRef} />}

      <button
        type="button"
        onClick={handleFlipLens}
        data-testid="dock-lens-flip-btn"
        aria-label={`Switch camera. Currently ${facingMode === 'user' ? 'front' : 'back'}`}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform duration-300 hover:bg-black/60 active:rotate-180"
      >
        <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M20 16v4h-4M4 8V4h4" />
          <path d="M4 16c1.5 2.5 4.5 4 8 4 4.5 0 8-3.5 8-8M20 8c-1.5-2.5-4.5-4-8-4-4.5 0-8 3.5-8 8" />
        </svg>
      </button>
    </div>
  );
};
