import { useRef, useEffect, useCallback } from 'react';
import { CameraView, PermissionGate, CountdownOverlay, FlashOverlay, FirstTimeHint, DatamoshHint } from './components/camera';
import type { CameraViewHandle } from './components/camera';
import {
  DeviceSwitcher,
  AspectRatioControl,
  TimerControl,
  ShutterButton,
  PrimaryImageControls,
  CameraStateSummary,
} from './components/controls';
import {
  PhotoModeTrigger,
  PhotoModeSidebar,
} from './components/photoModes';
import { ReviewScreen } from './components/review';
import { GalleryView } from './components/gallery';
import { LandingView } from './components/landing';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { useFullscreen } from './hooks/useFullscreen';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';

const IDLE_TIMEOUT_MS = 3500;

export default function App() {
  usePreferencesSync();

  const currentScreen = useUIStore((state) => state.currentScreen);

  const {
    stream,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    facingMode,
    retry,
    useVirtualCamera,
    switchDevice,
    toggleFacing,
  } = useCameraStream({ enabled: currentScreen === 'camera' });

  const {
    activePanel,
    togglePanel,
    closeAllPanels,
    setCurrentScreen,
    setSkipLanding,
    isPhotoModeSidebarOpen,
  } = useUIStore();
  const { timerMode, flowState, lastCapturedResult, aspectRatio } = useCaptureStore();

  const { isFullscreen, isSupported: isFsSupported, toggleFullscreen } = useFullscreen();

  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';
  const isGalleryOpen = activePanel === 'gallery';

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameraViewRef = useRef<CameraViewHandle>(null);

  // ── Idle-Fade "Clean View" ──────────────────────────────────────────
  const resetIdleTimer = useCallback(() => {
    useUIStore.getState().setHudVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      useUIStore.getState().setHudVisible(false);
    }, IDLE_TIMEOUT_MS);
  }, []);

  const isHudVisible = useUIStore((state) => state.hudVisible);

  useEffect(() => {
    if (currentScreen !== 'camera') return;

    // Don't fade while panels, overlays, or sidebars are open
    const hasOverlay =
      activePanel !== 'none' ||
      isPhotoModeSidebarOpen ||
      flowState === 'reviewing' ||
      isGalleryOpen;

    if (hasOverlay) {
      useUIStore.getState().setHudVisible(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }

    resetIdleTimer();

    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetIdleTimer, { passive: true }));

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [currentScreen, activePanel, isPhotoModeSidebarOpen, flowState, isGalleryOpen, resetIdleTimer]);

  // Global Escape keydown handler
  useEffect(() => {
    if (currentScreen !== 'camera') return;

    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isPhotoModeSidebarOpen) {
          useUIStore.getState().setPhotoModeSidebarOpen(false);
        } else if (activePanel !== 'none') {
          closeAllPanels();
        } else if (!lastCapturedResult) {
          setCurrentScreen('landing');
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [currentScreen, activePanel, isPhotoModeSidebarOpen, lastCapturedResult, closeAllPanels, setCurrentScreen]);

  // 1. Top-Level Entry Screen: Art-Directed Camera Cabinet
  if (currentScreen === 'landing') {
    return (
      <main className="fixed inset-0 w-full h-full h-dvh-screen min-h-dvh-screen overflow-y-auto bg-[#0A0A0A] select-none">
        <LandingView
          onEnterCamera={({ dontShowAgain } = {}) => {
            if (dontShowAgain) {
              setSkipLanding(true);
            }
            setCurrentScreen('camera');
          }}
        />
      </main>
    );
  }

  return (
    <main className="fixed inset-0 w-full h-full h-dvh-screen min-h-dvh-screen overflow-hidden bg-background text-foreground select-none flex items-center justify-center">
      {/* Full-Frame Flash Overlay */}
      <FlashOverlay />

      <PermissionGate
        status={status}
        errorMessage={errorMessage}
        onRetry={retry}
        onUseDemoSensor={useVirtualCamera}
      >
        {/* Active Viewport Container: Edge-to-Edge live camera stream */}
        <div
          className={`fixed inset-0 w-full h-full flex items-center justify-center overflow-hidden transition-all duration-300 ${
            isGalleryOpen ? 'opacity-25 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
          }`}
        >
          <CameraView
            ref={cameraViewRef}
            stream={stream}
            facingMode={facingMode}
            paused={isGalleryOpen}
            className="w-full h-full"
          />

          {/* Countdown Numerals Overlay */}
          <CountdownOverlay />

          {/* ── TOP CONTROL BAR (Minimal & Structural) ────────────────── */}
          <div
            className="absolute top-0 left-0 right-0 pt-[max(0.75rem,env(safe-area-inset-top))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between pointer-events-none z-20"
            style={{
              opacity: isHudVisible ? 1 : 0.1,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* Left Cluster: Back to Cabinet & Brand */}
            <div className="flex items-center space-x-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => setCurrentScreen('landing')}
                data-testid="back-to-world-btn"
                aria-label="Return to Camera Collection"
                className="px-2.5 py-1 sm:px-3 sm:py-1.5 min-h-[38px] flex items-center space-x-1.5 justify-center font-mono text-xs tracking-hud uppercase border bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900 transition-all cursor-pointer outline-none shadow-sm"
              >
                <span>←</span>
                <span>CAMERAS</span>
              </button>

              <span className="hidden sm:inline-block font-mono text-[10px] tracking-widest text-gray-400 uppercase">
                AWWCAM
              </span>
            </div>

            {/* Right Cluster: Aspect Ratio, Timer, Lens Switcher, Gallery, Fullscreen */}
            <div className="flex items-center space-x-1.5 pointer-events-auto">
              {/* Aspect Ratio Button */}
              <button
                type="button"
                onClick={() => togglePanel('aspect_ratio')}
                data-testid="toggle-ratio-btn"
                aria-label="Change aspect ratio"
                className={`px-2.5 py-1 min-h-[38px] flex items-center font-mono text-xs tracking-hud uppercase border transition-all cursor-pointer ${
                  isRatioOpen
                    ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold'
                    : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600'
                }`}
              >
                {aspectRatio}
              </button>

              {/* Timer Button */}
              <button
                type="button"
                onClick={() => togglePanel('timer')}
                data-testid="top-timer-btn"
                aria-label="Capture Timer"
                className={`px-2.5 py-1 min-h-[38px] flex items-center font-mono text-xs tracking-hud uppercase border transition-all cursor-pointer ${
                  isTimerOpen || timerMode > 0
                    ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold'
                    : 'bg-black/80 border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-600'
                }`}
              >
                {timerMode > 0 ? `${timerMode}S` : 'TIMER'}
              </button>

              {/* Device Switcher / Lens */}
              <DeviceSwitcher
                devices={devices}
                activeDeviceId={activeDeviceId}
                facingMode={facingMode}
                onSwitchDevice={switchDevice}
                onToggleFacing={toggleFacing}
              />

              {/* Gallery Button */}
              <button
                type="button"
                onClick={() => togglePanel('gallery')}
                data-testid="toggle-gallery-btn"
                aria-label="Open photo gallery"
                className={`px-3 py-1 min-h-[38px] flex items-center font-mono text-xs tracking-hud uppercase border transition-all cursor-pointer ${
                  isGalleryOpen
                    ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-bold'
                    : 'bg-black/80 border-gray-800 text-gray-200 hover:bg-gray-900 hover:text-white hover:border-gray-600'
                }`}
              >
                GALLERY
              </button>

              {/* Fullscreen Button */}
              {isFsSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  data-testid="toggle-fullscreen-btn"
                  aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                  className="hidden md:flex px-2.5 py-1 min-h-[38px] items-center font-mono text-xs tracking-hud uppercase border bg-black/80 border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-600"
                >
                  {isFullscreen ? 'EXIT FS' : 'FS'}
                </button>
              )}
            </div>
          </div>

          {/* ── DEDICATED PHOTO MODE TRIGGER (Floating side entry) ─────── */}
          <div
            className="absolute top-20 left-3 sm:left-4 z-20 pointer-events-auto"
            style={{
              opacity: isHudVisible ? 1 : 0.1,
              transition: 'opacity 300ms linear',
            }}
          >
            <PhotoModeTrigger />
          </div>

          {/* ── DEDICATED PHOTO MODE SIDEBAR OVERLAY ──────────────────── */}
          <PhotoModeSidebar />

          {/* Aspect Ratio Quick Panel */}
          {isRatioOpen && (
            <div
              className="absolute top-16 right-20 sm:right-32 z-30 pointer-events-auto"
              data-testid="ratio-container"
            >
              <AspectRatioControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Timer Quick Panel */}
          {isTimerOpen && (
            <div
              className="absolute top-16 right-12 sm:right-24 z-30 pointer-events-auto"
              data-testid="timer-container"
            >
              <TimerControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Dedicated Full-Bleed ReviewScreen */}
          {flowState === 'reviewing' && lastCapturedResult && (
            <ReviewScreen />
          )}

          {/* Full-Screen Darkroom Gallery View */}
          {isGalleryOpen && (
            <GalleryView
              onBackToCamera={closeAllPanels}
              className="viewfinder-cover-enter"
            />
          )}

          {/* ── BOTTOM HUD & PRIMARY IMAGE CONTROLS (LOOK, PALETTE, TONE) ─ */}
          <div
            className="absolute bottom-0 left-0 right-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-center pointer-events-none z-20"
            style={{
              opacity: isHudVisible ? 1 : 0.1,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* Guidance Discovery Capsules */}
            <FirstTimeHint className="mb-2 pointer-events-auto" />
            <DatamoshHint className="mb-2 pointer-events-auto" />

            {/* Compact Camera State Summary (LOOK · PALETTE · MODE) */}
            <div className="pointer-events-auto mb-3">
              <CameraStateSummary />
            </div>

            {/* Primary Image Controls: [ LOOK ] [ PALETTE ] [ TONE ] */}
            <div className="pointer-events-auto w-full max-w-lg mb-4 px-2">
              <PrimaryImageControls
                rendererPush={(params, durationMs) => {
                  cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                }}
              />
            </div>

            {/* Dominant Shutter Button */}
            <div className="pointer-events-auto mb-2 sm:mb-4">
              <ShutterButton videoRef={cameraViewRef} />
            </div>
          </div>
        </div>
      </PermissionGate>
    </main>
  );
}
