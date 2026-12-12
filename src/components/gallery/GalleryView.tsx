import { useState, useEffect, type FC } from 'react';
import { useGalleryStore } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { photoRepository } from '../../storage/photoRepository';
import { syncEngine, SyncEngineStatus } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { formatBytes, useDeviceStorageInfo } from '../../storage/persistence';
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
  const syncEnabled = isCloudSyncEnabled();
  const storageInfo = useDeviceStorageInfo(photoMetadataList.length);

  const [syncStatus, setSyncStatus] = useState<SyncEngineStatus>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isSyncing: false,
    pendingUploads: 0,
    pendingDeletes: 0,
    failedUploads: 0,
  });

  const handleReturnToCamera = () => {
    if (onBackToCamera) {
      onBackToCamera();
    } else {
      setActivePanel('none');
    }
  };

  // Subscribe to sync engine status and trigger background processing
  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((status) => {
      setSyncStatus(status);
    });
    syncEngine.processQueue();
    return unsubscribe;
  }, []);

  const handleManualSync = async () => {
    await syncEngine.syncNow();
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

        {/* Storage + Sync Status HUD Controls */}
        <div className="flex items-center space-x-2">
          {/* On-device storage meter: green dot = protected from eviction */}
          {storageInfo && (
            <div
              data-testid="gallery-storage-meter"
              title={
                storageInfo.persisted
                  ? 'Photos are protected: the browser will not clear them when space runs low.'
                  : 'The browser may clear photos when the device runs low on space. Add Awwcam to your home screen to protect them.'
              }
              className="px-2.5 py-1 min-h-[36px] flex items-center space-x-1.5 border border-gray-850 bg-gray-950 font-mono text-[11px] tracking-hud uppercase text-gray-400"
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${storageInfo.persisted ? 'bg-emerald-400' : 'bg-amber-400'}`}
              />
              <span>{formatBytes(storageInfo.usage)}</span>
              <span className="hidden sm:inline text-gray-500">ON DEVICE</span>
            </div>
          )}

          {/* Manual Sync Button */}
          {syncEnabled && (
          <button
            type="button"
            onClick={handleManualSync}
            disabled={syncStatus.isSyncing}
            data-testid="gallery-sync-btn"
            aria-label="Synchronize photos with cloud"
            className={`px-2.5 py-1 min-h-[36px] flex items-center space-x-1.5 border font-mono text-[11px] tracking-hud uppercase cursor-pointer transition-colors ${
              syncStatus.isSyncing
                ? 'bg-sky-950/50 border-sky-800 text-sky-300 animate-pulse'
                : syncStatus.failedUploads > 0
                ? 'bg-rose-950/40 border-rose-800 text-rose-300 hover:bg-rose-900/60'
                : syncStatus.pendingUploads > 0
                ? 'bg-amber-950/40 border-amber-800 text-amber-300 hover:bg-amber-900/60'
                : 'bg-gray-950 border-gray-850 text-gray-400 hover:text-gray-200 hover:border-gray-700'
            }`}
          >
            <span aria-hidden="true">
              {syncStatus.isSyncing ? '⟳' : syncStatus.failedUploads > 0 ? '▲' : '☁'}
            </span>
            <span>
              {syncStatus.isSyncing
                ? 'SYNCING…'
                : syncStatus.failedUploads > 0
                ? `RETRY [${syncStatus.failedUploads}]`
                : syncStatus.pendingUploads > 0
                ? `SYNC [${syncStatus.pendingUploads}]`
                : 'SYNC NOW'}
            </span>
          </button>
          )}

          {/* Local-First Disclosure Badge */}
          <div
            data-testid="gallery-disclosure-label"
            className="hidden md:flex items-center space-x-1.5 px-2.5 py-1 bg-gray-900/80 border border-gray-800 text-[10px] text-gray-400 font-mono tracking-hud uppercase"
          >
            <span aria-hidden="true">🔒</span>
            <span>{syncEnabled ? 'LOCAL-FIRST • OPTIONAL SYNC' : 'LOCAL-ONLY • NOTHING UPLOADED'}</span>
          </div>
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
          <EmptyState onCapture={handleReturnToCamera} />
        ) : (
          <GalleryGrid
            photos={photoMetadataList}
            onSelectPhoto={handleSelectPhoto}
          />
        )}
      </main>

      {/* Fullscreen Photo Viewer Modal */}
      {selectedPhotoId && (
        <GalleryViewer
          photoId={selectedPhotoId}
          photos={photoMetadataList}
          onClose={() => setSelectedPhotoId(null)}
          onSelectPhoto={(id) => setSelectedPhotoId(id)}
          sourceRect={selectedPhotoRect || undefined}
        />
      )}
    </div>
  );
};
