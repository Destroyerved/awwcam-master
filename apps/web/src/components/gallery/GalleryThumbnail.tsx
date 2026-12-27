import { useState, useEffect, useRef, type FC, type MouseEvent } from 'react';
import { PhotoMetadata } from '../../types/gallery';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { lookTitle } from '../../digicams/looks';

export interface GalleryThumbnailProps {
  photo: PhotoMetadata;
  onClick: (
    photoId: string,
    rect?: { top: number; left: number; width: number; height: number }
  ) => void;
  onToggleFavorite?: (photoId: string) => void;
  className?: string;
}

export const GalleryThumbnail: FC<GalleryThumbnailProps> = ({
  photo,
  onClick,
  onToggleFavorite,
  className = '',
}) => {
  const containerRef = useRef<HTMLButtonElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isIntersecting, setIsIntersecting] = useState<boolean>(false);
  const activeUrlRef = useRef<string | null>(null);

  // Manage IntersectionObserver for viewport-based lazy loading
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsIntersecting(entry.isIntersecting);
        }
      },
      {
        root: null,
        rootMargin: '100px',
        threshold: 0.01,
      }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, []);

  // Manage Object URL creation & immediate revocation when leaving viewport
  useEffect(() => {
    const blobToDisplay = photo.thumbnailBlob || photo.fullBlob;

    if (isIntersecting && blobToDisplay) {
      if (!activeUrlRef.current) {
        try {
          const safeBlob =
            blobToDisplay instanceof Blob
              ? blobToDisplay
              : new Blob([blobToDisplay as BlobPart], {
                  type: (blobToDisplay as { type?: string })?.type || 'image/jpeg',
                });
          const url = URL.createObjectURL(safeBlob);
          activeUrlRef.current = url;
          setImageUrl(url);
        } catch {
          setImageUrl(null);
        }
      }
    } else {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
        setImageUrl(null);
      }
    }

    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
        setImageUrl(null);
      }
    };
  }, [isIntersecting, photo.thumbnailBlob, photo.fullBlob]);

  const formattedDate = new Date(photo.timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

  const handleClick = () => {
    const rect = containerRef.current?.getBoundingClientRect();
    const sourceRect = rect
      ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
      : undefined;
    onClick(photo.id, sourceRect);
  };

  const handleFavoriteClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggleFavorite?.(photo.id);
  };

  const lookName =
    photo.filterId && photo.filterId !== 'normal' && photo.filterId !== 'none'
      ? photo.filterId.replace(/_/g, ' ')
      : lookTitle(photo.digicamProfile ?? '');

  return (
    <div className={`group relative aspect-square w-full overflow-hidden rounded-2xl bg-gray-900 ${className}`}>
      <button
        ref={containerRef}
        type="button"
        onClick={handleClick}
        data-testid={`gallery-thumbnail-${photo.id}`}
        aria-label={`View photo from ${formattedDate} (${photo.width}x${photo.height}, ${photo.filterId || 'NORMAL'})`}
        className="relative block h-full w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt={`Thumbnail ${photo.id}`}
            className="h-full w-full select-none object-cover transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        )}

        {/* What it was taken with, for people with a mouse */}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-8 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
          <span className="truncate">{lookName || formattedDate}</span>
          <span>{photo.aspectRatio}</span>
        </span>

        {isCloudSyncEnabled() && photo.syncStatus !== 'SYNCED' && (
          <span
            className={`pointer-events-none absolute left-2 top-2 h-2.5 w-2.5 rounded-full ring-2 ring-black/40 ${
              photo.syncStatus === 'FAILED' ? 'bg-rose-400' : photo.syncStatus === 'UPLOADING' ? 'animate-pulse bg-sky-400' : 'bg-gray-400'
            }`}
            role="img"
            aria-label={photo.syncStatus === 'FAILED' ? 'Backup failed' : photo.syncStatus === 'UPLOADING' ? 'Backing up' : 'Not backed up yet'}
            title={`Sync Status: ${photo.syncStatus || 'LOCAL'}`}
          />
        )}
      </button>

      {onToggleFavorite && (
        <button
          type="button"
          onClick={handleFavoriteClick}
          data-testid={`gallery-fav-${photo.id}`}
          aria-label={photo.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={Boolean(photo.isFavorite)}
          className={`absolute right-1 top-1 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-lg text-white outline-none [text-shadow:0_1px_4px_rgba(0,0,0,0.7)] transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent ${
            photo.isFavorite ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {photo.isFavorite ? '★' : '☆'}
        </button>
      )}
    </div>
  );
};
