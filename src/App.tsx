import { useRef } from 'react';
import { CameraView, PermissionGate, CountdownOverlay, FlashOverlay } from './components/camera';
import type { CameraViewHandle } from './components/camera';
import {
  DeviceSwitcher,
  FilterStrip,
  AdjustmentPanel,
  AspectRatioControl,
  TimerControl,
  ShutterButton,
} from './components/controls';
import { ReviewScreen } from './components/review';
import { GalleryView } from './components/gallery';
import { useCameraStream } from './hooks/useCameraStream';
import { usePreferencesSync } from './hooks/usePreferencesSync';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';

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

  const { activePanel, togglePanel, closeAllPanels, soundEnabled, toggleSound } = useUIStore();
  const { timerMode, flowState, lastCapturedResult } = useCaptureStore();

  const isAdjustmentsOpen = activePanel === 'adjustments';
  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';
  const isGalleryOpen = activePanel === 'gallery';

  const cameraViewRef = useRef<CameraViewHandle>(null);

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
          - Mobile / Tablet: Full-bleed camera view.
          - Desktop / Laptop (>=1024px): Centered, letterboxed camera instrument workstation.
          - Dims and scales subtly when Gallery Viewfinder Cover is active.
        */}
        <div
          className={`relative w-full h-full lg:max-w-5xl lg:max-h-[86dvh] lg:my-auto lg:border lg:border-gray-800/80 lg:bg-[#0A0A0A] desktop-viewfinder-frame flex items-center justify-center overflow-hidden transition-viewfinder-dim ${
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

          {/* Top HUD Controls Overlay */}
          <div className="absolute top-0 left-0 right-0 pt-[max(0.75rem,env(safe-area-inset-top))] px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] flex items-center justify-between pointer-events-none z-10">
            {/* Status indicator & Control Buttons */}
            <div className="flex items-center space-x-1.5 sm:space-x-2 pointer-events-auto flex-wrap gap-y-1.5">
              <div className="bg-gray-950/85 border border-gray-800 px-2.5 sm:px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center backdrop-blur-sm shadow-scrim">
                <span className="hud-label text-[11px] sm:text-xs tracking-hud text-gray-300">
                  SENSOR: <span className="text-gray-100 uppercase">{facingMode}</span>
                </span>
              </div>

              {/* Gallery Toggle Button */}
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

              {/* Tonal Adjustment Panel Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('adjustments')}
                data-testid="toggle-adjustments-btn"
                aria-label="Toggle tonal adjustments panel"
                aria-expanded={isAdjustmentsOpen}
                className={`px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isAdjustmentsOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-200 hover:bg-gray-900 hover:text-white'
                }`}
              >
                ADJUST
              </button>

              {/* Aspect Ratio Panel Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('aspect_ratio')}
                data-testid="toggle-ratio-btn"
                aria-label="Toggle aspect ratio selector"
                aria-expanded={isRatioOpen}
                className={`px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isRatioOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-200 hover:bg-gray-900 hover:text-white'
                }`}
              >
                RATIO
              </button>

              {/* Timer Mode Panel Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('timer')}
                data-testid="toggle-timer-btn"
                aria-label="Toggle timer mode selector"
                aria-expanded={isTimerOpen}
                className={`px-3 py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                  isTimerOpen
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : timerMode > 0
                    ? 'bg-accent/20 border-accent text-accent font-bold'
                    : 'bg-gray-950/85 border-gray-800 text-gray-200 hover:bg-gray-900 hover:text-white'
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
            {/* Filter Strip */}
            <div className="pointer-events-auto w-full mb-2 sm:mb-3">
              <FilterStrip
                rendererPush={(params, durationMs) => {
                  cameraViewRef.current?.setToneParametersDirect(params, durationMs);
                }}
              />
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
