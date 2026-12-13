import { useState, useEffect, useRef, type FC, type MouseEvent } from 'react';
import { PhotoMetadata } from '../../types/gallery';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';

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

  return (
    <div
      className={`relative group aspect-square w-full bg-gray-950/80 border border-gray-850 hover:border-gray-500 overflow-hidden transition-fade-120 ${className}`}
    >
      <button
        ref={containerRef}
        type="button"
        onClick={handleClick}
        data-testid={`gallery-thumbnail-${photo.id}`}
        aria-label={`View photo from ${formattedDate} (${photo.width}x${photo.height}, ${photo.filterId || 'NORMAL'})`}
        className="relative w-full h-full cursor-pointer text-left focus:outline-none focus:ring-1 focus:ring-gray-300 block"
      >
        {/* Thumbnail Image */}
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`Thumbnail ${photo.id}`}
            className="w-full h-full object-cover select-none transition-transform duration-200 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gray-950 p-2 text-gray-700">
            <span className="hud-label text-[10px] tracking-hud uppercase font-mono">
              {photo.aspectRatio || '4:3'}
            </span>
          </div>
        )}

        {/* Top HUD Tag: Filter or Film Name */}
        {photo.filterId && photo.filterId !== 'normal' && photo.filterId !== 'none' ? (
          <div className="absolute top-1.5 left-1.5 bg-gray-950/90 border border-gray-800 px-1.5 py-0.5 pointer-events-none shadow-scrim">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-300 font-mono">
              {photo.filterId.replace(/_/g, ' ')}
            </span>
          </div>
        ) : photo.digicamProfile ? (
          <div className="absolute top-1.5 left-1.5 bg-gray-950/90 border border-gray-800 px-1.5 py-0.5 pointer-events-none shadow-scrim max-w-[70%] truncate">
            <span className="hud-label text-[8px] tracking-hud uppercase text-amber-300 font-mono">
              {photo.digicamProfile}
            </span>
          </div>
        ) : null}

        {/* Top Right HUD Tag: Sync Status Indicator */}
        {isCloudSyncEnabled() && (
          <div
            className="absolute top-1.5 right-1.5 bg-gray-950/90 border border-gray-800 px-1 py-0.5 pointer-events-none shadow-scrim flex items-center space-x-1"
            title={`Sync Status: ${photo.syncStatus || 'LOCAL'}`}
          >
            {photo.syncStatus === 'SYNCED' ? (
              <span className="text-[8px] text-emerald-400 font-mono leading-none" aria-label="Synced">
                ● SYNCED
              </span>
            ) : photo.syncStatus === 'UPLOADING' ? (
              <span className="text-[8px] text-sky-400 font-mono leading-none animate-pulse" aria-label="Syncing">
                ◌ SYNCING
              </span>
            ) : photo.syncStatus === 'FAILED' ? (
              <span className="text-[8px] text-rose-400 font-mono leading-none" aria-label="Sync Failed">
                ▲ FAILED
              </span>
            ) : (
              <span className="text-[8px] text-gray-500 font-mono leading-none" aria-label="Local">
                ○ LOCAL
              </span>
            )}
          </div>
        )}

        {/* Bottom HUD Tag: Date / Aspect Ratio */}
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-gray-950/90 via-gray-950/60 to-transparent p-1.5 pt-4 flex items-end justify-between pointer-events-none opacity-80 group-hover:opacity-100 transition-opacity">
          <span className="hud-label text-[9px] tracking-hud font-tabular text-gray-300">
            {formattedDate}
          </span>
          <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-mono">
            {photo.aspectRatio}
          </span>
        </div>

        {/* Corner HUD Framing Marks */}
        <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-gray-600 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="absolute top-0 right-0 w-1.5 h-1.5 border-t border-r border-gray-600 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="absolute bottom-0 left-0 w-1.5 h-1.5 border-b border-l border-gray-600 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
        <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-gray-600 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>

      {/* Favorite Toggle Badge (only interactive when onToggleFavorite handler is supplied) */}
      {onToggleFavorite && (
        <button
          type="button"
          onClick={handleFavoriteClick}
          data-testid={`gallery-fav-${photo.id}`}
          aria-label={photo.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={Boolean(photo.isFavorite)}
          className={`absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 px-1.5 py-0.5 rounded-sm bg-black/70 border border-white/10 text-[10px] leading-none cursor-pointer transition-opacity ${
            photo.isFavorite
              ? 'text-amber-400 opacity-100'
              : 'text-gray-400 opacity-0 group-hover:opacity-100 hover:text-white'
          }`}
        >
          {photo.isFavorite ? '★' : '☆'}
        </button>
      )}
    </div>
  );
};
