import { useRef, useState, useEffect, useCallback } from 'react';
import { CameraView, PermissionGate, CountdownOverlay, FlashOverlay, FirstTimeHint, DatamoshHint } from './components/camera';
import type { CameraViewHandle } from './components/camera';
import {
  DeviceSwitcher,
  AspectRatioControl,
  TimerControl,
  ShutterButton,
  CameraSelector,
  CameraSettingsSheet,
} from './components/controls';
import { ReviewScreen } from './components/review';
import { GalleryView } from './components/gallery';
import { LandingView } from './components/landing';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { useFullscreen } from './hooks/useFullscreen';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';
import { useFilterStore } from './stores/filterStore';
import { CAMERA_REGISTRY } from './components/common/cameraRegistry';

const IDLE_TIMEOUT_MS = 3000;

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
  } = useUIStore();
  const { timerMode, flowState, lastCapturedResult, aspectRatio } = useCaptureStore();
  
  // For getting the current active camera details
  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  const { isFullscreen, isSupported: isFsSupported, toggleFullscreen } = useFullscreen();

  const isAdjustmentsOpen = activePanel === 'adjustments';
  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';
  const isGalleryOpen = activePanel === 'gallery';

  const [isSettingsSheetOpen, setIsSettingsSheetOpen] = useState(false);
  const [isHudVisible, setIsHudVisible] = useState(true);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cameraViewRef = useRef<CameraViewHandle>(null);

  // ── Idle-Fade "Clean View" ──────────────────────────────────────────
  const resetIdleTimer = useCallback(() => {
    setIsHudVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      setIsHudVisible(false);
    }, IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    if (currentScreen !== 'camera') return;

    // Don't fade while panels/overlays/settings are open
    const hasOverlay = activePanel !== 'none' || isSettingsSheetOpen || flowState === 'reviewing' || isGalleryOpen;
    if (hasOverlay) {
      setIsHudVisible(true);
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
  }, [currentScreen, activePanel, isSettingsSheetOpen, flowState, isGalleryOpen, resetIdleTimer]);

  // Global Escape keydown handler to return to landing cabinet when inside camera view
  useEffect(() => {
    if (currentScreen !== 'camera') return;

    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSettingsSheetOpen) {
          setIsSettingsSheetOpen(false);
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
  }, [currentScreen, activePanel, isSettingsSheetOpen, lastCapturedResult, closeAllPanels, setCurrentScreen]);

  // Derive active camera name
  let activeCameraName = 'CLASSIC';
  if (activePhotoModeId && activePhotoModeId !== 'none') {
    const matchedMode = CAMERA_REGISTRY.find((c) => c.type === 'mode' && c.engineId === activePhotoModeId);
    if (matchedMode) {
      activeCameraName = matchedMode.name;
    }
  } else if (activeFilterId && activeFilterId !== 'none') {
    const matchedLook = CAMERA_REGISTRY.find((c) => c.type === 'look' && c.engineId === activeFilterId);
    if (matchedLook) {
      activeCameraName = matchedLook.name;
    }
  }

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
        {/* Active Viewport Container: Full-bleed edge-to-edge camera */}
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

          {/* ── TOP CONTROL BAR (Minimal & Quiet) ────────────────── */}
          <div
            className="absolute top-0 left-0 right-0 pt-[max(0.75rem,env(safe-area-inset-top))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between pointer-events-none z-20"
            style={{
              opacity: isHudVisible ? 1 : 0.08,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* Left Cluster: Return to Collection & Brand */}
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

              <span className="hidden sm:inline-block font-mono text-[10px] tracking-widest text-gray-500 uppercase">
                AWWCAM
              </span>
            </div>

            {/* Right Cluster: Compact Controls (Ratio, Lens, Timer, Gallery) */}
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

          {/* Contextual Camera Settings Sheet */}
          {(isSettingsSheetOpen || isAdjustmentsOpen) && (
            <CameraSettingsSheet
              onClose={() => {
                setIsSettingsSheetOpen(false);
                closeAllPanels();
              }}
              rendererPush={(params, durationMs) => {
                cameraViewRef.current?.setToneParametersDirect(params, durationMs);
              }}
            />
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

          {/* ── BOTTOM CONTROLS & HUD AREA ────────────────────────── */}
          <div
            className="absolute bottom-0 left-0 right-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-center pointer-events-none z-20"
            style={{
              opacity: isHudVisible ? 1 : 0.08,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* Guidance Discovery Capsules */}
            <FirstTimeHint className="mb-2 pointer-events-auto" />
            <DatamoshHint className="mb-2 pointer-events-auto" />

            {/* Current Camera Indicator & Settings Trigger */}
            <div className="flex items-center gap-2 mb-3 pointer-events-auto">
              <div className="px-3 py-1 bg-black/80 border border-gray-800 font-mono text-[10px] tracking-widest text-[#F5F5F0] uppercase flex items-center gap-1.5 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
                <span className="font-bold">{activeCameraName}</span>
                <span className="text-gray-500">· 01</span>
              </div>

              <button
                type="button"
                onClick={() => setIsSettingsSheetOpen(true)}
                data-testid="open-camera-settings-btn"
                aria-label="Open Camera Settings"
                className="px-2.5 py-1 bg-black/80 border border-gray-800 text-gray-400 hover:text-white hover:border-gray-600 font-mono text-[10px] tracking-hud uppercase transition-colors cursor-pointer"
              >
                SETTINGS →
              </button>
            </div>

            {/* Horizontal Camera Rail Selector */}
            <div className="pointer-events-auto w-full mb-4 sm:mb-6">
              <CameraSelector />
            </div>

            {/* Large Shutter Button */}
            <div className="pointer-events-auto mb-2 sm:mb-4">
              <ShutterButton videoRef={cameraViewRef} />
            </div>
          </div>
        </div>
      </PermissionGate>
    </main>
  );
}
