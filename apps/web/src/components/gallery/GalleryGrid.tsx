import type { FC } from 'react';
import { PhotoMetadata } from '../../types/gallery';
import { GalleryThumbnail } from './GalleryThumbnail';

export interface GalleryGridProps {
  photos: PhotoMetadata[];
  onSelectPhoto: (
    photoId: string,
    rect?: { top: number; left: number; width: number; height: number }
  ) => void;
  onToggleFavorite?: (photoId: string) => void;
  className?: string;
}

export const GalleryGrid: FC<GalleryGridProps> = ({
  photos,
  onSelectPhoto,
  onToggleFavorite,
  className = '',
}) => {
  return (
    <div
      data-testid="gallery-grid"
      className={`w-full h-full overflow-y-auto overflow-x-hidden px-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-1 sm:px-5 ${className}`}
    >
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 mx-auto max-w-7xl gap-2 sm:gap-3">
        {photos.map((photo) => (
          <GalleryThumbnail
            key={photo.id}
            photo={photo}
            onClick={onSelectPhoto}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </div>
  );
};
