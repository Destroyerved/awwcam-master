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
      className={`group px-2.5 py-1.5 min-h-[38px] flex items-center gap-2 font-mono text-[10px] sm:text-xs tracking-hud uppercase border transition-all cursor-pointer shadow-sm outline-none ${
        isPhotoModeSidebarOpen
          ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold'
          : isModeActive
          ? 'bg-black/90 border-[#E8492A]/70 text-[#F5F5F0] hover:border-[#E8492A] hover:bg-gray-900'
          : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900'
      } ${className}`}
    >
      {/* Icon */}
      <span className="flex items-center justify-center">
        <svg
          viewBox="0 0 16 16"
          className={`w-3.5 h-3.5 fill-none stroke-current stroke-2 transition-colors ${
            isModeActive ? 'text-[#E8492A]' : 'text-gray-400 group-hover:text-white'
          }`}
          aria-hidden="true"
        >
          <rect x="2" y="2" width="12" height="12" rx="1" />
          <circle cx="8" cy="8" r="2.5" />
          <line x1="8" y1="2" x2="8" y2="4" />
          <line x1="8" y1="12" x2="8" y2="14" />
          <line x1="2" y1="8" x2="4" y2="8" />
          <line x1="12" y1="8" x2="14" y2="8" />
        </svg>
      </span>

      <span className="font-bold">PHOTO MODE</span>

      {/* Tiny active indicator when a mode is selected */}
      {isModeActive && (
        <span
          data-testid="trigger-active-indicator"
          className="ml-1 px-1.5 py-0.2 bg-[#E8492A] text-white font-black text-[9px] tracking-widest uppercase rounded-xs"
        >
          {mode.shortLabel || mode.name}
        </span>
      )}
    </button>
  );
};
