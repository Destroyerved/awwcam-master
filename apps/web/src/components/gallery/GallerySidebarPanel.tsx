import { useState, useEffect, type FC } from 'react';
import { useGalleryStore } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { syncEngine, SyncEngineStatus } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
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
      } catch (_err) {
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
      className={`flex flex-col h-full text-[#F5F5F0] select-none ${className}`}
    >
      {/* ── TOP ARCHIVE HEADER & ACTIONS ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-3">
        <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-widest text-gray-400">
          <span>CAPTURES</span>
          <span className="text-[#E8492A] font-bold">[{photoMetadataList.length}]</span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Cloud Sync Status (only when a sync backend is configured) */}
          {isCloudSyncEnabled() && (
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncStatus.isSyncing}
            data-testid="gallery-sidebar-sync-btn"
            aria-label="Cloud sync"
            className={`font-mono text-[8.5px] uppercase tracking-wider px-1.5 py-0.5 rounded border transition-colors ${
              syncStatus.isSyncing
                ? 'border-sky-800 text-sky-400 animate-pulse'
                : syncStatus.failedUploads > 0
                ? 'border-rose-800 text-rose-400'
                : 'border-white/10 text-gray-400 hover:text-white hover:border-white/30'
            }`}
          >
            {syncStatus.isSyncing ? 'SYNCING…' : 'SYNC'}
          </button>
          )}

          {/* View Full Darkroom */}
          <button
            type="button"
            onClick={handleOpenFullscreen}
            data-testid="gallery-sidebar-fullscreen-btn"
            aria-label="Expand to full screen gallery"
            className="font-mono text-[8.5px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-white/10 text-gray-300 hover:text-white hover:border-white/30 transition-colors"
          >
            EXPAND
          </button>
        </div>
      </div>

      {/* ── PHOTO GRID OR EMPTY STATE ── */}
      <div className="flex-1 overflow-y-auto hide-scrollbar">
        {photoMetadataList.length === 0 ? (
          <div
            data-testid="gallery-sidebar-empty"
            className="flex flex-col items-center justify-center py-12 px-4 text-center space-y-2.5 border border-white/5 rounded bg-black/40"
          >
            <div className="w-8 h-8 rounded-full border border-white/10 flex items-center justify-center text-gray-500">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
            </div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-gray-400 font-bold">
              DARKROOM ARCHIVE EMPTY
            </p>
            <p className="font-mono text-[8.5px] text-gray-500 leading-relaxed max-w-[200px]">
              Shoot photos with Digicam, Filters, or Photo Modes. Captures will be archived here.
            </p>
          </div>
        ) : (
          <div
            data-testid="gallery-sidebar-grid"
            className="grid grid-cols-2 gap-2"
          >
            {photoMetadataList.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedPhotoId(photo.id)}
                data-testid={`gallery-sidebar-thumbnail-${photo.id}`}
                aria-label={`View photo captured on ${new Date(photo.timestamp).toLocaleDateString()}`}
                className="group relative aspect-4/3 rounded-sm overflow-hidden border border-white/10 bg-neutral-900/80 hover:border-[#E8492A] transition-all text-left cursor-pointer"
              >
                {photo.thumbnailUrl ? (
                  <img
                    src={photo.thumbnailUrl}
                    alt="Capture thumbnail"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-black/60 font-mono text-[9px] text-gray-500">
                    RAW
                  </div>
                )}

                {/* Aspect Ratio Badge */}
                <span className="absolute bottom-1 right-1 font-mono text-[7px] bg-black/75 px-1 py-0.2 rounded text-gray-300">
                  {photo.aspectRatio || '4:3'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
