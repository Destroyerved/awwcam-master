import { useState, useEffect, useMemo, useRef, type ChangeEvent, type FC } from 'react';
import { useGalleryStore, mapStoredRecordToPhotoMetadata } from '../../stores/galleryStore';
import { useUIStore } from '../../stores/uiStore';
import { photoRepository } from '../../storage/photoRepository';
import { albumRepository } from '../../storage/albumRepository';
import { syncEngine, SyncEngineStatus } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { sharedApiClient } from '../../services/api/apiClient';
import { formatBytes, useDeviceStorageInfo } from '../../storage/persistence';
import { importImageFiles } from '../../utils/photoImporter';
import { AuthSyncModal } from '../auth/AuthSyncModal';
import { CapabilityDiagnosticsModal } from '../diagnostics/CapabilityDiagnosticsModal';
import { EmptyState } from './EmptyState';
import { GalleryGrid } from './GalleryGrid';
import { GalleryViewer } from './GalleryViewer';
import { PhotoMetadata } from '../../types/gallery';

export interface GalleryViewProps {
  onBackToCamera?: () => void;
  onOpenInStudio?: (photoId: string) => void;
  className?: string;
}

type GalleryCollectionTab = 'all' | 'favorites' | 'recent' | string;
type GallerySortMode = 'newest' | 'oldest' | 'favorites';

