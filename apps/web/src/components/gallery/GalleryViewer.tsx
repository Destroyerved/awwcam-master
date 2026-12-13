import { useState, useEffect, useCallback, useMemo, useRef, type FC, type PointerEvent as ReactPointerEvent } from 'react';
import { PhotoMetadata } from '../../types/gallery';
import { photoRepository } from '../../storage/photoRepository';
import { useGalleryStore } from '../../stores/galleryStore';
import { StoredPhotoRecord } from '../../storage/db';
import { syncEngine } from '../../services/api/syncEngine';
import { isCloudSyncEnabled } from '../../services/api/syncConfig';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useCanShareFiles, savePhotoToDevice } from '../../utils/fileSaver';
import { getFriendlyErrorMessage } from '../../utils/errorMessages';
import { BeforeAfterSlider } from '../review/BeforeAfterSlider';

export interface GalleryViewerProps {
  photoId: string;
  photos: PhotoMetadata[];
  sourceRect?: { top: number; left: number; width: number; height: number } | null;
  onClose: () => void;
  onSelectPhoto: (id: string) => void;
  onOpenInStudio?: (photoId: string) => void;
  className?: string;
}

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
    showFeedback(nextFav ? 'FAVORITED' : 'UNFAVORITED');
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
        showFeedback('SAVE FAILED');
      } else if (res.method === 'saved_to_gallery') {
        showFeedback('SAVED TO GALLERY');
      } else if (res.method === 'shared') {
        if (!res.cancelled) {
          showFeedback('PHOTO SAVED');
        }
      } else if (res.method === 'opened_in_tab') {
        showFeedback('PHOTO OPENED');
      } else {
        showFeedback('IMAGE DOWNLOADED');
      }
    } catch (err) {
      console.error('[GalleryViewer] Export photo failed:', err);
      showFeedback('EXPORT FAILED');
    } finally {
      isExportingRef.current = false;
      setIsExporting(false);
    }
  }, [activeRecord, currentPhotoMeta, photoId, showFeedback]);

  const handleSyncPhoto = useCallback(async () => {
    if (isSyncingPhoto) return;
    setIsSyncingPhoto(true);
    showFeedback('SYNCING…');

    try {
      const status = await syncEngine.syncNow();
      showFeedback(status.isAuthenticated === false ? 'SIGN IN TO SYNC' : 'SYNC COMPLETED');
    } catch (err: any) {
      showFeedback(getFriendlyErrorMessage(err?.message));
    } finally {
      setIsSyncingPhoto(false);
    }
  }, [isSyncingPhoto, showFeedback]);

  const [isDeleting, setIsDeleting] = useState(false);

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
  const displayFilter = activeRecord?.filterName || currentPhotoMeta?.filterName || (activeRecord?.filterId || currentPhotoMeta?.filterId || 'NORMAL').replace(/_/g, ' ').toUpperCase();
  const displayFrame = activeRecord?.frameStyle || currentPhotoMeta?.frameStyle || 'No Frame';
  const displayGrainPreset = activeRecord?.grainPreset || currentPhotoMeta?.grainPreset || 'Clean';
  const displayGrainDensity = activeRecord?.grainDensity ?? currentPhotoMeta?.grainDensity ?? 0;
  const displayGrain = displayGrainDensity > 0 ? `${displayGrainPreset} (${displayGrainDensity}%)` : 'Clean';
  const displayDigicam = activeRecord?.digicamProfile || currentPhotoMeta?.digicamProfile || 'Standard';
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
      className={`fixed inset-0 z-50 bg-black/95 flex flex-col justify-between select-none overflow-hidden viewer-cover-enter h-dvh-screen min-h-dvh-screen ${className}`}
      style={isClosing ? collapseStyle : undefined}
    >
      {/* Top Header HUD Bar */}
      <header className="absolute top-0 left-0 right-0 p-safe pt-3 sm:pt-4 px-3 sm:px-4 flex items-center justify-between pointer-events-none z-30">
        <button
          type="button"
          onClick={handleClose}
          data-testid="viewer-back-btn"
          aria-label="Back to Gallery Grid"
          className="pointer-events-auto bg-gray-950/85 border border-gray-800 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim hud-label text-xs tracking-hud text-gray-200 hover:text-white transition-fade-120 cursor-pointer rounded-none"
        >
          ← BACK
        </button>

        <div className="pointer-events-auto flex items-center space-x-2">
          {feedbackMessage && (
            <span
              data-testid="viewer-feedback"
              className="bg-accent/20 border border-accent text-accent px-2.5 py-1 hud-label text-xs tracking-hud animate-in fade-in duration-150"
            >
              {feedbackMessage}
            </span>
          )}

          {isCloudSyncEnabled() && (
            <div
              data-testid="viewer-sync-badge"
              className="bg-gray-950/85 border border-gray-800 px-2.5 py-1.5 backdrop-blur-sm shadow-scrim font-mono text-xs text-gray-300 hud-label tracking-hud flex items-center space-x-1"
            >
              {syncStatus === 'SYNCED' ? (
                <span className="text-emerald-400">✓ SYNCED</span>
              ) : syncStatus === 'UPLOADING' ? (
                <span className="text-sky-400 animate-pulse">↻ SYNCING</span>
              ) : syncStatus === 'FAILED' ? (
                <span className="text-rose-400">▲ FAILED</span>
              ) : (
                <span className="text-gray-400">● LOCAL</span>
              )}
            </div>
          )}

          <div
            data-testid="viewer-index-counter"
            className="bg-gray-950/85 border border-gray-800 px-2.5 py-1.5 backdrop-blur-sm shadow-scrim font-tabular text-xs text-gray-300 hud-label tracking-hud"
          >
            <span className="text-gray-100 font-bold">{currentIndex >= 0 ? currentIndex + 1 : 1}</span>
            <span className="text-gray-500 mx-1">/</span>
            <span className="text-gray-400">{photos.length}</span>
          </div>

          <div
            data-testid="viewer-photo-metadata"
            className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 backdrop-blur-sm shadow-scrim font-mono text-xs text-gray-300 hidden lg:flex items-center space-x-3 hud-label tracking-hud"
          >
            <div><span className="text-gray-500">FORMAT:</span> <span className="text-gray-100 font-bold">{displayRatio}</span></div>
            <div><span className="text-gray-500">FRAME:</span> <span className="text-amber-300">{displayFrame}</span></div>
            <div><span className="text-gray-500">GRAIN:</span> <span className="text-amber-300">{displayGrain}</span></div>
            <div><span className="text-gray-500">PROFILE:</span> <span className="text-cyan-300">{displayDigicam}</span></div>
            <div><span className="text-gray-500">MODE:</span> <span className="text-emerald-300">{displayPhotoMode}</span></div>
            <div><span className="text-gray-500">FILTER:</span> <span className="text-purple-300">{displayFilter}</span></div>
          </div>

          <div
            data-testid="viewer-metadata"
            className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 backdrop-blur-sm shadow-scrim font-tabular text-xs text-gray-300 hud-label tracking-hud hidden sm:flex items-center"
          >
            <span className="text-gray-100">{displayWidth}×{displayHeight}</span>
            <span className="text-gray-500 mx-1.5">|</span>
            <span className="text-gray-200 uppercase">{displayRatio}</span>
            <span className="text-gray-500 mx-1.5">|</span>
            <span className="text-gray-400 uppercase">{displayFilter.replace(/_/g, ' ').toUpperCase()}</span>
            <span className="text-gray-500 mx-1.5">|</span>
            <span className="text-gray-400">{formattedDate}</span>
          </div>
        </div>
      </header>

      {/* Center Image Swipe Track or Before/After Comparison */}
      <main
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0A0A0A] touch-none cursor-grab active:cursor-grabbing"
      >
        <button
          type="button"
          onClick={handlePrev}
          disabled={currentIndex <= 0}
          data-testid="viewer-prev-btn"
          aria-label="Previous photo"
          className={`absolute left-4 z-20 p-3 bg-gray-950/80 border border-gray-800 text-gray-200 backdrop-blur-sm transition-fade-120 cursor-pointer shadow-scrim ${
            currentIndex <= 0 ? 'opacity-20 cursor-not-allowed pointer-events-none' : 'hover:bg-gray-900 hover:text-white'
          }`}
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
                    <span className="hud-label text-xs tracking-hud text-gray-300">DEVELOPING FULL RES…</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-4">
                  <div className="w-8 h-8 border-2 border-gray-600 border-t-gray-100 rounded-full animate-spin mb-3" />
                  <span className="hud-label text-xs tracking-hud text-gray-400">DEVELOPING PHOTO…</span>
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
          className={`absolute right-4 z-20 p-3 bg-gray-950/80 border border-gray-800 text-gray-200 backdrop-blur-sm transition-fade-120 cursor-pointer shadow-scrim ${
            currentIndex >= photos.length - 1 ? 'opacity-20 cursor-not-allowed pointer-events-none' : 'hover:bg-gray-900 hover:text-white'
          }`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </button>

        {/* EXIF & Photo Info Drawer */}
        {isExifOpen && (
          <aside
            data-testid="viewer-exif-drawer"
            className="absolute right-3 sm:right-6 top-16 bottom-20 w-72 bg-black/92 border border-white/15 p-4 z-30 overflow-y-auto font-mono text-[10px] space-y-3 pointer-events-auto"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-bold tracking-widest uppercase text-white">EXIF &amp; RECIPE</span>
              <button
                type="button"
                onClick={() => setIsExifOpen(false)}
                className="text-gray-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5 text-gray-300">
              <div><span className="text-gray-500">TITLE:</span> {exif?.title || activeRecord?.filename || photoId}</div>
              <div><span className="text-gray-500">DIMENSIONS:</span> {displayWidth}×{displayHeight} ({displayRatio})</div>
              <div><span className="text-gray-500">PROFILE:</span> {displayDigicam}</div>
              <div><span className="text-gray-500">FILTER:</span> {displayFilter}</div>
              <div><span className="text-gray-500">FRAME:</span> {displayFrame}</div>
              <div><span className="text-gray-500">CAMERA:</span> {[exif?.make, exif?.model].filter(Boolean).join(' ') || 'Web Sensor'}</div>
              {exif?.lensModel && <div><span className="text-gray-500">LENS:</span> {exif.lensModel}</div>}
              {(exif?.iso || exif?.shutterSpeedDisplay || exif?.apertureFNumber || exif?.focalLengthMm) && (
                <div className="pt-1 border-t border-white/10 text-amber-300">
                  {[
                    exif.focalLengthMm ? `${exif.focalLengthMm}mm` : null,
                    exif.apertureFNumber ? `f/${exif.apertureFNumber}` : null,
                    exif.shutterSpeedDisplay || null,
                    exif.iso ? `ISO ${exif.iso}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {exif?.caption && <div className="pt-1 text-gray-400">{exif.caption}</div>}
              {exif?.tags && exif.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {exif.tags.map((tag) => (
                    <span key={tag} className="px-1.5 py-0.5 bg-white/5 border border-white/10 text-[9px]">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </main>

      {/* Bottom Actions Bar */}
      <footer className="absolute bottom-0 left-0 right-0 pb-safe mb-4 sm:mb-6 px-2 flex items-center justify-center pointer-events-none z-30">
        <div
          role="toolbar"
          aria-label="Photo Actions"
          className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 bg-gray-950/90 border border-gray-800 p-1.5 backdrop-blur-md shadow-scrim"
        >
          <button
            type="button"
            onClick={handleDelete}
            data-testid="viewer-delete-btn"
            aria-label="Delete photo"
            className="px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-red-400 hover:text-red-300 hover:bg-red-950/30 border border-transparent hover:border-red-900/50 transition-fade-120 cursor-pointer rounded-none"
          >
            DELETE
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFavorite()}
            data-testid="viewer-favorite-btn"
            aria-label={isFavorite ? 'Remove favorite' : 'Mark favorite'}
            aria-pressed={isFavorite}
            className={`px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
              isFavorite
                ? 'bg-amber-400/20 border-amber-400 text-amber-300 font-bold'
                : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
            }`}
          >
            {isFavorite ? '★ FAV' : '☆ FAV'}
          </button>

          <button
            type="button"
            onClick={() => setIsExifOpen((prev) => !prev)}
            data-testid="viewer-exif-btn"
            aria-label="Toggle EXIF info drawer"
            className={`px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
              isExifOpen
                ? 'bg-white/15 border-white/30 text-white font-bold'
                : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
            }`}
          >
            EXIF
          </button>

          {onOpenInStudio && (
            <button
              type="button"
              onClick={() => onOpenInStudio(photoId)}
              data-testid="viewer-edit-studio-btn"
              className="px-3 py-2 min-h-[44px] sm:min-h-[38px] hidden lg:flex items-center hud-label text-xs tracking-hud uppercase text-cyan-300 hover:text-cyan-200 border border-transparent hover:border-cyan-900/50 transition-fade-120 cursor-pointer rounded-none"
            >
              STUDIO
            </button>
          )}

          {isCloudSyncEnabled() && syncStatus !== 'SYNCED' && (
            <button
              type="button"
              onClick={handleSyncPhoto}
              disabled={isSyncingPhoto}
              data-testid="viewer-sync-btn"
              aria-label="Sync photo to cloud"
              className="px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase text-sky-300 hover:text-sky-200 hover:bg-sky-950/30 border border-transparent hover:border-sky-900/50 transition-fade-120 cursor-pointer rounded-none disabled:opacity-50"
            >
              {isSyncingPhoto ? 'SYNCING…' : '☁ SYNC'}
            </button>
          )}

          {rawPhotoUrl && (
            <>
              <button
                type="button"
                onClick={() => setIsCompareMode((prev) => !prev)}
                data-testid="viewer-compare-btn"
                aria-label="Compare original and edited with wipe slider"
                className={`px-3 py-2 min-h-[44px] sm:min-h-[38px] hidden sm:flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                  isCompareMode
                    ? 'bg-cyan-400 text-black font-bold border-cyan-400'
                    : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                }`}
              >
                COMPARE
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCompareMode(false);
                  setIsShowingOriginal((prev) => !prev);
                }}
                data-testid="viewer-toggle-original-btn"
                aria-label="Toggle between original pristine capture and edited variation"
                className={`px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer rounded-none ${
                  isShowingOriginal
                    ? 'bg-amber-400 text-black font-bold border-amber-400'
                    : 'text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                }`}
              >
                {isShowingOriginal ? 'ORIGINAL' : 'RESTORE / ORIGINAL'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting || isDeleting}
            data-testid="viewer-download-btn"
            aria-label={canShare ? 'Save photo to device' : 'Download full resolution photo'}
            className="px-4 py-2 min-h-[44px] sm:min-h-[38px] flex items-center hud-label text-xs tracking-hud uppercase bg-gray-100 text-gray-950 font-bold hover:bg-white border border-gray-100 transition-fade-120 cursor-pointer rounded-none disabled:opacity-75"
          >
            {isExporting ? (canShare ? 'SAVING…' : 'DOWNLOADING…') : (canShare ? 'SAVE' : 'DOWNLOAD')}
          </button>
        </div>
      </footer>
    </div>
  );
};
