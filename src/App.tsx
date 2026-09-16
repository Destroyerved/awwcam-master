import { useRef, useState, useEffect, useCallback } from 'react';
import { CameraView, PermissionGate, CountdownOverlay, FlashOverlay, FirstTimeHint, DatamoshHint } from './components/camera';
import type { CameraViewHandle } from './components/camera';
import {
  DeviceSwitcher,
  FilterStrip,
  AdjustmentPanel,
  AspectRatioControl,
  TimerControl,
  ShutterButton,
  PhotoModeOptionsPanel,
  ToneControlStrip,
} from './components/controls';
import { PhotoModePanel } from './components/photoModes';
import { getPhotoModeById } from './photoModes';
import { ReviewScreen } from './components/review';
import { GalleryView } from './components/gallery';
import { TerminalLanding } from './components/landing';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { useFullscreen } from './hooks/useFullscreen';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';
import { useFilterStore } from './stores/filterStore';

const IDLE_TIMEOUT_MS = 3000;

export default function App() {
  usePreferencesSync();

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
  } = useCameraStream();

  const {
    activePanel,
    togglePanel,
    closeAllPanels,
    soundEnabled,
    toggleSound,
    currentScreen,
    setCurrentScreen,
    setSkipLanding,
    terminalTheme,
    terminalAccent,
    setTerminalTheme,
    setTerminalAccent,
    activeCameraSection,
    setActiveCameraSection,
  } = useUIStore();
  const { timerMode, flowState, lastCapturedResult } = useCaptureStore();
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  const { isFullscreen, isSupported: isFsSupported, toggleFullscreen } = useFullscreen();

  const isAdjustmentsOpen = activePanel === 'adjustments';
  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';
  const isGalleryOpen = activePanel === 'gallery';
  const isModeOptionsOpen = activePanel === 'photo_mode_options';
  const isPhotoModeActive = activePhotoModeId !== 'none';
  const activePhotoMode = getPhotoModeById(activePhotoModeId);

  const [isOverflowOpen, setIsOverflowOpen] = useState(false);
  const [isHudVisible, setIsHudVisible] = useState(true);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSelectSection = (section: 'look' | 'mode' | 'tone') => {
    if (section === 'mode' && activeCameraSection === 'mode') {
      setActiveCameraSection('look');
    } else {
      setActiveCameraSection(section);
    }
  };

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

    // Don't fade while panels/overlays are open
    const hasOverlay = activePanel !== 'none' || flowState === 'reviewing' || isGalleryOpen;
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
  }, [currentScreen, activePanel, flowState, isGalleryOpen, resetIdleTimer]);

  // Global Escape keydown handler to return to landing terminal when inside camera view
  useEffect(() => {
    if (currentScreen !== 'camera') return;

    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isOverflowOpen) {
          setIsOverflowOpen(false);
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
  }, [currentScreen, activePanel, lastCapturedResult, isOverflowOpen, closeAllPanels, setCurrentScreen]);

  // 1. Top-Level Entry Screen: Watch_Dogs Hacker Terminal Landing
  if (currentScreen === 'landing') {
    return (
      <main className="fixed inset-0 w-full h-full h-dvh-screen min-h-dvh-screen overflow-hidden bg-black select-none">
        <TerminalLanding
          initialTheme={terminalTheme}
          initialAccent={terminalAccent}
          onThemeChange={setTerminalTheme}
          onAccentChange={setTerminalAccent}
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
        {/*
          Active Viewport Container:
          - Full-bleed edge-to-edge camera viewport across all breakpoints (100% width and height).
          - Dims and scales subtly when Gallery Viewfinder Cover is active.
        */}
        <div
          className={`fixed inset-0 w-full h-full flex items-center justify-center overflow-hidden transition-viewfinder-dim ${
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

          {/* Countdown Numerals Overlay (Over live preview) */}
          <CountdownOverlay />

          {/* ── Floating Top Control Bar (idle-fade) ──────────────────── */}
          <div
            className="absolute top-0 left-0 right-0 pt-[max(0.75rem,env(safe-area-inset-top))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between pointer-events-none z-10"
            style={{
              opacity: isHudVisible ? 1 : 0.08,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* Left Cluster: Terminal, Gallery & Aspect Ratio */}
            <div className="flex items-center space-x-2 pointer-events-auto">
              {/* Back to Terminal Button */}
              <button
                type="button"
                onClick={() => setCurrentScreen('landing')}
                data-testid="back-to-terminal-btn"
                aria-label="Return to Terminal Boot Screen"
                className="px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center justify-center font-mono text-xs tracking-hud uppercase border bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:border-gray-600 hover:bg-gray-900 transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
              >
                <span className="font-bold text-xs leading-none">&gt;_</span>
              </button>

              <button
                type="button"
                onClick={() => togglePanel('gallery')}
                data-testid="toggle-gallery-btn"
                aria-label="Toggle photo gallery"
                aria-expanded={isGalleryOpen}
                className={`px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isGalleryOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-200 hover:bg-gray-900 hover:text-white'
                }`}
              >
                GALLERY
              </button>

              <button
                type="button"
                onClick={() => togglePanel('aspect_ratio')}
                data-testid="toggle-ratio-btn"
                aria-label="Change aspect ratio"
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isRatioOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
                }`}
              >
                {useCaptureStore.getState().aspectRatio}
              </button>

              {/* Photo Mode Options Button (active whenever a photo mode is selected) */}
              {isPhotoModeActive && (
                <button
                  type="button"
                  onClick={() => togglePanel('photo_mode_options')}
                  data-testid="toggle-mode-options-btn"
                  aria-label="Open photo mode options"
                  aria-expanded={isModeOptionsOpen}
                  className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                    isModeOptionsOpen
                      ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                      : 'bg-gray-950/85 border-gray-800 text-accent hover:border-gray-600 hover:bg-gray-900'
                  }`}
                >
                  MODE OPTS
                </button>
              )}
            </div>

            {/* Right Cluster: Fullscreen & Overflow Menu (Adjust/Timer/Sound collapsed) */}
            <div className="relative flex items-center space-x-2 pointer-events-auto">
              {/* Explicit Fullscreen Button */}
              {isFsSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  data-testid="toggle-fullscreen-btn"
                  aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                  aria-pressed={isFullscreen}
                  title={isFullscreen ? 'Exit full screen (Esc)' : 'Enter full screen'}
                  className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center justify-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                    isFullscreen
                      ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                      : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
                  }`}
                >
                  {isFullscreen ? 'EXIT FS' : 'FULLSCREEN'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsOverflowOpen((prev) => !prev)}
                data-testid="overflow-menu-btn"
                aria-label="More controls"
                aria-expanded={isOverflowOpen}
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] min-w-[44px] sm:min-w-[36px] flex items-center justify-center hud-label text-sm border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isOverflowOpen || isAdjustmentsOpen || isTimerOpen || isModeOptionsOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
                }`}
              >
                ⋮
              </button>

              {/* Overflow Dropdown */}
              {isOverflowOpen && (
                <div
                  className="absolute top-full right-0 mt-1.5 flex flex-col space-y-1 bg-gray-950/90 border border-gray-800 p-1.5 backdrop-blur-md shadow-scrim panel-instrument-in"
                  data-testid="overflow-dropdown"
                >
                  {/* Fullscreen Option inside Overflow */}
                  {isFsSupported && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleFullscreen();
                        setIsOverflowOpen(false);
                      }}
                      data-testid="overflow-fullscreen-btn"
                      aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                      className={`px-3 py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer whitespace-nowrap ${
                        isFullscreen
                          ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                          : 'bg-transparent text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                      }`}
                    >
                      {isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}
                    </button>
                  )}

                  {/* Adjustments Panel Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      togglePanel('adjustments');
                      setIsOverflowOpen(false);
                    }}
                    data-testid="toggle-adjustments-btn"
                    aria-label="Toggle tonal adjustments"
                    className={`px-3 py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer whitespace-nowrap ${
                      isAdjustmentsOpen
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                    }`}
                  >
                    ADJUST
                  </button>

                  {/* Timer Mode Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      togglePanel('timer');
                      setIsOverflowOpen(false);
                    }}
                    data-testid="toggle-timer-btn"
                    aria-label="Toggle capture timer mode"
                    className={`px-3 py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer whitespace-nowrap ${
                      isTimerOpen || timerMode > 0
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                    }`}
                  >
                    {timerMode > 0 ? `TIMER: ${timerMode}S` : 'TIMER'}
                  </button>

                  {/* Shutter Sound Toggle */}
                  <button
                    type="button"
                    onClick={toggleSound}
                    data-testid="toggle-sound-btn"
                    aria-label={`Toggle shutter sound (currently ${soundEnabled ? 'on' : 'off'})`}
                    className={`px-3 py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer whitespace-nowrap ${
                      soundEnabled
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-300 hover:text-white border-transparent hover:border-gray-800'
                    }`}
                  >
                    {soundEnabled ? 'SND: ON' : 'SND: OFF'}
                  </button>
                </div>
              )}

              {/* Device Switcher (only shown if >1 input) */}
              <DeviceSwitcher
                devices={devices}
                activeDeviceId={activeDeviceId}
                facingMode={facingMode}
                onSwitchDevice={switchDevice}
                onToggleFacing={toggleFacing}
              />
            </div>
          </div>

          {/* Overlay Adjustment Panel (Top-Right / Docked) */}
          {isAdjustmentsOpen && (
            <div
              className="absolute top-16 right-3 sm:right-4 z-20 pointer-events-auto panel-instrument-in"
              data-testid="adjustments-container"
            >
              <AdjustmentPanel
                context="live"
                onClose={closeAllPanels}
                rendererPush={(params, durationMs) => {
                  cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                }}
              />
            </div>
          )}

          {/* Overlay Aspect Ratio Panel (Top-Left) */}
          {isRatioOpen && (
            <div
              className="absolute top-16 left-3 sm:left-4 z-20 pointer-events-auto panel-instrument-in"
              data-testid="ratio-container"
            >
              <AspectRatioControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Overlay Timer Control Panel (Top-Left) */}
          {isTimerOpen && (
            <div
              className="absolute top-16 left-3 sm:left-28 z-20 pointer-events-auto panel-instrument-in"
              data-testid="timer-container"
            >
              <TimerControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Overlay Photo Mode Options Panel (Top-Right / Docked) */}
          {isModeOptionsOpen && isPhotoModeActive && (
            <div
              className="absolute top-16 right-3 sm:right-4 z-20 pointer-events-auto panel-instrument-in"
              data-testid="mode-options-container"
            >
              <PhotoModeOptionsPanel onClose={closeAllPanels} />
            </div>
          )}

          {/* Dedicated Full-Bleed ReviewScreen */}
          {flowState === 'reviewing' && lastCapturedResult && (
            <ReviewScreen />
          )}

          {/* Full-Screen Darkroom Gallery View with Viewfinder Cover Transition */}
          {isGalleryOpen && (
            <GalleryView
              onBackToCamera={closeAllPanels}
              className="viewfinder-cover-enter"
            />
          )}

          {/* ── Bottom HUD / Controls Area (idle-fade) ────────────────── */}
          <div
            className="absolute bottom-0 left-0 right-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex flex-col items-center pointer-events-none z-10"
            style={{
              opacity: isHudVisible ? 1 : 0.08,
              transition: 'opacity 300ms linear',
            }}
          >
            {/* First-time guidance discovery capsule */}
            <FirstTimeHint className="mb-2 pointer-events-auto" />
            <DatamoshHint className="mb-2 pointer-events-auto" />

            {/* Active Photo Mode Minimal HUD Indicator (when not 'none') */}
            {isPhotoModeActive && (
              <button
                type="button"
                onClick={() => handleSelectSection('mode')}
                data-testid="active-mode-indicator"
                aria-label={`Active photo mode: ${activePhotoMode.name}. Click to open drawer.`}
                className="mb-1 pointer-events-auto flex items-center space-x-1.5 px-2.5 py-0.5 bg-gray-950/85 backdrop-blur-md border border-gray-800 hover:border-gray-600 hover:bg-gray-900 text-[9px] font-mono tracking-hud uppercase text-gray-300 shadow-sm cursor-pointer transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" aria-hidden="true" />
                <span>MODE · {activePhotoMode.shortLabel || activePhotoMode.name || activePhotoMode.label}</span>
              </button>
            )}

            {/* Primary Navigation Hierarchy: LOOK | MODE | TONE */}
            {(() => {
              const sections = ['look', 'mode', 'tone'] as const;
              const activeIdx = sections.indexOf(activeCameraSection);

              return (
                <div
                  className="pointer-events-auto relative flex items-center mb-1.5 bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim"
                  data-testid="mode-switcher"
                  aria-label="Primary Camera Adjustment Navigation"
                >
                  {/* Sliding active indicator */}
                  <span
                    className="absolute top-0.5 bottom-0.5 bg-gray-200 shadow-sm transition-all duration-150 ease-out pointer-events-none"
                    style={{
                      width: `${100 / sections.length}%`,
                      left: `${(activeIdx * 100) / sections.length}%`,
                    }}
                    aria-hidden="true"
                  />
                  {sections.map((section) => (
                    <button
                      key={section}
                      type="button"
                      onClick={() => handleSelectSection(section)}
                      data-testid={`mode-${section === 'mode' ? 'modes' : section}-btn`}
                      className={`relative z-[1] px-4 sm:px-5 py-1.5 min-h-[36px] text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer flex items-center space-x-1 ${
                        activeCameraSection === section
                          ? 'text-gray-950 font-bold'
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      <span>{section.toUpperCase()}</span>
                      {section === 'mode' && isPhotoModeActive && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            activeCameraSection === 'mode' ? 'bg-gray-950' : 'bg-accent'
                          }`}
                          aria-label="Active photo mode engaged"
                        />
                      )}
                    </button>
                  ))}
                </div>
              );
            })()}

            {/* Dynamic Center Control Zone: LOOK / MODE / TONE */}
            <div className="pointer-events-auto w-full mb-2 sm:mb-3 transition-all duration-200 ease-out">
              {activeCameraSection === 'look' && (
                <div className="w-full panel-instrument-in animate-fade-in" data-testid="look-panel-container">
                  <FilterStrip
                    rendererPush={(params, durationMs) => {
                      cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                    }}
                  />
                </div>
              )}
              {activeCameraSection === 'mode' && (
                <div className="w-full drawer-overlay-in animate-fade-in" data-testid="mode-panel-container">
                  <PhotoModePanel onClose={() => handleSelectSection('look')} />
                </div>
              )}
              {activeCameraSection === 'tone' && (
                <div className="w-full panel-instrument-in animate-fade-in" data-testid="tone-panel-container">
                  <ToneControlStrip
                    rendererPush={(params, durationMs) => {
                      cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Dominant Thumb-Reachable Shutter Button */}
            <div className="pointer-events-auto mb-2 sm:mb-5">
              <ShutterButton videoRef={cameraViewRef} />
            </div>
          </div>
        </div>
      </PermissionGate>
    </main>
  );
}
