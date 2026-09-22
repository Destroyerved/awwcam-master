import { type FC, useEffect, useCallback } from 'react';
import { PHOTO_MODE_REGISTRY } from '../../photoModes/registry';
import { useFilterStore } from '../../stores/filterStore';
import { PhotoModeItem } from './PhotoModeItem';

export interface PhotoModeListProps {
  className?: string;
  onSelectMode?: (modeId: string) => void;
}

export const PhotoModeList: FC<PhotoModeListProps> = ({
  className = '',
  onSelectMode,
}) => {
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);
  const setActivePhotoModeId = useFilterStore((state) => state.setActivePhotoModeId);

  const handleSelectMode = useCallback((modeId: string) => {
    setActivePhotoModeId(modeId);
    onSelectMode?.(modeId);
  }, [setActivePhotoModeId, onSelectMode]);

  // Keyboard navigation up/down through modes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const currentIdx = PHOTO_MODE_REGISTRY.findIndex(
          (m) => m.id === activePhotoModeId
        );
        if (e.key === 'ArrowDown' && currentIdx < PHOTO_MODE_REGISTRY.length - 1) {
          e.preventDefault();
          handleSelectMode(PHOTO_MODE_REGISTRY[currentIdx + 1].id);
        } else if (e.key === 'ArrowUp' && currentIdx > 0) {
          e.preventDefault();
          handleSelectMode(PHOTO_MODE_REGISTRY[currentIdx - 1].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePhotoModeId, handleSelectMode]);

  return (
    <div
      role="radiogroup"
      aria-label="Photo Modes List"
      data-testid="photo-mode-list"
      className={`flex flex-col gap-1.5 ${className}`}
    >
      {PHOTO_MODE_REGISTRY.map((mode) => {
        const isSelected = (activePhotoModeId || 'none') === mode.id;
        return (
          <PhotoModeItem
            key={mode.id}
            mode={mode}
            isSelected={isSelected}
            onSelect={handleSelectMode}
          />
        );
      })}
    </div>
  );
};
