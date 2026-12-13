import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';

export interface PhotoModeStatusProps {
  className?: string;
  onClick?: () => void;
}

export const PhotoModeStatus: FC<PhotoModeStatusProps> = ({ className = '', onClick }) => {
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  if (!activePhotoModeId || activePhotoModeId === 'none') {
    return null;
  }

  const mode = getPhotoModeById(activePhotoModeId);

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="active-mode-indicator"
      aria-label={`Active Photo Mode: ${mode.name}`}
      className={`px-2.5 py-1 bg-black/80 border border-[#E8492A]/50 hover:border-[#E8492A] text-[#F5F5F0] font-mono text-[9px] sm:text-[10px] tracking-hud uppercase flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-pulse" />
      <span className="text-gray-400">MODE ·</span>
      <span className="font-bold text-[#F5F5F0]">{mode.shortLabel || mode.name}</span>
    </button>
  );
};
