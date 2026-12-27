import { useState, useEffect, type FC } from 'react';
import { useGalleryStore } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { syncEngine, SyncEngineStatus } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { CHIP, FOCUS } from '../common/PhotoTools';
import { photoRepository } from '../../storage/photoRepository';
import { PhotoMetadata } from '../../types/gallery';

export interface GallerySidebarPanelProps {
  onOpenFullscreen?: () => void;
  className?: string;
}

export const GallerySidebarPanel: FC<GallerySidebarPanelProps> = ({
  onOpenFullscreen,
  className = '',
}) => {
  const { photoMetadataList, setPhotoMetadataList, setSelectedPhotoId, setLoading } =
    useGalleryStore();
  const { setActivePanel } = useUIStore();

  const [syncStatus, setSyncStatus] = useState<SyncEngineStatus>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: false,
    pendingUploads: 0,
    pendingDeletes: 0,
    failedUploads: 0,
  });

  // Subscribe to sync engine updates
  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((status) => {
      setSyncStatus(status);
    });
    return unsubscribe;
  }, []);

  // Hydrate photo metadata from IndexedDB if not yet loaded
  useEffect(() => {
    let isCancelled = false;
    async function loadMetadata() {
      try {
        const records = await photoRepository.getAllPhotoMetadata();
        if (!isCancelled) {
          const metadataList: PhotoMetadata[] = records.map((r) => ({
            id: r.id,
            uploadId: r.uploadId,
            serverId: r.serverId,
            syncStatus: r.syncStatus || 'LOCAL',
            syncError: r.syncError,
            timestamp: r.timestamp,
            width: r.width,
            height: r.height,
            aspectRatio: r.aspectRatio,
            filterId: r.filterId,
            adjustmentOverrides: r.adjustments,
            mimeType: 'image/jpeg',
            fileSize: 0,
            thumbnailBlob: r.thumbnailBlob,
            rawBlob: r.rawBlob,
            aspectRatioLabel: r.aspectRatioLabel,
            frameStyle: r.frameStyle,
            grainPreset: r.grainPreset,
            grainDensity: r.grainDensity,
            digicamProfile: r.digicamProfile,
            photoMode: r.photoMode,
            filterName: r.filterName,
            ...(r.colorTreatmentType && r.colorTreatmentType !== 'none'
              ? {
                  colorTreatmentType: r.colorTreatmentType,
                  ...(r.colorTreatmentType === 'monochrome'
                    ? {
                        monochromeColor: r.monochromeColor,
                        monochromeStrength: r.monochromeStrength,
                      }
                    : {
                        duotoneShadowColor: r.duotoneShadowColor,
                        duotoneHighlightColor: r.duotoneHighlightColor,
                        duotoneStrength: r.duotoneStrength,
                        duotoneMidpoint: r.duotoneMidpoint,
                      }),
                }
              : {}),
          }));
          setPhotoMetadataList(metadataList);
        }
      } catch {
        // Handled silently
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }
    loadMetadata();
    return () => {
      isCancelled = true;
    };
  }, [setPhotoMetadataList, setLoading]);

  const handleOpenFullscreen = () => {
    if (onOpenFullscreen) {
      onOpenFullscreen();
    } else {
      setActivePanel('gallery');
    }
  };

  const handleManualSync = async () => {
    await syncEngine.syncNow();
  };

  return (
    <div
      data-testid="gallery-sidebar-panel"
      className={`flex flex-col h-full text-foreground select-none ${className}`}
    >
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={handleOpenFullscreen}
          data-testid="gallery-sidebar-fullscreen-btn"
          aria-label="Expand to full screen gallery"
          className={`${CHIP} flex-1`}
        >
          Open gallery
        </button>
        {isCloudSyncEnabled() && (
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncStatus.isSyncing}
            data-testid="gallery-sidebar-sync-btn"
            aria-label="Cloud sync"
            className={`${CHIP} ${syncStatus.failedUploads > 0 ? '!text-rose-300' : ''}`}
          >
            {syncStatus.isSyncing ? 'Backing up…' : 'Back up'}
          </button>
        )}
      </div>

      <div className="hide-scrollbar flex-1 overflow-y-auto">
        {photoMetadataList.length === 0 ? (
          <p data-testid="gallery-sidebar-empty" className="px-6 py-16 text-center text-sm text-gray-400">
            <span className="mb-1 block font-display text-lg font-bold text-foreground">No photos yet</span>
            Everything you keep shows up here.
          </p>
        ) : (
          <div data-testid="gallery-sidebar-grid" className="grid grid-cols-2 gap-2">
            {photoMetadataList.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedPhotoId(photo.id)}
                data-testid={`gallery-sidebar-thumbnail-${photo.id}`}
                aria-label={`View photo captured on ${new Date(photo.timestamp).toLocaleDateString()}`}
                className={`group aspect-square cursor-pointer overflow-hidden rounded-2xl bg-gray-900 ${FOCUS}`}
              >
                {photo.thumbnailUrl && (
                  <img
                    src={photo.thumbnailUrl}
                    alt="Capture thumbnail"
                    className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                  />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
