import { useState, useRef, useCallback, useEffect, type FC, type PointerEvent } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFrameStore } from '../../stores/frameStore';
import { getDigicamById } from '../../digicams/registry';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { CRT_PHOSPHOR_COLORS } from '../../photoModes/crt';
import { ONE_BIT_PALETTES } from '../../photoModes/oneBit';
import { getDepthRampFloats } from '../../photoModes/depthMap';

import { NIGHT_VISION_PHOSPHOR_COLORS } from '../../photoModes/nightVision';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { captureFrame, CaptureError } from '../../capture/capturePipeline';
import { triggerFlash } from '../camera/FlashOverlay';
import { unlockAudio, playShutterSound, playCountdownPip } from '../../utils/shutterAudio';
import type { CameraViewHandle } from '../camera/CameraView';
import { setTorch } from '../../camera/zoom';
import { useSettingsStore } from '../../stores/settingsStore';
import { saveCaptureInBackground } from '../../capture/instantSave';

interface ShutterButtonProps {
  videoRef: React.RefObject<CameraViewHandle | null>;
  className?: string;
}

export const ShutterButton: FC<ShutterButtonProps> = ({ videoRef, className = '' }) => {
  const {
    aspectRatio,
    customDimensions,
    outputResolution,
    timerMode,
    flowState,
    setFlowState,
    countdownRemaining,
    setCountdownRemaining,
    setLastCapturedResult,
    resetFlow,
  } = useCaptureStore();

  const {
    activeFilterId,
    activePhotoModeId,
    crtPhosphor,
    crtIntensity,
    crtBarrelDistortion,
    crtScanlineStrength,
    crtScanlineDensity,
    crtAberration,
    crtBloom,
    crtJitter,
    crtEnableBloom,
    crtEnableAberration,
    oneBitThreshold,
    oneBitContrast,
    oneBitDitherSize,
    oneBitMatrix,
    oneBitPalette,
    oneBitIntensity,
    depthRamp,
    depthStrength,
    depthEdge,
    depthInvert,
    nightVisionPhosphor,
    nightVisionMask,
    nightVisionGain,
    nightVisionNoise,
    nightVisionBloom,
    nightVisionHexGrid,
    datamoshIntensity,
    datamoshMotion,
    datamoshBands,
    datamoshChannels,
    datamoshPersistence,
    adjustmentOverrides,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
  } = useFilterStore();
  const {
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
  } = useColorTreatmentStore();
  const { soundEnabled } = useUIStore();
  const { facingMode, mirrorSelfies } = useCameraStore();
  const { activeDigicamId, digicamSettings, customProfiles } = useDigicamStore();
  const frameSettings = useFrameStore((state) => state.settings);
  const isFrontFacing = facingMode === 'user';
  const shouldMirror = isFrontFacing && mirrorSelfies;

  const [isPressed, setIsPressed] = useState(false);

  // Synchronous lock to guarantee zero double-captures across microtasks or rapid clicks
  const isCapturingRef = useRef(false);
  const countdownIntervalRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  // Cleanup any active timer on unmount
  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const executeCapture = useCallback(async () => {
    const video = videoRef.current?.getVideoElement();
    if (!video) {
      isCapturingRef.current = false;
      resetFlow();
      return;
    }

    setFlowState('capturing');

    try {
      // Compute tone parameters from active filter + overrides + darkroom tint & palette
      const activeFilter = getFilterById(activeFilterId);
      const activeTone = getTintById(activeTintId, customTint);
      const activePalette = getPaletteById(activePaletteId, customPalette);
      const toneParams = applyAdjustments(
        activeFilter,
        adjustmentOverrides,
        activeTone,
        tintIntensity,
        activePalette,
        paletteStrength,
        {
          type: activeColorTreatment,
          monochrome: monochromeSettings,
          duotone: duotoneSettings,
        }
      );

      setFlowState('processing');

      const trackedBlobs = videoRef.current?.getTrackedBlobs?.() ?? [];

      // Real flash: with flash ON, light the back camera's LED for the exposure, like a phone camera
      const cameraState = useCameraStore.getState();
      const videoTrack = (video.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
      const useLedFlash =
        useCaptureStore.getState().flashMode === 'on' &&
        cameraState.capabilities.torch &&
        cameraState.facingMode === 'environment' &&
        !cameraState.torchOn;
      if (useLedFlash && (await setTorch(videoTrack, true))) {
        // Give auto-exposure a moment to settle under the LED
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      const renderer = videoRef.current?.getRenderer?.() as { getDigitalZoom?: () => number } | null;
      const digitalZoom = renderer?.getDigitalZoom?.() ?? 1;

      const resolvedDigicam = getDigicamById(activeDigicamId, customProfiles);

      // Capture frame with exact frame-grab synchronized flash & shutter sound
      const result = await captureFrame(
        video,
        aspectRatio,
        toneParams,
        () => {
          // Exact frame grab moment: fire flash pulse and optional shutter sound
          triggerFlash();
          if (soundEnabled) {
            playShutterSound();
          }
        },
        activePhotoModeId,
        {
          phosphorColor: CRT_PHOSPHOR_COLORS[crtPhosphor] ?? [0.96, 0.98, 1.0],
          isMonochromePhosphor: crtPhosphor !== 'color',
          crtIntensity,
          crtBarrelDistortion,
          crtScanlineStrength,
          crtScanlineDensity,
          crtAberration,
          crtBloom,
          crtJitter,
          scanlineDensity: crtScanlineDensity,
          enableBloom: crtEnableBloom,
          enableAberration: crtEnableAberration,
          oneBitThreshold,
          oneBitContrast,
          oneBitDitherSize,
          oneBitMatrixType: oneBitMatrix === '4x4' ? 1.0 : 2.0,
          oneBitIntensity,
          oneBitInkColor: ONE_BIT_PALETTES[oneBitPalette]?.ink ?? [0.04, 0.04, 0.04],
          oneBitPaperColor: ONE_BIT_PALETTES[oneBitPalette]?.paper ?? [0.96, 0.96, 0.94],
          depthRampColors: getDepthRampFloats(depthRamp),
          depthStrength,
          depthEdge,
          depthInvert: depthInvert ? 1.0 : 0.0,
          trackedBlobs,
          datamoshIntensity,
          datamoshMotion,
          datamoshBands,
          datamoshChannels: datamoshChannels ? 1.0 : 0.0,
          datamoshPersistence,
          nvColor: NIGHT_VISION_PHOSPHOR_COLORS[nightVisionPhosphor] ?? [0.45, 1.0, 0.28],
          nvGain: nightVisionGain,
          nvNoise: nightVisionNoise,
          nvBloom: nightVisionBloom ? 1.0 : 0.0,
          nvGoggleMask: nightVisionMask === 'binocular' ? 2.0 : nightVisionMask === 'full' ? 0.0 : 1.0,
          nvHexGrid: nightVisionHexGrid ? 1.0 : 0.0,
        },
        shouldMirror,
        activeDigicamId,
        digicamSettings,
        customDimensions,
        outputResolution,
        frameSettings,
        resolvedDigicam.name,
        resolvedDigicam,
        digitalZoom
      ).finally(() => {
        if (useLedFlash) void setTorch(videoTrack, false);
      });

      // Attach relevant Color Treatment metadata
      if (activeColorTreatment && activeColorTreatment !== 'none') {
        result.colorTreatmentType = activeColorTreatment;
        if (activeColorTreatment === 'monochrome') {
          result.monochromeColor = monochromeSettings.color;
          result.monochromeStrength = monochromeSettings.strength;
        } else if (activeColorTreatment === 'duotone') {
          result.duotoneShadowColor = duotoneSettings.shadowColor;
          result.duotoneHighlightColor = duotoneSettings.highlightColor;
          result.duotoneStrength = duotoneSettings.strength;
          result.duotoneMidpoint = duotoneSettings.midpoint;
        }
      }

      if (useSettingsStore.getState().reviewAfterCapture) {
        // Review / edit before saving
        setLastCapturedResult(result);
        setFlowState('reviewing');
      } else {
        // Like a phone camera: saved the moment it is taken, ready for the next shot right away
        resetFlow();
        saveCaptureInBackground(result);
      }
    } catch (err) {
      resetFlow();

      if (err instanceof CaptureError) {
        console.error(`[Capture] ${err.code}: ${err.message}`);
      } else {
        console.error('[Capture] Unexpected error:', err);
      }
    } finally {
      isCapturingRef.current = false;
    }
  }, [
    videoRef,
    aspectRatio,
    activeFilterId,
    activePhotoModeId,
    crtPhosphor,
    crtIntensity,
    crtBarrelDistortion,
    crtScanlineStrength,
    crtScanlineDensity,
    crtAberration,
    crtBloom,
    crtJitter,
    crtEnableBloom,
    crtEnableAberration,
    oneBitThreshold,
    oneBitContrast,
    oneBitDitherSize,
    oneBitMatrix,
    oneBitPalette,
    oneBitIntensity,
    depthRamp,
    depthStrength,
    depthEdge,
    depthInvert,
    nightVisionPhosphor,
    nightVisionMask,
    nightVisionGain,
    nightVisionNoise,
    nightVisionBloom,
    nightVisionHexGrid,
    datamoshIntensity,
    datamoshMotion,
    datamoshBands,
    datamoshChannels,
    datamoshPersistence,
    adjustmentOverrides,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    soundEnabled,
    shouldMirror,
    setFlowState,
    setLastCapturedResult,
    resetFlow,
  ]);



  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    unlockAudio();
    // Do not compress button if currently capturing or processing
    if (flowState === 'capturing' || flowState === 'processing') return;
    setIsPressed(true);

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    setIsPressed(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleClick = useCallback(() => {
    // 1. If currently in reviewing state, tap resets to idle for next shot
    if (flowState === 'reviewing') {
      resetFlow();
      return;
    }

    // 2. If currently counting down, tap cancels timer and returns to idle
    if (flowState === 'counting_down') {
      clearTimer();
      resetFlow();
      return;
    }

    // 3. Prevent double-capture on rapid presses
    if (isCapturingRef.current || flowState === 'capturing' || flowState === 'processing') {
      return;
    }

    // 4. Handle self-timer mode
    if (timerMode > 0) {
      setFlowState('counting_down');
      setCountdownRemaining(timerMode);

      if (soundEnabled) {
        playCountdownPip(false);
      }

      let remaining = timerMode;
      clearTimer();

      countdownIntervalRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          setCountdownRemaining(remaining);
          if (soundEnabled) {
            playCountdownPip(remaining === 1);
          }
        } else {
          clearTimer();
          setCountdownRemaining(0);
          isCapturingRef.current = true;
          executeCapture();
        }
      }, 1000);

      return;
    }

    // 5. Immediate capture (timer OFF)
    isCapturingRef.current = true;
    executeCapture();
  }, [
    flowState,
    timerMode,
    soundEnabled,
    clearTimer,
    setFlowState,
    setCountdownRemaining,
    resetFlow,
    executeCapture,
  ]);

  const isCapturingOrProcessing = flowState === 'capturing' || flowState === 'processing';
  const isCountingDown = flowState === 'counting_down';
  const isReviewing = flowState === 'reviewing';

  // Compute label for screen readers
  let ariaLabel = 'Take photo';
  if (isCapturingOrProcessing) ariaLabel = 'Processing photo…';
  else if (isCountingDown) ariaLabel = `Timer: ${countdownRemaining} seconds remaining. Tap to cancel.`;
  else if (isReviewing) ariaLabel = 'Photo taken. Tap to return to camera.';

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      disabled={isCapturingOrProcessing}
      data-testid="shutter-button"
      data-flow={flowState}
      aria-label={ariaLabel}
      className={`
        relative w-20 h-20 max-sm:scale-90 rounded-full
        flex items-center justify-center
        p-1 select-none cursor-pointer
        focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-200 focus-visible:ring-offset-4 focus-visible:ring-offset-background
        ${isCapturingOrProcessing ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'}
        ${className}
      `}
      style={{
        // Spring easing for button press (scale to ~0.94) and snap back (scale 1.0)
        transform: isPressed ? 'scale(0.94)' : 'scale(1)',
        transition: 'transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}
    >
      {/* Outer concentric tactile ring */}
      <span
        data-testid="shutter-outer-ring"
        className={`
          absolute inset-0 rounded-full border-[3.5px]
          transition-colors duration-150
          ${
            isCapturingOrProcessing || isCountingDown
              ? 'border-accent'
              : isReviewing
              ? 'border-gray-400'
              : 'border-gray-100 hover:border-white'
          }
        `}
      />

      {/* Inner tactile shutter core */}
      <span
        data-testid="shutter-inner-core"
        className={`
          w-full h-full rounded-full
          transition-all duration-180
          flex items-center justify-center
          ${
            isCapturingOrProcessing
              ? 'bg-accent scale-75'
              : isCountingDown
              ? 'bg-accent/90 scale-90 animate-pulse'
              : isReviewing
              ? 'bg-gray-300 scale-90'
              : 'bg-gray-100 hover:bg-white scale-100'
          }
        `}
        style={{
          transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        }}
      >
        {isCountingDown && (
          <span className="font-tabular font-bold text-xs text-background tracking-wider">
            {countdownRemaining}
          </span>
        )}

        {isReviewing && (
          <span className="text-background text-sm font-bold tracking-tight">
            ✓
          </span>
        )}
      </span>
    </button>
  );
};
