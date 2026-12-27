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
      className={`px-2.5 py-1 bg-black/80 border border-accent/50 hover:border-accent text-foreground text-[13px] sm:text-[13px] flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ${className} rounded-xl`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
      <span className="text-gray-400">Mode ·</span>
      <span className="font-bold text-foreground">{mode.shortLabel || mode.name}</span>
    </button>
  );
};
