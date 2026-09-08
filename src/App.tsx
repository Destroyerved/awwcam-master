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
import { useCameraStream } from './hooks/useCameraStream';
import { useUIStore } from './stores/uiStore';
import { useCaptureStore } from './stores/captureStore';

export default function App() {
  const {
    stream,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    facingMode,
    retry,
    switchDevice,
    toggleFacing,
  } = useCameraStream();

  const { activePanel, togglePanel, closeAllPanels, soundEnabled, toggleSound } = useUIStore();
  const { timerMode, flowState, lastCapturedResult } = useCaptureStore();

  const isAdjustmentsOpen = activePanel === 'adjustments';
  const isRatioOpen = activePanel === 'aspect_ratio';
  const isTimerOpen = activePanel === 'timer';

  const cameraViewRef = useRef<CameraViewHandle>(null);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-background text-foreground select-none">
      {/* Full-Frame Flash Overlay */}
      <FlashOverlay />

      <PermissionGate status={status} errorMessage={errorMessage} onRetry={retry}>
        {/* Active Viewport */}
        <div className="relative w-full h-full flex items-center justify-center">
          <CameraView
            ref={cameraViewRef}
            stream={stream}
            facingMode={facingMode}
            className="w-full h-full"
          />

          {/* Countdown Numerals Overlay (Over live preview) */}
          <CountdownOverlay />

          {/* Top HUD Controls Overlay */}
          <div className="absolute top-0 left-0 right-0 p-safe pt-4 px-4 flex items-center justify-between pointer-events-none z-10">
            {/* Status indicator & Control Buttons */}
            <div className="flex items-center space-x-2 pointer-events-auto flex-wrap gap-y-2">
              <div className="bg-gray-950/85 border border-gray-800 px-3 py-1.5 backdrop-blur-sm shadow-scrim">
                <span className="hud-label text-xs tracking-hud text-gray-300">
                  SENSOR: <span className="text-gray-100 uppercase">{facingMode}</span>
                </span>
              </div>

              {/* Tonal Adjustment Panel Toggle */}
              <button
                type="button"
                onClick={() => togglePanel('adjustments')}
                data-testid="toggle-adjustments-btn"
                aria-label="Toggle tonal adjustments panel"
                aria-expanded={isAdjustmentsOpen}
                className={`px-3 py-1.5 hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim ${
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
                className={`px-3 py-1.5 hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim ${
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
                className={`px-3 py-1.5 hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim ${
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
                className={`px-2.5 py-1.5 hud-label text-xs tracking-hud uppercase border transition-fade-120 cursor-pointer shadow-scrim ${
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

          {/* Overlay Adjustment Panel (Top-Right) */}
          {isAdjustmentsOpen && (
            <div
              className="absolute top-16 right-4 z-20 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
              data-testid="adjustments-container"
            >
              <AdjustmentPanel onClose={closeAllPanels} />
            </div>
          )}

          {/* Overlay Aspect Ratio Panel (Top-Left) */}
          {isRatioOpen && (
            <div
              className="absolute top-16 left-4 z-20 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
              data-testid="ratio-container"
            >
              <AspectRatioControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Overlay Timer Control Panel (Top-Left) */}
          {isTimerOpen && (
            <div
              className="absolute top-16 left-28 z-20 pointer-events-auto animate-in fade-in zoom-in-95 duration-150"
              data-testid="timer-container"
            >
              <TimerControl onClose={closeAllPanels} />
            </div>
          )}

          {/* Dedicated Full-Bleed ReviewScreen */}
          {flowState === 'reviewing' && lastCapturedResult && (
            <ReviewScreen />
          )}

          {/* Bottom HUD: FilterStrip + Shutter dominant control */}
          <div className="absolute bottom-0 left-0 right-0 pb-safe flex flex-col items-center pointer-events-none z-10">
            {/* Filter Strip */}
            <div className="pointer-events-auto w-full mb-3">
              <FilterStrip />
            </div>

            {/* Dominant Thumb-Reachable Shutter Button */}
            <div className="pointer-events-auto mb-6">
              <ShutterButton videoRef={cameraViewRef} />
            </div>
          </div>
        </div>
      </PermissionGate>
    </main>
  );
}
