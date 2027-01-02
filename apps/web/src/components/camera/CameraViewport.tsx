import {
  forwardRef,
  useRef,
  useImperativeHandle,
  useState,
  useEffect,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  CameraView,
  type CameraViewHandle,
  CountdownOverlay,
  FlashOverlay,
  CameraDateStamp,
  FramingGuide,
} from './index';
import { CameraFacingMode } from '../../types/camera';
import { useCaptureStore } from '../../stores/captureStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useViewfinderStore } from '../../stores/viewfinderStore';
import { favoritesFirst, lookName } from '../../digicams/looks';
import { useUIStore } from '../../stores/uiStore';
import { ALL_FILM_PROFILES, CAMERAS, findDigicamById } from '../../digicams/registry';
import {
  applyTrackConstraint,
  inspectTrackCapabilities,
} from '../../capabilities/browserCapabilities';
import { getZoomRange, useCameraStore } from '../../stores/cameraStore';
import { zoomFromPinch, formatZoom } from '../../camera/zoom';
import { canTapToFocus, focusAt, screenToCameraPoint } from '../../camera/focus';
import { LiveFrameOverlay } from './LiveFrameOverlay';
import { ViewfinderGuidesOverlay } from './ViewfinderGuidesOverlay';
import { useViewfinderLayout } from '../../hooks/useViewfinderLayout';

export interface CameraViewportProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  videoRef?: RefObject<CameraViewHandle>;
}

