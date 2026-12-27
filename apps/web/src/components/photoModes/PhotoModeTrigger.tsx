import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { getPhotoModeById } from '../../photoModes';

export interface PhotoModeTriggerProps {
  className?: string;
}

export const PhotoModeTrigger: FC<PhotoModeTriggerProps> = ({ className = '' }) => {
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);
  const isPhotoModeSidebarOpen = useUIStore((state) => state.isPhotoModeSidebarOpen);
  const togglePhotoModeSidebar = useUIStore((state) => state.togglePhotoModeSidebar);

  const isModeActive = activePhotoModeId && activePhotoModeId !== 'none';
  const mode = getPhotoModeById(activePhotoModeId);

  return (
    <button
      type="button"
      onClick={togglePhotoModeSidebar}
      data-testid="photo-mode-trigger"
      aria-label={`Photo Mode utility${isModeActive ? `: ${mode.name} active` : ''}`}
      aria-expanded={isPhotoModeSidebarOpen}
      className={`px-1.5 py-3 sm:px-2 sm:py-4 flex flex-col items-center justify-center text-[13px] sm:text-[13px] border transition-all cursor-pointer ${
 isPhotoModeSidebarOpen
 ? 'bg-foreground text-black border-foreground font-black'
 : isModeActive
 ? 'bg-black/90 border-accent/70 text-accent hover:border-accent hover:bg-gray-900'
 : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900'
 } ${className} rounded-xl`}
      style={{ writingMode: 'vertical-rl', textOrientation: 'mixed', transform: 'rotate(180deg)' }}
    >
      Effects
      {isModeActive && (
        <span
          data-testid="trigger-active-indicator"
          className="mt-1 px-1 py-0.5 text-xs bg-accent-deep text-white rounded"
        >
          {mode.shortLabel || mode.name}
        </span>
      )}
    </button>
  );
};
