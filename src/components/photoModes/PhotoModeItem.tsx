import { type FC } from 'react';
import { type PhotoModeDefinition } from '../../photoModes/types';
import { PhotoModePreview } from './PhotoModePreview';

export interface PhotoModeItemProps {
  mode: PhotoModeDefinition;
  isSelected: boolean;
  onSelect: (modeId: string) => void;
}

export const PhotoModeItem: FC<PhotoModeItemProps> = ({
  mode,
  isSelected,
  onSelect,
}) => {
  return (
    <button
      type="button"
      id={`photo-mode-item-${mode.id}`}
      data-testid={`photo-mode-card-${mode.id}`}
      onClick={() => onSelect(mode.id)}
      role="radio"
      aria-checked={isSelected}
      aria-label={`${mode.name}: ${mode.description}`}
      className={`w-full py-2.5 px-2 flex items-center justify-between border-b transition-all duration-150 cursor-pointer text-left outline-none ${
        isSelected
          ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-sm'
          : 'border-white/5 bg-black/20 text-gray-400 hover:text-gray-200 hover:border-white/10 hover:bg-neutral-900/30'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <PhotoModePreview modeId={mode.id} size="sm" />

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-mono text-[11px] tracking-wider uppercase font-bold truncate ${
                isSelected ? 'text-[#F5F5F0]' : 'text-gray-300'
              }`}
            >
              {mode.name}
            </span>
            {mode.id === 'none' && (
              <span className="font-mono text-[8px] text-gray-500 tracking-widest uppercase">
                (OFF)
              </span>
            )}
          </div>

          <p className="font-mono text-[8.5px] text-gray-400 truncate leading-snug">
            {mode.description}
          </p>
        </div>
      </div>

      {/* Hardware-style active indicator */}
      <div className="shrink-0 flex items-center justify-center pl-2">
        {isSelected ? (
          <span
            data-testid={`photo-mode-active-${mode.id}`}
            className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A]"
          />
        ) : (
          <span className="w-1.5 h-1.5 rounded-full bg-neutral-800" />
        )}
      </div>
    </button>
  );
};