export const CameraViewport = forwardRef<CameraViewHandle, CameraViewportProps>(
  ({ stream, facingMode = 'environment', className = '', videoRef }, ref) => {
    const localRef = useRef<CameraViewHandle>(null);
    const aspectRatio = useCaptureStore((state) => state.aspectRatio);
    const activeDigicamId = useDigicamStore((state) => state.activeDigicamId);
    const setActiveDigicamId = useDigicamStore((state) => state.setActiveDigicamId);
    const customProfiles = useDigicamStore((state) => state.customProfiles);
    const favoriteIds = useDigicamStore((state) => state.favoriteProfileIds);
    const activeSidebar = useUIStore((state) => state.activeSidebar);
    const activePanel = useUIStore((state) => state.activePanel);
    const mirrorSelfies = useCameraStore((state) => state.mirrorSelfies);

    const [swipeBadge, setSwipeBadge] = useState<string | null>(null);
    const [focusReticle, setFocusReticle] = useState<{ x: number; y: number } | null>(null);
    const [zoomFeedback, setZoomFeedback] = useState<string | null>(null);

    const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
    const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
    const reticleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const badgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useImperativeHandle(ref, () => localRef.current!, []);
    useImperativeHandle(videoRef, () => localRef.current!, []);

    // The video element exists from the first render on, but refs are only set after it.
    const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
    useEffect(() => setVideoElement(localRef.current?.getVideoElement?.() ?? null), []);
    const layout = useViewfinderLayout(videoElement);
    const feed = layout?.feed;
    const setPicture = useViewfinderStore((state) => state.setPicture);
    useEffect(() => setPicture(layout?.frame ?? layout?.feed ?? null), [layout, setPicture]);

    useEffect(() => {
      return () => {
        if (reticleTimerRef.current) clearTimeout(reticleTimerRef.current);
        if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
      };
    }, []);

    const showBadgeToast = (text: string) => {
      if (badgeTimerRef.current) clearTimeout(badgeTimerRef.current);
      setSwipeBadge(text);
      badgeTimerRef.current = setTimeout(() => setSwipeBadge(null), 1500);
    };

    const cycleFilmProfile = (delta: 1 | -1) => {
      // The same pictures in the same order as the strip below: cameras while one is in use, else looks
      const list = favoritesFirst(
        findDigicamById(activeDigicamId, customProfiles)?.camera ? CAMERAS : [...ALL_FILM_PROFILES, ...customProfiles],
        favoriteIds
      );
      if (list.length === 0) return;
      const idx = list.findIndex((p) => p.id === activeDigicamId);
      const nextIdx =
        idx < 0 ? 0 : (idx + delta + list.length) % list.length;
      const next = list[nextIdx];
      setActiveDigicamId(next.id);
      showBadgeToast(lookName(next));
    };

    const handleTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
      if (activeSidebar !== 'none' || activePanel !== 'none') return;

      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const storeZoom = useCameraStore.getState().zoom;
        pinchStartRef.current = {
          dist: Math.hypot(dx, dy),
          zoom: storeZoom,
        };
        touchStartRef.current = null;
        return;
      }

      if (e.touches.length === 1) {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          time: Date.now(),
        };
      }
    };

    const handleTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
      if (e.touches.length === 2 && pinchStartRef.current) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (pinchStartRef.current.dist > 10) {
          const { capabilities, setZoom } = useCameraStore.getState();
          const range = getZoomRange(capabilities);
          const nextZoom = zoomFromPinch(
            pinchStartRef.current.zoom,
            pinchStartRef.current.dist,
            dist,
            range
          );
          setZoom(nextZoom);
          setZoomFeedback(formatZoom(nextZoom));
        }
      }
    };

    const handleTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
      if (pinchStartRef.current) {
        pinchStartRef.current = null;
        setTimeout(() => setZoomFeedback(null), 900);
        return;
      }

      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || e.changedTouches.length === 0) return;

      const endTouch = e.changedTouches[0];
      const dx = endTouch.clientX - start.x;
      const dy = endTouch.clientY - start.y;
      const dt = Date.now() - start.time;

      // Horizontal swipe switches film/digicam profile
      if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 650) {
        cycleFilmProfile(dx < 0 ? 1 : -1);
      }
    };

    const handleViewfinderTap = (e: ReactMouseEvent<HTMLDivElement>) => {
      if (activeSidebar !== 'none' || activePanel !== 'none') return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const shown = feed ?? { left: 0, top: 0, width: rect.width, height: rect.height };
      const feedX = x - shown.left;
      const feedY = y - shown.top;
      if (feedX < 0 || feedY < 0 || feedX > shown.width || feedY > shown.height) return;

      const track = stream?.getVideoTracks?.()[0];
      const trackCaps = inspectTrackCapabilities(track);
      const storeCaps = useCameraStore.getState().capabilities;
      const canFocus = canTapToFocus(storeCaps) || trackCaps.supportsPointsOfInterest;
      if (!canFocus) return;

      setFocusReticle({ x, y });
      if (reticleTimerRef.current) clearTimeout(reticleTimerRef.current);
      reticleTimerRef.current = setTimeout(() => setFocusReticle(null), 1100);

      const videoEl = localRef.current?.getVideoElement?.();
      const renderer = localRef.current?.getRenderer?.() as { getDigitalZoom?: () => number } | null;
      const point = screenToCameraPoint(
        { x: feedX, y: feedY },
        { width: shown.width, height: shown.height },
        {
          width: videoEl?.videoWidth || rect.width,
          height: videoEl?.videoHeight || rect.height,
        },
        {
          digitalZoom: renderer?.getDigitalZoom?.() ?? 1,
          mirrored: facingMode === 'user' && mirrorSelfies,
        }
      );

      if (track) {
        if (canTapToFocus(storeCaps)) {
          void focusAt(track, storeCaps, point);
        } else {
          void applyTrackConstraint(track, { pointsOfInterest: [point] });
        }
      }
    };

    return (
      <div
        className={`camera-viewport-fullscreen w-full h-full pointer-events-auto select-none z-0 bg-background ${className}`}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100dvh',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleViewfinderTap}
        data-testid="camera-viewport"
      >
        <FlashOverlay />
        <CameraView
          ref={localRef}
          stream={stream}
          facingMode={facingMode}
          paused={false}
          feedBox={feed}
          pictureBox={layout?.frame}
          className="w-full h-full"
        />
        <FramingGuide videoElement={videoElement} />
        {aspectRatio === 'original' && feed && (
          <>
            <LiveFrameOverlay frameBounds={feed} />
            <ViewfinderGuidesOverlay frameBounds={feed} />
            {/* Every other format shows the date imprint inside its frame */}
            <div className="pointer-events-none absolute z-20" style={{ left: feed.left, top: feed.top, width: feed.width, height: feed.height }}>
              <CameraDateStamp width={feed.width} height={feed.height} />
            </div>
          </>
        )}
        <CountdownOverlay />

        {/* Tap-to-focus / metering reticle */}
        {focusReticle && (
          <div
            data-testid="tap-focus-reticle"
            className="absolute w-14 h-14 -translate-x-1/2 -translate-y-1/2 pointer-events-none border border-accent shadow-[0_0_12px_rgba(251,191,36,0.35)] animate-in zoom-in-75 duration-150 z-20"
            style={{ left: focusReticle.x, top: focusReticle.y }}
            aria-hidden="true"
          >
            <span className="absolute -top-0.5 -left-0.5 w-2 h-2 border-t-2 border-l-2 border-accent" />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 border-t-2 border-r-2 border-accent" />
            <span className="absolute -bottom-0.5 -left-0.5 w-2 h-2 border-b-2 border-l-2 border-accent" />
            <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 border-b-2 border-r-2 border-accent" />
          </div>
        )}

        {/* Name of the look you swiped to, or how far you zoomed in */}
        {(swipeBadge || zoomFeedback) && (
          <div
            data-testid="viewport-gesture-badge"
            role="status"
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display text-2xl font-bold text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]"
            style={{ left: feed ? feed.left + feed.width / 2 : '50%', top: feed ? feed.top + feed.height / 2 : '40%' }}
          >
            {zoomFeedback ?? swipeBadge}
          </div>
        )}
      </div>
    );
  }
);

CameraViewport.displayName = 'CameraViewport';
