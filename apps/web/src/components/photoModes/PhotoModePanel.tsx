import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';
import { PhotoModeCarousel } from './PhotoModeCarousel';
import { PhotoModeControls } from './PhotoModeControls';

export interface PhotoModePanelProps {
  className?: string;
  onClose?: () => void;
}

export const PhotoModePanel: FC<PhotoModePanelProps> = ({
  className = '',
  onClose,
}) => {
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);
  const currentMode = getPhotoModeById(activePhotoModeId);
  const isNone = currentMode.id === 'none';

  return (
    <div
      data-testid="photo-mode-panel"
      role="region"
      aria-label="Photo Mode Drawer"
      className={`relative w-full max-w-xl mx-auto flex flex-col items-center bg-gray-950/90 backdrop-blur-md border border-gray-800 shadow-scrim p-2 transition-all duration-200 ease-out select-none ${className}`}
    >
      {/* Drawer Instrument Header */}
      <div className="w-full flex items-center justify-between pb-1.5 mb-1.5 border-b border-gray-800/80 px-1">
        <div className="flex items-center space-x-2">
          <span className="hud-label text-[10px] sm:text-[11px] font-bold tracking-hud uppercase text-gray-400">
            MODE
          </span>
          <span className="text-gray-600 text-[10px]">//</span>
          <span className="text-[10px] font-mono tracking-wide text-gray-200 uppercase flex items-center space-x-1">
            <span>{currentMode.shortLabel || currentMode.name || currentMode.label}</span>
            {!isNone && (
              <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block animate-pulse ml-1" />
            )}
          </span>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            data-testid="close-photo-mode-drawer-btn"
            aria-label="Close photo mode drawer"
            className="text-[10px] font-mono text-gray-400 hover:text-white px-1.5 py-0.5 border border-transparent hover:border-gray-700 transition-colors"
          >
            ✕
          </button>
        )}
      </div>

      {/* Photo Modes Carousel Strip */}
      <PhotoModeCarousel />

      {/* Mode-Specific Contextual Controls (Only visible when active mode != none) */}
      {!isNone && (
        <div className="w-full mt-2 pt-1 border-t border-gray-800/60 transition-all duration-200 ease-out">
          <PhotoModeControls />
        </div>
      )}
    </div>
  );
};
