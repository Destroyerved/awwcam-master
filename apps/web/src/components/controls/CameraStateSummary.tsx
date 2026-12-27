import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getFilterById } from '../../filters/registry';
import { getPaletteById } from '../../filters/tints/registry';
import { getPhotoModeById } from '../../photoModes';

export interface CameraStateSummaryProps {
  className?: string;
  onClick?: () => void;
}

export const CameraStateSummary: FC<CameraStateSummaryProps> = ({
  className = '',
  onClick,
}) => {
  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const activePaletteId = useFilterStore((state) => state.activePaletteId);
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  const filter = getFilterById(activeFilterId);
  const palette = getPaletteById(activePaletteId);
  const mode = getPhotoModeById(activePhotoModeId);
  const isModeActive = activePhotoModeId && activePhotoModeId !== 'none';

  return (
    <div
      data-testid="camera-state-summary"
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-1 bg-black/75 border border-gray-800 text-[13px] sm:text-[13px] select-none ${className} rounded-xl`}
    >
      <div className="flex items-center gap-1">
        <span className="text-gray-400">Look:</span>
        <span className="text-foreground font-bold">{filter.label}</span>
      </div>

      <span className="text-gray-700">·</span>

      <div className="flex items-center gap-1">
        <span className="text-gray-400">Palette:</span>
        <span className="text-foreground font-bold">{palette.label}</span>
      </div>

      {isModeActive && (
        <>
          <span className="text-gray-700">·</span>
          <div className="flex items-center gap-1 text-accent">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="font-bold">{mode.shortLabel || mode.name}</span>
          </div>
        </>
      )}
    </div>
  );
};
