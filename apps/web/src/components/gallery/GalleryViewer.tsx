import { Fragment, useState, useEffect, useCallback, useMemo, useRef, type FC, type PointerEvent as ReactPointerEvent } from 'react';
import { PhotoMetadata } from '../../types/gallery';
import { photoRepository } from '../../storage/photoRepository';
import { useGalleryStore } from '../../stores/galleryStore';
import { StoredPhotoRecord } from '../../storage/db';
import { syncEngine } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useCanShareFiles, savePhotoToDevice } from '../../utils/fileSaver';
import { getFriendlyErrorMessage } from '../../utils/errorMessages';
import { lookTitle } from '../../digicams/looks';
import { BeforeAfterSlider } from '../review/BeforeAfterSlider';
import { ACTION, FOCUS, Tool } from '../common/PhotoTools';

export interface GalleryViewerProps {
  photoId: string;
  photos: PhotoMetadata[];
  sourceRect?: { top: number; left: number; width: number; height: number } | null;
  onClose: () => void;
  onSelectPhoto: (id: string) => void;
  onOpenInStudio?: (photoId: string) => void;
  className?: string;
}

const ROUND = `flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full ${FOCUS}`;

export const GalleryViewer: FC<GalleryViewerProps> = ({
  photoId,
  photos,
  sourceRect,
  onClose,
  onSelectPhoto,
  onOpenInStudio,
  className = '',
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [activeRecord, setActiveRecord] = useState<StoredPhotoRecord | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSyncingPhoto, setIsSyncingPhoto] = useState(false);
  const [isExifOpen, setIsExifOpen] = useState(false);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const isExportingRef = useRef(false);

  const canShare = useCanShareFiles();
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [rawPhotoUrl, setRawPhotoUrl] = useState<string | null>(null);

  const currentIndex = useMemo(() => {
    return photos.findIndex((p) => p.id === photoId);
  }, [photos, photoId]);

  const currentPhotoMeta = useMemo(() => {
    return photos.find((p) => p.id === photoId) || null;
  }, [photos, photoId]);

  useEffect(() => {
    setIsShowingOriginal(false);
    setIsCompareMode(false);
  }, [photoId]);

  useEffect(() => {
    const rawCandidate = activeRecord?.rawBlob || currentPhotoMeta?.rawBlob;
    if (rawCandidate) {
      try {
        const rawBlob = rawCandidate instanceof Blob
          ? rawCandidate
          : new Blob([rawCandidate as any], { type: (rawCandidate as any)?.type || 'image/jpeg' });
        const u = URL.createObjectURL(rawBlob);
        setRawPhotoUrl(u);
        return () => {
          URL.revokeObjectURL(u);
        };
      } catch (err) {
        console.warn('[GalleryViewer] Failed to create object URL for rawBlob:', err);
        setRawPhotoUrl(null);
      }
    } else {
      setRawPhotoUrl(null);
    }
  }, [activeRecord, currentPhotoMeta]);

  // ── Sliding 3-Photo Preloading Window ───────────────────────────────────
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const thumbUrlCacheRef = useRef<Map<string, string>>(new Map());
  const [, setCacheTick] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    if (currentIndex < 0) return;

    const indicesToLoad = [currentIndex - 1, currentIndex, currentIndex + 1].filter(
      (idx) => idx >= 0 && idx < photos.length
    );
    const idsToKeep = new Set(indicesToLoad.map((i) => photos[i].id));

    for (const [cachedId, url] of urlCacheRef.current.entries()) {
      if (!idsToKeep.has(cachedId)) {
        URL.revokeObjectURL(url);
        urlCacheRef.current.delete(cachedId);
      }
    }
    for (const [cachedId, url] of thumbUrlCacheRef.current.entries()) {
      if (!idsToKeep.has(cachedId)) {
        URL.revokeObjectURL(url);
        thumbUrlCacheRef.current.delete(cachedId);
      }
    }

    indicesToLoad.forEach(async (idx) => {
      const p = photos[idx];
      if (!p) return;

      if (p.thumbnailBlob && !thumbUrlCacheRef.current.has(p.id)) {
        try {
          const tBlob = p.thumbnailBlob instanceof Blob
            ? p.thumbnailBlob
            : new Blob([p.thumbnailBlob as any], { type: (p.thumbnailBlob as any)?.type || 'image/jpeg' });
          const thumbUrl = URL.createObjectURL(tBlob);
          thumbUrlCacheRef.current.set(p.id, thumbUrl);
        } catch (err) {
          console.warn('[GalleryViewer] Thumbnail URL creation failed:', err);
        }
      }

      if (urlCacheRef.current.has(p.id)) return;

      try {
        const record = await photoRepository.getPhoto(p.id);
        if (isCancelled) return;

        const blobCandidate = record?.blob || p.fullBlob || p.thumbnailBlob;
        if (blobCandidate && !urlCacheRef.current.has(p.id)) {
          const blob = blobCandidate instanceof Blob
            ? blobCandidate
            : new Blob([blobCandidate as any], { type: (blobCandidate as any)?.type || 'image/jpeg' });
          const url = URL.createObjectURL(blob);
          urlCacheRef.current.set(p.id, url);
          if (p.id === photoId && record) {
            setActiveRecord(record);
          }
          setCacheTick((t) => t + 1);
        }
      } catch (err) {
        console.error('[GalleryViewer] Preload failed for photo:', p.id, err);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [currentIndex, photos, photoId]);

  useEffect(() => {
    return () => {
      for (const [, url] of urlCacheRef.current.entries()) {
        URL.revokeObjectURL(url);
      }
      urlCacheRef.current.clear();
      for (const [, url] of thumbUrlCacheRef.current.entries()) {
        URL.revokeObjectURL(url);
      }
      thumbUrlCacheRef.current.clear();
    };
  }, []);

  const currentUrl = urlCacheRef.current.get(photoId) || null;
  const currentThumbUrl = thumbUrlCacheRef.current.get(photoId) || null;
  const prevPhoto = currentIndex > 0 ? photos[currentIndex - 1] : null;
  const nextPhoto = currentIndex < photos.length - 1 ? photos[currentIndex + 1] : null;
  const prevUrl = prevPhoto ? urlCacheRef.current.get(prevPhoto.id) || null : null;
  const nextUrl = nextPhoto ? urlCacheRef.current.get(nextPhoto.id) || null : null;

  // ── Shared-Element Expand & Collapse Animation ──────────────────────────
  const [isExpanding, setIsExpanding] = useState(Boolean(sourceRect));
  const [isClosing, setIsClosing] = useState(false);
  const [collapseStyle, setCollapseStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (sourceRect) {
      const frame = requestAnimationFrame(() => {
        setIsExpanding(false);
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [sourceRect]);

  const handleClose = useCallback(() => {
    if (isClosing) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      onClose();
      return;
    }

    const thumbEl = document.querySelector(
      `[data-testid="gallery-thumbnail-${photoId}"]`
    ) as HTMLElement | null;

    if (thumbEl) {
      const targetRect = thumbEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const scaleX = targetRect.width / vw;
      const scaleY = targetRect.height / vh;
      const translateX = targetRect.left - (vw - targetRect.width) / 2;
      const translateY = targetRect.top - (vh - targetRect.height) / 2;

      setIsClosing(true);
      setCollapseStyle({
        transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
        opacity: 0,
        transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      });

      setTimeout(() => {
        onClose();
      }, 200);
    } else {
      setIsClosing(true);
      setCollapseStyle({
        opacity: 0,
        transition: 'opacity 150ms linear',
      });
      setTimeout(() => {
        onClose();
      }, 150);
    }
  }, [isClosing, photoId, onClose]);

  useFocusTrap(dialogRef, {
    isActive: true,
    onEscape: () => handleClose(),
  });

  // ── Full-Screen Swipe Carousel with Momentum ────────────────────────────
  const [dragOffset, setDragOffset] = useState(0);
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const pointerSamplesRef = useRef<{ x: number; time: number }[]>([]);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const handlePointerDown = (e: ReactPointerEvent) => {
    if (isClosing || isCompareMode) return;
    isDraggingRef.current = true;
    setIsTransitioning(false);
    startXRef.current = e.clientX;
    pointerSamplesRef.current = [{ x: e.clientX, time: performance.now() }];

    try {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // Non-critical fallback
    }
  };

  const handlePointerMove = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;

    const deltaX = e.clientX - startXRef.current;
    setDragOffset(deltaX);

    const now = performance.now();
    pointerSamplesRef.current.push({ x: e.clientX, time: now });
    if (pointerSamplesRef.current.length > 5) {
      pointerSamplesRef.current.shift();
    }
  };

  const handlePointerUp = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Non-critical fallback
    }

    const samples = pointerSamplesRef.current;
    let velocity = 0;
    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = last.time - first.time;
      if (dt > 8) {
        velocity = (last.x - first.x) / dt;
      }
    }

    const vw = window.innerWidth || 390;
    const threshold = vw * 0.2;

    setIsTransitioning(true);

    if ((dragOffset < -threshold || velocity < -0.3) && currentIndex < photos.length - 1) {
      setDragOffset(-vw);
      setTimeout(() => {
        onSelectPhoto(photos[currentIndex + 1].id);
        setDragOffset(0);
        setIsTransitioning(false);
      }, 200);
      return;
    }

    if ((dragOffset > threshold || velocity > 0.3) && currentIndex > 0) {
      setDragOffset(vw);
      setTimeout(() => {
        onSelectPhoto(photos[currentIndex - 1].id);
        setDragOffset(0);
        setIsTransitioning(false);
      }, 200);
      return;
    }

    setDragOffset(0);
  };

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setIsTransitioning(true);
      setDragOffset(window.innerWidth || 390);
      setTimeout(() => {
        onSelectPhoto(photos[currentIndex - 1].id);
        setDragOffset(0);
        setIsTransitioning(false);
      }, 200);
    }
  }, [currentIndex, photos, onSelectPhoto]);

  const handleNext = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      setIsTransitioning(true);
      setDragOffset(-(window.innerWidth || 390));
      setTimeout(() => {
        onSelectPhoto(photos[currentIndex + 1].id);
        setDragOffset(0);
        setIsTransitioning(false);
      }, 200);
    }
  }, [currentIndex, photos, onSelectPhoto]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlePrev, handleNext]);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    const timer = setTimeout(() => {
      setFeedbackMessage(null);
    }, 2400);
    return () => clearTimeout(timer);
  }, []);

  const handleToggleFavorite = useCallback(async () => {
    const nextFav = await photoRepository.toggleFavorite(photoId);
    useGalleryStore.getState().togglePhotoFavoriteInStore(photoId, nextFav);
    setActiveRecord((prev) => (prev ? { ...prev, isFavorite: nextFav } : prev));
    showFeedback(nextFav ? 'Favorited' : 'Unfavorited');
  }, [photoId, showFeedback]);

  const handleDownload = useCallback(async () => {
    if (isExportingRef.current) return;

    let blobToDownload =
      activeRecord?.blob || currentPhotoMeta?.fullBlob || currentPhotoMeta?.thumbnailBlob;

    if (!blobToDownload) {
      try {
        const record = await photoRepository.getPhoto(photoId);
        if (record?.blob) {
          blobToDownload = record.blob;
          setActiveRecord(record);
        }
      } catch (err) {
        console.error('[GalleryViewer] Failed to load photo for export:', err);
      }
    }

    if (!blobToDownload) return;

    isExportingRef.current = true;
    setIsExporting(true);

    try {
      const filename = activeRecord?.filename || `awwcam_${photoId}.jpg`;
      const res = await savePhotoToDevice({
        blob: blobToDownload,
        filename,
        title: filename,
      });

      if (!res.success) {
        showFeedback('Save failed');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('Saved to gallery');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('Photo saved');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('Photo opened');
      } else {
        showFeedback('Image downloaded');
      }
    } catch (err) {
      console.error('[GalleryViewer] Export photo failed:', err);
      showFeedback('Export failed');
    } finally {
      isExportingRef.current = false;
      setIsExporting(false);
    }
  }, [activeRecord, currentPhotoMeta, photoId, showFeedback]);

  const handleSyncPhoto = useCallback(async () => {
    if (isSyncingPhoto) return;
    setIsSyncingPhoto(true);
    showFeedback('Syncing…');

    try {
      const status = await syncEngine.syncNow();
      showFeedback(status.isAuthenticated === false ? 'Sign in to sync' : 'Sync completed');
    } catch (err: any) {
      showFeedback(getFriendlyErrorMessage(err?.message));
    } finally {
      setIsSyncingPhoto(false);
    }
  }, [isSyncingPhoto, showFeedback]);

  const [isDeleting, setIsDeleting] = useState(false);
  const [isAskingToDelete, setIsAskingToDelete] = useState(false);

  const handleDelete = useCallback(async () => {
    if (isDeleting) return;
    const idToDelete = photoId;
    const targetIndex = currentIndex;

    setIsDeleting(true);

    setTimeout(async () => {
      useGalleryStore.getState().removePhoto(idToDelete);

      const remainingPhotos = photos.filter((p) => p.id !== idToDelete);
      if (remainingPhotos.length === 0) {
        onClose();
      } else {
        const nextIndex = Math.min(targetIndex, remainingPhotos.length - 1);
        onSelectPhoto(remainingPhotos[nextIndex].id);
        setIsDeleting(false);
      }

      try {
        await photoRepository.deletePhoto(idToDelete);
        syncEngine.processQueue();
      } catch (err) {
        console.error('[GalleryViewer] Failed to delete photo from IndexedDB:', err);
      }
    }, 180);
  }, [isDeleting, photoId, currentIndex, photos, onSelectPhoto, onClose]);

  const displayWidth = activeRecord?.width || currentPhotoMeta?.width || 0;
  const displayHeight = activeRecord?.height || currentPhotoMeta?.height || 0;
  const displayRatio = activeRecord?.aspectRatioLabel || currentPhotoMeta?.aspectRatioLabel || activeRecord?.aspectRatio || currentPhotoMeta?.aspectRatio || '4:3';
  const displayFilter = activeRecord?.filterName || currentPhotoMeta?.filterName || (activeRecord?.filterId || currentPhotoMeta?.filterId || 'Normal').replace(/_/g, ' ');
  const displayFrame = activeRecord?.frameStyle || currentPhotoMeta?.frameStyle || 'No Frame';
  const displayGrainPreset = activeRecord?.grainPreset || currentPhotoMeta?.grainPreset || 'Clean';
  const displayGrainDensity = activeRecord?.grainDensity ?? currentPhotoMeta?.grainDensity ?? 0;
  const displayGrain = displayGrainDensity > 0 ? `${displayGrainPreset} (${displayGrainDensity}%)` : 'Clean';
  const displayDigicam = lookTitle(activeRecord?.digicamProfile || currentPhotoMeta?.digicamProfile || 'No look');
  const displayPhotoMode = activeRecord?.photoMode || currentPhotoMeta?.photoMode || 'Standard';
  const displayTimestamp = activeRecord?.timestamp || currentPhotoMeta?.timestamp || Date.now();
  const formattedDate = new Date(displayTimestamp).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const isFavorite = Boolean(activeRecord?.isFavorite ?? currentPhotoMeta?.isFavorite);
  const exif = activeRecord?.exifMetadata || currentPhotoMeta?.exifMetadata;
  const syncStatus = currentPhotoMeta?.syncStatus || 'LOCAL';

  return (
    <div
      ref={dialogRef}
      data-testid="gallery-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Full-size Photo Viewer"
      tabIndex={-1}
      className={`fixed inset-0 z-50 bg-background text-foreground flex flex-col select-none outline-none overflow-hidden viewer-cover-enter h-dvh-screen min-h-dvh-screen ${className}`}
      style={isClosing ? collapseStyle : undefined}
    >
      <header className="z-30 flex shrink-0 items-center gap-3 px-3 pb-2 pt-[calc(env(safe-area-inset-top)+0.625rem)] sm:px-5">
        <button
          type="button"
          onClick={handleClose}
          data-testid="viewer-back-btn"
          aria-label="Back to Gallery Grid"
          className={`${ROUND} bg-gray-800 text-foreground hover:bg-gray-700`}
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">{formattedDate}</p>
          <p data-testid="viewer-metadata" className="truncate text-[13px] tabular-nums text-gray-400">
            {displayDigicam} · {displayWidth}×{displayHeight} · {displayRatio}
          </p>
        </div>

        {isCloudSyncEnabled() && (
          <span data-testid="viewer-sync-badge" className="text-[13px] font-semibold text-gray-300">
            {syncStatus === 'SYNCED' ? (
              <span className="text-emerald-300">✓ Backed up</span>
            ) : syncStatus === 'UPLOADING' ? (
              'Backing up…'
            ) : syncStatus === 'FAILED' ? (
              <span className="text-rose-300">Backup failed</span>
            ) : (
              'Only here'
            )}
          </span>
        )}
        <p data-testid="viewer-index-counter" className="text-sm font-semibold tabular-nums text-gray-300">
          <span>{currentIndex >= 0 ? currentIndex + 1 : 1}</span>
          <span className="text-gray-500">/</span>
          <span>{photos.length}</span>
        </p>
      </header>

      {/* Center Image Swipe Track or Before/After Comparison */}
      <main
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex min-h-0 w-full flex-1 cursor-grab touch-none items-center justify-center overflow-hidden active:cursor-grabbing"
      >
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIndex <= 0}
          data-testid="viewer-prev-btn"
          aria-label="Previous photo"
          className={`${ROUND} absolute left-4 z-20 hidden bg-background/80 text-foreground hover:bg-gray-800 disabled:invisible sm:flex`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        {isCompareMode && rawPhotoUrl && currentUrl ? (
          <div className="w-full h-full p-4 sm:p-12">
            <BeforeAfterSlider rawSrc={rawPhotoUrl} processedSrc={currentUrl} />
          </div>
        ) : (
          <div
            className="relative w-full h-full flex items-center justify-center will-change-transform"
            style={{
              transform: `translate3d(${dragOffset}px, 0, 0)`,
              transition: isTransitioning
                ? 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)'
                : 'none',
            }}
          >
            {prevPhoto && (
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ transform: 'translate3d(-100%, 0, 0)' }}
              >
                {prevUrl && (
                  <img
                    src={prevUrl}
                    alt=""
                    className="w-full h-full object-contain select-none"
                  />
                )}
              </div>
            )}

            <div
              className={`w-full h-full flex items-center justify-center transition-all duration-180 ease-out ${
 isDeleting ? 'scale-90 opacity-0' : isExpanding ? 'scale-95 opacity-90' : 'scale-100 opacity-100'
 }`}
            >
              {(currentUrl || (isShowingOriginal && rawPhotoUrl)) ? (
                <img
                  src={isShowingOriginal && rawPhotoUrl ? rawPhotoUrl : (currentUrl || '')}
                  alt={`Photo ${photoId}`}
                  data-testid="viewer-main-image"
                  className="w-full h-full object-contain select-none"
                />
              ) : currentThumbUrl ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  <img
                    src={currentThumbUrl}
                    alt={`Loading Photo ${photoId}`}
                    className="w-full h-full object-contain filter blur-sm select-none opacity-80"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30">
                    <div className="w-8 h-8 border-2 border-gray-600 border-t-gray-100 rounded-full animate-spin mb-3" />
                    <span className="text-xs text-gray-300">Loading full size…</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-4">
                  <div className="w-8 h-8 border-2 border-gray-600 border-t-gray-100 rounded-full animate-spin mb-3" />
                  <span className="text-xs text-gray-400">Loading photo…</span>
                </div>
              )}
            </div>

            {nextPhoto && (
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                style={{ transform: 'translate3d(100%, 0, 0)' }}
              >
                {nextUrl && (
                  <img
                    src={nextUrl}
                    alt=""
                    className="w-full h-full object-contain select-none"
                  />
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleNext}
          disabled={currentIndex >= photos.length - 1}
          data-testid="viewer-next-btn"
          aria-label="Next photo"
          className={`${ROUND} absolute right-4 z-20 hidden bg-background/80 text-foreground hover:bg-gray-800 disabled:invisible sm:flex`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>

        {feedbackMessage && (
          <p
            data-testid="viewer-feedback"
            role="status"
            className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-foreground px-4 py-2 text-sm font-bold text-background shadow-scrim-lg"
          >
            {feedbackMessage}
          </p>
        )}

        {isExifOpen && (
          <aside
            data-testid="viewer-exif-drawer"
            aria-label="About this photo"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-x-2 bottom-2 z-30 max-h-[70%] cursor-auto overflow-y-auto rounded-3xl bg-surface p-5 shadow-scrim-lg sm:inset-x-auto sm:right-5 sm:w-80"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-bold">About this photo</h2>
              <button
                type="button"
                onClick={() => setIsExifOpen(false)}
                aria-label="Close"
                className={`-mr-2 h-11 w-11 cursor-pointer rounded-full text-gray-400 hover:text-white ${FOCUS}`}
              >
                ✕
              </button>
            </div>
            <dl data-testid="viewer-photo-metadata" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {(
                [
                  ['Name', exif?.title || activeRecord?.filename || photoId],
                  ['Size', `${displayWidth}×${displayHeight} (${displayRatio})`],
                  ['Look', displayDigicam],
                  ['Filter', displayFilter],
                  ['Effect', displayPhotoMode],
                  ['Frame', displayFrame],
                  ['Grain', displayGrain],
                  ['Camera', [exif?.make, exif?.model].filter(Boolean).join(' ')],
                  ['Lens', exif?.lensModel],
                  [
                    'Exposure',
                    [
                      exif?.focalLengthMm ? `${exif.focalLengthMm}mm` : null,
                      exif?.apertureFNumber ? `f/${exif.apertureFNumber}` : null,
                      exif?.shutterSpeedDisplay || null,
                      exif?.iso ? `ISO ${exif.iso}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  ],
                  ['Caption', exif?.caption],
                  ['Tags', exif?.tags?.map((tag) => `#${tag}`).join(' ')],
                ] as const
              )
                .filter(([, value]) => value)
                .map(([name, value]) => (
                  <Fragment key={name}>
                    <dt className="text-gray-400">{name}</dt>
                    <dd className="min-w-0 break-words text-foreground">{value}</dd>
                  </Fragment>
                ))}
            </dl>
          </aside>
        )}
      </main>

      <footer className="z-30 shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] pt-3">
        {isAskingToDelete ? (
          <div role="alertdialog" aria-label="Delete this photo?" className="mx-auto w-full max-w-xl text-center">
            <p className="mb-3 text-base font-semibold">Delete this photo? You can’t get it back.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsAskingToDelete(false)}
                data-testid="viewer-delete-cancel-btn"
                autoFocus
                className={`${ACTION} flex-1 bg-gray-800 text-foreground hover:bg-gray-700`}
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAskingToDelete(false);
                  void handleDelete();
                }}
                data-testid="viewer-delete-confirm-btn"
                className={`${ACTION} flex-1 bg-rose-300 text-ink hover:brightness-110`}
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <div role="toolbar" aria-label="Photo Actions" className="mx-auto flex w-full max-w-xl flex-col gap-3">
            <div className="flex justify-around sm:justify-center sm:gap-4">
              <Tool
                testId="viewer-favorite-btn"
                label={isFavorite ? 'Faved' : 'Fave'}
                ariaLabel={isFavorite ? 'Remove favorite' : 'Mark favorite'}
                icon="star"
                isOn={isFavorite}
                onClick={() => void handleToggleFavorite()}
              />
              {rawPhotoUrl && (
                <>
                  <Tool
                    testId="viewer-compare-btn"
                    label="Compare"
                    ariaLabel="Compare original and edited with wipe slider"
                    icon="compare"
                    isOn={isCompareMode}
                    onClick={() => {
                      setIsShowingOriginal(false);
                      setIsCompareMode((prev) => !prev);
                    }}
                  />
                  <Tool
                    testId="viewer-toggle-original-btn"
                    label="Original"
                    ariaLabel="Toggle between original pristine capture and edited variation"
                    icon="original"
                    isOn={isShowingOriginal}
                    onClick={() => {
                      setIsCompareMode(false);
                      setIsShowingOriginal((prev) => !prev);
                    }}
                  />
                </>
              )}
              <Tool
                testId="viewer-exif-btn"
                label="Info"
                ariaLabel="About this photo"
                icon="info"
                isOn={isExifOpen}
                onClick={() => setIsExifOpen((prev) => !prev)}
              />
              {isCloudSyncEnabled() && syncStatus !== 'SYNCED' && (
                <Tool
                  testId="viewer-sync-btn"
                  label={isSyncingPhoto ? 'Backing up' : 'Back up'}
                  ariaLabel="Sync photo to cloud"
                  icon="cloud"
                  disabled={isSyncingPhoto}
                  onClick={handleSyncPhoto}
                />
              )}
              {onOpenInStudio && (
                <Tool
                  testId="viewer-edit-studio-btn"
                  label="Studio"
                  ariaLabel="Open in the Studio"
                  icon="studio"
                  className="max-lg:hidden"
                  onClick={() => onOpenInStudio(photoId)}
                />
              )}
              <Tool
                testId="viewer-delete-btn"
                label="Delete"
                ariaLabel="Delete photo"
                icon="trash"
                onClick={() => setIsAskingToDelete(true)}
              />
            </div>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isExporting || isDeleting}
              data-testid="viewer-download-btn"
              aria-label={canShare ? 'Save photo to device' : 'Download full resolution photo'}
              className={`${ACTION} w-full bg-accent-deep text-white hover:brightness-110`}
            >
              {canShare ? (isExporting ? 'Saving…' : 'Save or share') : isExporting ? 'Downloading…' : 'Download'}
            </button>
          </div>
        )}
      </footer>
    </div>
  );
};
