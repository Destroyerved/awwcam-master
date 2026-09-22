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
      className={`w-full p-2.5 flex items-center justify-between border transition-all duration-150 cursor-pointer text-left outline-none ${
        isSelected
          ? 'bg-gray-900 border-[#F5F5F0] text-[#F5F5F0] shadow-sm'
          : 'bg-transparent border-gray-900/60 text-gray-400 hover:text-gray-200 hover:border-gray-800 hover:bg-gray-950/60'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <PhotoModePreview modeId={mode.id} size="md" />

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-xs tracking-wider uppercase ${
                isSelected ? 'font-black text-[#F5F5F0]' : 'font-medium'
              }`}
            >
              {mode.name}
            </span>
            {mode.id === 'none' && (
              <span className="font-mono text-[8px] text-gray-400 tracking-widest uppercase">
                (PASSTHROUGH)
              </span>
            )}
          </div>

          <span className="font-mono text-[9px] tracking-hud text-gray-400 uppercase truncate">
            {mode.microDescription || mode.category}
          </span>
        </div>
      </div>

      {/* Hardware-style active indicator */}
      <div className="shrink-0 flex items-center justify-center pl-2">
        <span
          className={`w-2 h-2 rounded-full transition-all ${
            isSelected
              ? 'bg-[#E8492A] scale-100 opacity-100 ring-2 ring-[#E8492A]/30'
              : 'bg-gray-800 scale-75 opacity-30'
          }`}
        />
      </div>
    </button>
  );
};