export const GalleryView: FC<GalleryViewProps> = ({
  onBackToCamera,
  onOpenInStudio,
  className = '',
}) => {
  const {
    photoMetadataList,
    setPhotoMetadataList,
    albums,
    setAlbums,
    selectedPhotoId,
    setSelectedPhotoId,
    loading,
    setLoading,
    togglePhotoFavoriteInStore,
  } = useGalleryStore();
  const { setActivePanel } = useUIStore();
  const syncEnabled = isCloudSyncEnabled();
  const storageInfo = useDeviceStorageInfo(photoMetadataList.length);

  const [collectionTab, setCollectionTab] = useState<GalleryCollectionTab>('all');
  const [profileFilter, setProfileFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<GallerySortMode>('newest');
  const [newAlbumName, setNewAlbumName] = useState('');
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((status) => {
      setSyncStatus(status);
    });
    syncEngine.processQueue();
    return unsubscribe;
  }, []);

  const handleManualSync = async () => {
    if (!sharedApiClient.isAuthenticated()) {
      setIsAuthModalOpen(true);
      return;
    }
    await syncEngine.syncNow();
  };

  useEffect(() => {
    let isCancelled = false;

    async function loadGallery() {
      setLoading(true);
      try {
        const [records, albumRecords] = await Promise.all([
          photoRepository.getAllPhotoMetadata(),
          albumRepository.listAlbums().catch(() => []),
        ]);
        if (isCancelled) return;

        const metadataList: PhotoMetadata[] = records.map((r) =>
          mapStoredRecordToPhotoMetadata(r)
        );
        setPhotoMetadataList(metadataList);
        setAlbums(albumRecords);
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
  }, [setPhotoMetadataList, setAlbums, setLoading]);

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

  const handleToggleFavorite = async (id: string) => {
    const nextFav = await photoRepository.toggleFavorite(id);
    togglePhotoFavoriteInStore(id, nextFav);
  };

  const handleImportFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const res = await importImageFiles(files, {
      albumId:
        collectionTab !== 'all' && collectionTab !== 'favorites' && collectionTab !== 'recent'
          ? collectionTab
          : undefined,
    });
    if (res.imported.length > 0 && res.rejected.length === 0) {
      setImportFeedback(`Imported ${res.imported.length} photo(s).`);
    } else if (res.rejected.length > 0) {
      setImportFeedback(
        `Imported ${res.imported.length}; skipped ${res.rejected.length}: ${res.rejected[0].reason}`
      );
    }
    e.target.value = '';
    setTimeout(() => setImportFeedback(null), 4000);
  };

  const handleCreateAlbum = async () => {
    const trimmed = newAlbumName.trim();
    if (!trimmed) return;
    const created = await albumRepository.createAlbum({ name: trimmed });
    setAlbums([created, ...albums]);
    setCollectionTab(created.id);
    setNewAlbumName('');
    setIsCreatingAlbum(false);
  };

  const availableProfiles = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of photoMetadataList) {
      const key = p.filmProfileId || p.digicamProfile || p.filterId;
      if (key && key !== 'none' && key !== 'normal') {
        map.set(key, p.digicamProfile || p.filterName || key);
      }
    }
    return Array.from(map.entries());
  }, [photoMetadataList]);

  const filteredPhotos = useMemo(() => {
    const now = Date.now();
    const recentCutoff = now - 24 * 60 * 60 * 1000;
    const q = searchQuery.trim().toLowerCase();

    const filtered = photoMetadataList.filter((p) => {
      if (collectionTab === 'favorites' && !p.isFavorite) return false;
      if (collectionTab === 'recent' && p.timestamp < recentCutoff) return false;
      if (
        collectionTab !== 'all' &&
        collectionTab !== 'favorites' &&
        collectionTab !== 'recent'
      ) {
        const album = albums.find((a) => a.id === collectionTab);
        const inAlbum =
          p.albumIds?.includes(collectionTab) || album?.photoIds.includes(p.id);
        if (!inAlbum) return false;
      }

      if (profileFilter !== 'all') {
        const matchesProfile =
          p.filmProfileId === profileFilter ||
          p.digicamProfile === profileFilter ||
          p.filterId === profileFilter;
        if (!matchesProfile) return false;
      }

      if (q) {
        const hay = [
          p.digicamProfile,
          p.filterName,
          p.filterId,
          p.exifMetadata?.title,
          p.exifMetadata?.caption,
          ...(p.exifMetadata?.tags ?? []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortMode === 'oldest') {
      sorted.sort((a, b) => a.timestamp - b.timestamp);
    } else if (sortMode === 'favorites') {
      sorted.sort((a, b) => {
        if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) {
          return a.isFavorite ? -1 : 1;
        }
        return b.timestamp - a.timestamp;
      });
    } else {
      sorted.sort((a, b) => b.timestamp - a.timestamp);
    }

    return sorted;
  }, [photoMetadataList, collectionTab, albums, profileFilter, searchQuery, sortMode]);

  return (
    <div
      data-testid="gallery-view"
      role="region"
      aria-label="Photo Gallery"
      className={`fixed inset-0 z-30 bg-background text-foreground flex flex-col select-none transition-viewfinder h-dvh-screen min-h-dvh-screen ${className}`}
    >
      {/* Top Header HUD Bar */}
      <header className="flex-none p-safe pt-3 sm:pt-4 px-3 sm:px-4 pb-3 flex items-center justify-between border-b border-gray-900 bg-gray-950/80 backdrop-blur-sm z-10 gap-2">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={handleReturnToCamera}
            data-testid="gallery-camera-btn"
            aria-label="Return to live camera"
            className="bg-gray-950 border border-gray-800 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim hud-label text-xs tracking-hud text-gray-200 hover:text-white transition-fade-120 cursor-pointer rounded-none"
          >
            ← CAMERA
          </button>

          <div
            data-testid="gallery-count-badge"
            className="hud-label text-xs tracking-hud font-mono uppercase text-gray-300"
          >
            DARKROOM <span className="text-gray-100 font-bold">[{photoMetadataList.length}]</span>
          </div>
        </div>

        {/* Import + Storage + Diagnostics + Optional Sync HUD Controls */}
        <div className="flex items-center space-x-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleImportFiles}
            data-testid="gallery-import-input"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="gallery-import-btn"
            className="px-2.5 py-1 min-h-[36px] flex items-center border border-gray-800 bg-gray-950 font-mono text-[10px] tracking-hud uppercase text-gray-200 hover:text-white hover:border-gray-600 cursor-pointer"
          >
            + IMPORT
          </button>

          {storageInfo && (
            <div
              data-testid="gallery-storage-meter"
              title={
                storageInfo.persisted
                  ? 'Photos are protected: the browser will not clear them when space runs low.'
                  : 'The browser may clear photos when the device runs low on space. Add Awwcam to your home screen to protect them.'
              }
              className="hidden sm:flex px-2.5 py-1 min-h-[36px] items-center space-x-1.5 border border-gray-850 bg-gray-950 font-mono text-[11px] tracking-hud uppercase text-gray-400"
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${storageInfo.persisted ? 'bg-emerald-400' : 'bg-amber-400'}`}
              />
              <span>{formatBytes(storageInfo.usage)}</span>
              <span className="hidden md:inline text-gray-500">ON DEVICE</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsDiagnosticsOpen(true)}
            data-testid="gallery-diagnostics-btn"
            aria-label="Open Capability Diagnostics"
            className="hidden sm:flex px-2 py-1 min-h-[36px] items-center border border-gray-850 bg-gray-950 font-mono text-[10px] uppercase text-gray-400 hover:text-white cursor-pointer"
          >
            DIAG
          </button>

          {syncEnabled && (
            <>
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

              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                data-testid="gallery-account-btn"
                className="px-2 py-1 min-h-[36px] border border-gray-850 bg-gray-950 font-mono text-[10px] uppercase text-gray-400 hover:text-white cursor-pointer"
              >
                ACCOUNT
              </button>
            </>
          )}

          <div
            data-testid="gallery-disclosure-label"
            className="hidden md:flex items-center space-x-1.5 px-2.5 py-1 bg-gray-900/80 border border-gray-800 text-[10px] text-gray-400 font-mono tracking-hud uppercase"
          >
            <span aria-hidden="true">🔒</span>
            <span>{syncEnabled ? 'LOCAL-FIRST • OPTIONAL SYNC' : 'LOCAL-ONLY • NOTHING UPLOADED'}</span>
          </div>
        </div>
      </header>

      {/* Filter, Albums, Search & Sort Strip (when library has photos) */}
      {photoMetadataList.length > 0 && (
        <div
          data-testid="gallery-filter-bar"
          className="flex-none border-b border-gray-900 bg-black/70 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
            <button
              type="button"
              onClick={() => setCollectionTab('all')}
              data-testid="gallery-tab-all"
              className={`px-2 py-1 font-mono text-[9px] uppercase tracking-wider border cursor-pointer ${
                collectionTab === 'all'
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-gray-950 text-gray-400 border-gray-850 hover:text-white'
              }`}
            >
              ALL
            </button>
            <button
              type="button"
              onClick={() => setCollectionTab('favorites')}
              data-testid="gallery-tab-favorites"
              className={`px-2 py-1 font-mono text-[9px] uppercase tracking-wider border cursor-pointer ${
                collectionTab === 'favorites'
                  ? 'bg-amber-400 text-black border-amber-400 font-bold'
                  : 'bg-gray-950 text-gray-400 border-gray-850 hover:text-white'
              }`}
            >
              ★ FAVORITES
            </button>
            <button
              type="button"
              onClick={() => setCollectionTab('recent')}
              data-testid="gallery-tab-recent"
              className={`px-2 py-1 font-mono text-[9px] uppercase tracking-wider border cursor-pointer ${
                collectionTab === 'recent'
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-gray-950 text-gray-400 border-gray-850 hover:text-white'
              }`}
            >
              RECENT
            </button>
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => setCollectionTab(album.id)}
                className={`px-2 py-1 font-mono text-[9px] uppercase tracking-wider border cursor-pointer whitespace-nowrap ${
                  collectionTab === album.id
                    ? 'bg-[#E8492A] text-white border-[#E8492A] font-bold'
                    : 'bg-gray-950 text-gray-400 border-gray-850 hover:text-white'
                }`}
              >
                {album.name}
              </button>
            ))}
            {isCreatingAlbum ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newAlbumName}
                  onChange={(e) => setNewAlbumName(e.target.value)}
                  placeholder="Album..."
                  className="w-24 bg-black border border-white/20 px-1.5 py-0.5 font-mono text-[9px] text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateAlbum}
                  className="px-1.5 py-0.5 bg-[#E8492A] text-white font-mono text-[8.5px] uppercase cursor-pointer"
                >
                  ADD
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreatingAlbum(true)}
                data-testid="gallery-new-album-btn"
                className="px-2 py-1 font-mono text-[9px] uppercase tracking-wider border border-dashed border-gray-800 text-gray-500 hover:text-white cursor-pointer"
              >
                + ALBUM
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, tag, stock..."
              data-testid="gallery-search-input"
              aria-label="Search gallery"
              className="w-36 sm:w-44 bg-gray-950 border border-gray-850 px-2 py-1 font-mono text-[10px] text-white outline-none focus:border-white/30"
            />

            {availableProfiles.length > 0 && (
              <select
                value={profileFilter}
                onChange={(e) => setProfileFilter(e.target.value)}
                aria-label="Filter by profile"
                data-testid="gallery-profile-filter"
                className="bg-gray-950 border border-gray-850 px-2 py-1 font-mono text-[9px] text-gray-300 uppercase outline-none"
              >
                <option value="all">ALL PROFILES</option>
                {availableProfiles.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as GallerySortMode)}
              aria-label="Sort gallery"
              data-testid="gallery-sort-select"
              className="bg-gray-950 border border-gray-850 px-2 py-1 font-mono text-[9px] text-gray-300 uppercase outline-none"
            >
              <option value="newest">NEWEST</option>
              <option value="oldest">OLDEST</option>
              <option value="favorites">FAVORITES FIRST</option>
            </select>
          </div>
        </div>
      )}

      {importFeedback && (
        <div className="flex-none px-4 py-1.5 bg-amber-950/40 border-b border-amber-700/40 font-mono text-[10px] text-amber-200">
          {importFeedback}
        </div>
      )}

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
        ) : filteredPhotos.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <p className="font-mono text-xs text-gray-400 uppercase tracking-widest">
              NO MATCHING PHOTOS IN THIS VIEW
            </p>
            <button
              type="button"
              onClick={() => {
                setCollectionTab('all');
                setProfileFilter('all');
                setSearchQuery('');
              }}
              className="px-4 py-1.5 border border-gray-700 font-mono text-[10px] uppercase text-gray-200 hover:bg-white/10 cursor-pointer"
            >
              RESET FILTERS
            </button>
          </div>
        ) : (
          <GalleryGrid
            photos={filteredPhotos}
            onSelectPhoto={handleSelectPhoto}
            onToggleFavorite={handleToggleFavorite}
          />
        )}
      </main>

      {/* Fullscreen Photo Viewer Modal */}
      {selectedPhotoId && (
        <GalleryViewer
          photoId={selectedPhotoId}
          photos={filteredPhotos.length > 0 ? filteredPhotos : photoMetadataList}
          onClose={() => setSelectedPhotoId(null)}
          onSelectPhoto={(id) => setSelectedPhotoId(id)}
          onOpenInStudio={onOpenInStudio}
          sourceRect={selectedPhotoRect || undefined}
        />
      )}

      <AuthSyncModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <CapabilityDiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
      />
    </div>
  );
};
