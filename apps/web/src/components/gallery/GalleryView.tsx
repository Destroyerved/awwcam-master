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
import { CHIP, CHIP_ON, FOCUS } from '../common/PhotoTools';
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

const FIELD = `h-10 rounded-full bg-gray-800 px-4 text-sm text-foreground placeholder:text-gray-400 ${FOCUS}`;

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
  const [showTools, setShowTools] = useState(false);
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
      <header className="z-10 flex shrink-0 items-center gap-2 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.625rem)] sm:px-5">
        <button
          type="button"
          onClick={handleReturnToCamera}
          data-testid="gallery-camera-btn"
          aria-label="Return to live camera"
          className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gray-800 text-foreground hover:bg-gray-700 ${FOCUS}`}
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <h1 data-testid="gallery-count-badge" className="min-w-0 flex-1 truncate pl-1 font-display text-xl font-bold">
          Gallery <span className="font-sans text-base font-semibold text-gray-400">{photoMetadataList.length}</span>
        </h1>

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
          className={CHIP}
        >
          + Import
        </button>
        <button
          type="button"
          onClick={() => setShowTools((shown) => !shown)}
          data-testid="gallery-tools-btn"
          aria-label="Search, sort and more"
          aria-expanded={showTools}
          className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full sm:hidden ${showTools ? 'bg-blush text-ink' : 'bg-gray-800 text-foreground'} ${FOCUS}`}
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.500" />
            <path d="M15.500 15.500L20.500 20.500" />
          </svg>
        </button>
      </header>

      {/* Search, sorting and backup: one tap away on a phone, always there on wider screens */}
      <div className={`shrink-0 flex-wrap items-center gap-2 px-3 pb-2 sm:flex sm:px-5 ${showTools ? 'flex' : 'hidden'}`}>
        {photoMetadataList.length > 0 && (
          <>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search names, tags or looks"
              data-testid="gallery-search-input"
              aria-label="Search gallery"
              className={`${FIELD} w-full sm:w-64`}
            />
            {availableProfiles.length > 0 && (
              <select
                value={profileFilter}
                onChange={(e) => setProfileFilter(e.target.value)}
                aria-label="Filter by profile"
                data-testid="gallery-profile-filter"
                className={`${FIELD} basis-[calc(50%-0.25rem)] sm:basis-auto`}
              >
                <option value="all">All looks</option>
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
              className={`${FIELD} basis-[calc(50%-0.25rem)] sm:basis-auto`}
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="favorites">Favorites first</option>
            </select>
          </>
        )}

        {syncEnabled && (
          <>
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncStatus.isSyncing}
              data-testid="gallery-sync-btn"
              aria-label="Synchronize photos with cloud"
              className={`${CHIP} ${syncStatus.failedUploads > 0 ? '!text-rose-300' : ''}`}
            >
              {syncStatus.isSyncing
                ? 'Backing up…'
                : syncStatus.failedUploads > 0
                ? `Try backup again (${syncStatus.failedUploads})`
                : syncStatus.pendingUploads > 0
                ? `Back up ${syncStatus.pendingUploads}`
                : 'Back up'}
            </button>
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              data-testid="gallery-account-btn"
              className={CHIP}
            >
              Account
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setIsDiagnosticsOpen(true)}
          data-testid="gallery-diagnostics-btn"
          aria-label="Open Capability Diagnostics"
          className={CHIP}
        >
          Device check
        </button>

        <p className="flex items-center gap-2 px-1 text-[13px] text-gray-400 sm:ml-auto">
          <span data-testid="gallery-disclosure-label">
            {syncEnabled ? 'On this device, backup is optional' : 'Only on this device'}
          </span>
          {storageInfo && (
            <span
              data-testid="gallery-storage-meter"
              title={
                storageInfo.persisted
                  ? 'Photos are protected: the browser will not clear them when space runs low.'
                  : 'The browser may clear photos when the device runs low on space. Add Awwcam to your home screen to protect them.'
              }
              className="flex items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${storageInfo.persisted ? 'bg-emerald-400' : 'bg-amber-400'}`}
              />
              {formatBytes(storageInfo.usage)}
            </span>
          )}
        </p>
      </div>

      {photoMetadataList.length > 0 && (
        <div
          data-testid="gallery-filter-bar"
          className="hide-scrollbar flex shrink-0 items-center gap-2 overflow-x-auto px-3 pb-3 pt-1 sm:px-5"
        >
          {[
            { id: 'all', testId: 'gallery-tab-all', name: 'All' },
            { id: 'favorites', testId: 'gallery-tab-favorites', name: '★ Faves' },
            { id: 'recent', testId: 'gallery-tab-recent', name: 'Recent' },
            ...albums.map((album) => ({ id: album.id, testId: `gallery-tab-${album.id}`, name: album.name })),
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCollectionTab(tab.id)}
              data-testid={tab.testId}
              aria-pressed={collectionTab === tab.id}
              className={`${CHIP} ${collectionTab === tab.id ? CHIP_ON : ''}`}
            >
              {tab.name}
            </button>
          ))}
          {isCreatingAlbum ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateAlbum();
              }}
              className="flex shrink-0 gap-2"
            >
              <input
                type="text"
                value={newAlbumName}
                onChange={(e) => setNewAlbumName(e.target.value)}
                placeholder="Album name"
                aria-label="Album name"
                autoFocus
                className={`${FIELD} w-36`}
              />
              <button type="submit" className={`${CHIP} !bg-accent-deep !text-white`}>
                Add
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsCreatingAlbum(true)}
              data-testid="gallery-new-album-btn"
              className={`${CHIP} !bg-transparent !text-gray-400 hover:!text-white`}
            >
              + Album
            </button>
          )}
        </div>
      )}

      {importFeedback && (
        <div role="status" className="mx-3 mb-2 shrink-0 rounded-2xl bg-gray-800 px-4 py-3 text-sm text-foreground sm:mx-5">
          {importFeedback}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-hidden flex flex-col">
        {loading && photoMetadataList.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="w-8 h-8 border-2 border-gray-600 border-t-gray-100 rounded-full animate-spin mb-3" />
            <span className="text-xs text-gray-400">
              Loading your photos…
            </span>
          </div>
        ) : photoMetadataList.length === 0 ? (
          <EmptyState onCapture={handleReturnToCamera} />
        ) : filteredPhotos.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <p className="text-base text-gray-300">Nothing here yet</p>
            <button
              type="button"
              onClick={() => {
                setCollectionTab('all');
                setProfileFilter('all');
                setSearchQuery('');
              }}
              className={CHIP}
            >
              Show all photos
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
