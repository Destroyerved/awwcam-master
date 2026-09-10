import { useRef, useState, useEffect } from 'react';
import { CameraView, PermissionGate, CountdownOverlay, FlashOverlay, FirstTimeHint } from './components/camera';
import type { CameraViewHandle } from './components/camera';
import {
  DeviceSwitcher,
  FilterStrip,
  TintStrip,
  PaletteStrip,
  AdjustmentPanel,
  AspectRatioControl,
  TimerControl,
  ShutterButton,
} from './components/controls';
import { ReviewScreen } from './components/review';
import { GalleryView } from './components/gallery';
import { TerminalLanding } from './components/landing';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';
import { useFilterStore } from './stores/filterStore';
import { getFilterById } from './filters/registry';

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
  } = useUIStore();
  const { timerMode, flowState, lastCapturedResult } = useCaptureStore();
  const activeFilterId = useFilterStore((state) => state.activeFilterId);
  const setActiveFilterId = useFilterStore((state) => state.setActiveFilterId);

  const isAdjustmentsOpen = activePanel === 'adjustments';
  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';
  const isGalleryOpen = activePanel === 'gallery';

  const activeFilter = getFilterById(activeFilterId);
  const isMonochrome = activeFilter.monochrome !== false;

  const [stripMode, setStripMode] = useState<'look' | 'palette' | 'tone'>('look');

  const handleSelectMode = (mode: 'look' | 'palette' | 'tone') => {
    if (mode === 'palette' && isMonochrome) {
      setActiveFilterId('none');
    } else if (mode === 'tone' && !isMonochrome) {
      setActiveFilterId('classic');
    }
    setStripMode(mode);
  };

  const cameraViewRef = useRef<CameraViewHandle>(null);

  // Global Escape keydown handler to return to landing terminal when inside camera view
  useEffect(() => {
    if (currentScreen !== 'camera') return;

    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePanel !== 'none') {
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
  }, [currentScreen, activePanel, lastCapturedResult, closeAllPanels, setCurrentScreen]);

  // 1. Top-Level Entry Screen: Watch_Dogs Hacker Terminal Landing
  if (currentScreen === 'landing') {
    return (
      <main className="relative w-screen h-dvh-screen min-h-dvh-screen overflow-hidden bg-black select-none">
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
    <main className="relative w-screen h-dvh-screen min-h-dvh-screen overflow-hidden bg-background text-foreground select-none flex items-center justify-center">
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
          className={`relative w-full h-full flex items-center justify-center overflow-hidden transition-viewfinder-dim ${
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

          {/* Floating Top Control Bar */}
          <div className="absolute top-0 left-0 right-0 pt-[max(0.75rem,env(safe-area-inset-top))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between pointer-events-none z-10">
            {/* Left Cluster: Terminal, Gallery & Aspect Ratio */}
            <div className="flex items-center space-x-2 pointer-events-auto">
              {/* Back to Terminal Button */}
              <button
                type="button"
                onClick={() => setCurrentScreen('landing')}
                data-testid="back-to-terminal-btn"
                aria-label="Return to Terminal Boot Screen"
                className="px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center justify-center font-mono text-xs tracking-hud uppercase border bg-gray-950/85 border-gray-800 text-gray-400 hover:text-cyan-400 hover:border-cyan-500/50 hover:bg-gray-900 transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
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
            </div>

            {/* Right Cluster: Adjustments, Timer, Sound */}
            <div className="flex items-center space-x-2 pointer-events-auto">
              {/* Adjustments Panel Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('adjustments')}
                data-testid="toggle-adjustments-btn"
                aria-label="Toggle tonal adjustments"
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isAdjustmentsOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
                }`}
              >
                ADJUST
              </button>

              {/* Timer Mode Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('timer')}
                data-testid="toggle-timer-btn"
                aria-label="Toggle capture timer mode"
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isTimerOpen || timerMode > 0
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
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
                className={`px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  soundEnabled
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-900'
                }`}
              >
                {soundEnabled ? 'SND: ON' : 'SND: OFF'}
              </button>
            </div>

            {/* Device Switcher (only shown if >1 input) */}
            <div className="pointer-events-auto">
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

          {/* Bottom HUD / Controls Area */}
          <div className="absolute bottom-0 left-0 right-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex flex-col items-center pointer-events-none z-10">
            {/* First-time guidance discovery capsule */}
            <FirstTimeHint className="mb-2 pointer-events-auto" />

            {/* Mode Switcher: LOOK (Film Curve) vs PALETTE (3-Way Color) vs TONE (Darkroom Tint) */}
            <div className="pointer-events-auto flex items-center space-x-1 mb-1.5 bg-black/60 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
              <button
                type="button"
                onClick={() => handleSelectMode('look')}
                data-testid="mode-look-btn"
                className={`px-3 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                  stripMode === 'look'
                    ? 'bg-gray-200 text-gray-950 font-bold shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                LOOK
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('palette')}
                data-testid="mode-palette-btn"
                className={`px-3 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                  stripMode === 'palette'
                    ? 'bg-gray-200 text-gray-950 font-bold shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                PALETTE
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('tone')}
                data-testid="mode-tone-btn"
                className={`px-3 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                  stripMode === 'tone'
                    ? 'bg-gray-200 text-gray-950 font-bold shadow-sm'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                TONE
              </button>
            </div>

            {/* Filter Strip / Palette Strip / Tint Strip */}
            <div className="pointer-events-auto w-full mb-2 sm:mb-3">
              {stripMode === 'look' && (
                <FilterStrip
                  rendererPush={(params, durationMs) => {
                    cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                  }}
                />
              )}
              {stripMode === 'palette' && (
                <PaletteStrip
                  rendererPush={(params, durationMs) => {
                    cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                  }}
                />
              )}
              {stripMode === 'tone' && (
                <TintStrip
                  rendererPush={(params, durationMs) => {
                    cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                  }}
                />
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
