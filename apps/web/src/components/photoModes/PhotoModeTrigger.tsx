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
      className={`px-1.5 py-3 sm:px-2 sm:py-4 flex flex-col items-center justify-center font-mono text-[9px] sm:text-[10px] tracking-hud uppercase border transition-all cursor-pointer ${
        isPhotoModeSidebarOpen
          ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-black'
          : isModeActive
          ? 'bg-black/90 border-[#E8492A]/70 text-[#E8492A] hover:border-[#E8492A] hover:bg-gray-900'
          : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900'
      } ${className}`}
      style={{ writingMode: 'vertical-rl', textOrientation: 'mixed', transform: 'rotate(180deg)' }}
    >
      PHOTO MODE
      {isModeActive && (
        <span
          data-testid="trigger-active-indicator"
          className="mt-1 px-1 py-0.5 text-[8px] bg-[#E8492A] text-white rounded font-mono"
        >
          {mode.shortLabel || mode.name}
        </span>
      )}
    </button>
  );
};
