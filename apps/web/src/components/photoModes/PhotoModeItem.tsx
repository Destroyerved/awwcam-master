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
      className={`flex w-full cursor-pointer items-center justify-between rounded-2xl p-2 text-left outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-accent ${
 isSelected ? 'bg-gray-800' : 'hover:bg-gray-800/50'
 }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <PhotoModePreview modeId={mode.id} size="sm" />

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={`text-sm font-bold truncate ${
 isSelected ? 'text-foreground' : 'text-gray-300'
 }`}
            >
              {mode.name}
            </span>
          </div>

          <p className="text-[13px] text-gray-400 leading-snug">
            {mode.description}
          </p>
        </div>
      </div>

      {/* Hardware-style active indicator */}
      <div className="shrink-0 flex items-center justify-center pl-2">
        {isSelected ? (
          <span
            data-testid={`photo-mode-active-${mode.id}`}
            className="w-2 h-2 rounded-full bg-accent"
          />
        ) : (
          <span className="w-1.5 h-1.5 rounded-full bg-neutral-800" />
        )}
      </div>
    </button>
  );
};
