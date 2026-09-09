import { useState, useEffect, type FC } from 'react';
import { useGalleryStore } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { photoRepository } from '../../storage/photoRepository';
import { EmptyState } from './EmptyState';
import { GalleryGrid } from './GalleryGrid';
import { GalleryViewer } from './GalleryViewer';
import { PhotoMetadata } from '../../types/gallery';

export interface GalleryViewProps {
  onBackToCamera?: () => void;
  className?: string;
}

export const GalleryView: FC<GalleryViewProps> = ({
  onBackToCamera,
  className = '',
}) => {
  const {
    photoMetadataList,
    setPhotoMetadataList,
    selectedPhotoId,
    setSelectedPhotoId,
    loading,
    setLoading,
  } = useGalleryStore();
  const { setActivePanel } = useUIStore();

  const handleReturnToCamera = () => {
    if (onBackToCamera) {
      onBackToCamera();
    } else {
      setActivePanel('none');
    }
  };

  // Hydrate photo records from IndexedDB on initial mount
  useEffect(() => {
    let isCancelled = false;

    async function loadGallery() {
      setLoading(true);
      try {
        // Load only metadata + thumbnails, not full-size blobs.
        // Full blobs are loaded on-demand when a photo is opened in GalleryViewer.
        const records = await photoRepository.getAllPhotoMetadata();
        if (isCancelled) return;

        const metadataList: PhotoMetadata[] = records.map((r) => ({
          id: r.id,
          timestamp: r.timestamp,
          width: r.width,
          height: r.height,
          aspectRatio: r.aspectRatio,
          filterId: r.filterId,
          adjustmentOverrides: r.adjustments,
          mimeType: 'image/jpeg',
          fileSize: 0, // Not available without full blob; metadata-only
          thumbnailBlob: r.thumbnailBlob,
        }));

        setPhotoMetadataList(metadataList);
      } catch (err) {
        console.error('[GalleryView] Failed to load photos from IndexedDB:', err);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    loadGallery();

    return () => {
      isCancelled = true;
    };
  }, [setPhotoMetadataList, setLoading]);

  const [selectedPhotoRect, setSelectedPhotoRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const handleSelectPhoto = (
    id: string,
    rect?: { top: number; left: number; width: number; height: number }
  ) => {
    setSelectedPhotoRect(rect || null);
    setSelectedPhotoId(id);
  };

  return (
    <div
      data-testid="gallery-view"
      role="region"
      aria-label="Photo Gallery"
      className={`fixed inset-0 z-30 bg-background text-foreground flex flex-col select-none transition-viewfinder h-dvh-screen min-h-dvh-screen ${className}`}
    >
      {/* Top Header HUD Bar */}
      <header className="flex-none p-safe pt-3 sm:pt-4 px-3 sm:px-4 pb-3 flex items-center justify-between border-b border-gray-900 bg-gray-950/80 backdrop-blur-sm z-10">
        <div className="flex items-center space-x-3">
          {/* Back to Camera Button */}
          <button
            type="button"
            onClick={handleReturnToCamera}
            data-testid="gallery-camera-btn"
            aria-label="Return to live camera"
            className="bg-gray-950 border border-gray-800 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim hud-label text-xs tracking-hud text-gray-200 hover:text-white transition-fade-120 cursor-pointer rounded-none"
          >
            ← CAMERA
          </button>

          {/* Gallery Title / Counter */}
          <div
            data-testid="gallery-count-badge"
            className="hud-label text-xs tracking-hud font-mono uppercase text-gray-300"
          >
            DARKROOM <span className="text-gray-100 font-bold">[{photoMetadataList.length}]</span>
          </div>
        </div>

        {/* On-Device Storage Privacy Disclosure */}
        <div
          data-testid="gallery-disclosure-label"
          className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 bg-gray-900/80 border border-gray-800 text-[10px] text-gray-400 font-mono tracking-hud uppercase"
        >
          <span aria-hidden="true">🔒</span>
          <span>ON-DEVICE STORAGE • ZERO CLOUD SYNC</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-hidden flex flex-col">
        {loading && photoMetadataList.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-gray-100 rounded-full animate-spin mb-3" />
            <span className="hud-label text-xs tracking-hud text-gray-400 font-mono">
              DEVELOPING GALLERY…
            </span>
          </div>
        ) : photoMetadataList.length === 0 ? (
          <EmptyState onCapture={handleReturnToCamera} className="my-auto" />
        ) : (
          <GalleryGrid
            photos={photoMetadataList}
            onSelectPhoto={handleSelectPhoto}
          />
        )}
      </main>

      {/* Full-Screen Photo Viewer Modal with Shared-Element Transition */}
      {selectedPhotoId && (
        <GalleryViewer
          photoId={selectedPhotoId}
          photos={photoMetadataList}
          sourceRect={selectedPhotoRect}
          onClose={() => {
            setSelectedPhotoId(null);
            setSelectedPhotoRect(null);
          }}
          onSelectPhoto={setSelectedPhotoId}
        />
      )}
    </div>
  );
};
