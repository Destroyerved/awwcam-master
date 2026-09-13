import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';
import { PhotoModeCarousel } from './PhotoModeCarousel';
import { PhotoModeControls } from './PhotoModeControls';

export interface PhotoModePanelProps {
  className?: string;
  onClose?: () => void;
}

export const PhotoModePanel: FC<PhotoModePanelProps> = ({
  className = '',
  onClose,
}) => {
  const { activePhotoModeId, setActivePhotoMode } = useFilterStore();
  const currentMode = getPhotoModeById(activePhotoModeId);
  const isNone = currentMode.id === 'none';

  return (
    <div
      data-testid="photo-mode-panel"
      className={`w-full flex flex-col items-center space-y-2 select-none ${className}`}
    >
      {/* Photo Modes Carousel */}
      <PhotoModeCarousel />

      {/* Mode-Specific Contextual Controls (Only visible when active mode != none) */}
      {!isNone && <PhotoModeControls />}
    </div>
  );
};
