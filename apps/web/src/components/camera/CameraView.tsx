import { useEffect, useRef, useCallback, useState, forwardRef, useImperativeHandle } from 'react';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';
import { CameraFacingMode } from '../../types/camera';
import type { Box } from '../../capture/frameGeometry';
import { useCanvasRevival } from '../../hooks/useCanvasRevival';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';
import { useFilterStore } from '../../stores/filterStore';
import { useCameraStore } from '../../stores/cameraStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { CRT_PHOSPHOR_COLORS } from '../../photoModes/crt';
import { ONE_BIT_PALETTES } from '../../photoModes/oneBit';
import { getDepthRampFloats } from '../../photoModes/depthMap';

import {
  NIGHT_VISION_PHOSPHOR_COLORS,
  NightVisionOverlay,
} from '../../photoModes/nightVision';
import { TrackedBlob } from '../../photoModes/blobTracker';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { applyCameraZoom, setTorch } from '../../camera/zoom';
import { applyExposure } from '../../camera/focus';
import {
  BlobTrackingOverlay,
  BlobTrackingOverlayHandle,
} from './BlobTrackingOverlay';

interface CameraViewProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  paused?: boolean;
  /** Where to draw the feed, in screen pixels. Without it the feed fills the screen */
  feedBox?: Box;
  /** The part of the screen that ends up in the photo. Without it that is the whole feed */
  pictureBox?: Box | null;
  onVideoReady?: (video: HTMLVideoElement) => void;
  onRendererType?: (type: 'webgl2' | 'canvas2d') => void;
}

export interface CameraViewHandle {
  getVideoElement: () => HTMLVideoElement | null;
  getRenderer: () => WebGL2Renderer | Canvas2DFallback | null;
  getTrackedBlobs: () => TrackedBlob[];
  setToneParametersDirect: (params: Partial<ToneParameters>, durationMs?: number) => void;
  /** The live preview canvas (used to record video of exactly what is on screen) */
  getCanvas?: () => HTMLCanvasElement | null;
  /** Called right after every rendered preview frame, while the canvas still holds it */
  setFrameListener?: (listener: ((canvas: HTMLCanvasElement) => void) | null) => void;
}

// ── CameraView ───────────────────────────────────────────────────────────
export const CameraView = forwardRef<CameraViewHandle, CameraViewProps>(
  (
    {
      stream,
      facingMode = 'environment',
      className = '',
      paused = false,
      feedBox,
      pictureBox,
      onVideoReady,
      onRendererType,
    },
    ref
  ) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const generation = useCanvasRevival(canvasRef);
    const containerRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<WebGL2Renderer | Canvas2DFallback | null>(null);
    const animationFrameIdRef = useRef<number | null>(null);
    const isPausedRef = useRef<boolean>(paused);

    // Use ref for container size to avoid full React re-renders on resize
    const containerSizeRef = useRef({ width: 0, height: 0 });
    const [, setContainerSize] = useState({ width: 0, height: 0 });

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
      blobSensitivity,
      blobMaxTargets,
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
    const { mirrorSelfies } = useCameraStore();
    const { activeDigicamId, activeDigicam, digicamSettings } = useDigicamStore();
    const isFrontFacing = facingMode === 'user';
    const shouldMirror = isFrontFacing && mirrorSelfies;

    const blobTrackerRef = useRef<BlobTrackingOverlayHandle>(null);
    const frameListenerRef = useRef<((canvas: HTMLCanvasElement) => void) | null>(null);

    // Expose the video element, renderer, and tracked blobs to parent via imperative handle
    useImperativeHandle(
      ref,
      () => ({
        getVideoElement: () => videoRef.current,
        getRenderer: () => rendererRef.current,
        getTrackedBlobs: () => blobTrackerRef.current?.getTrackedBlobs() ?? [],
        setToneParametersDirect: (params: Partial<ToneParameters>, durationMs = 0) => {
          if (rendererRef.current) {
            rendererRef.current.setToneParameters(params, durationMs);
          }
        },
        getCanvas: () => canvasRef.current,
        setFrameListener: (listener) => {
          frameListenerRef.current = listener;
        },
      }),
      []
    );

    // Track viewport container size and trigger renderer dimension re-measurement
    const updateContainerSize = useCallback(() => {
      let newSize = {
        width: typeof window !== 'undefined' ? window.innerWidth : 0,
        height: typeof window !== 'undefined' ? window.innerHeight : 0,
      };

      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          newSize = {
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          };
        }
      }

      if (newSize.width !== containerSizeRef.current.width || newSize.height !== containerSizeRef.current.height) {
        containerSizeRef.current = newSize;
        setContainerSize(newSize);
      }
      rendererRef.current?.invalidateDimensions();
    }, []);

    useEffect(() => {
      updateContainerSize();

      let debounceTimer: ReturnType<typeof setTimeout> | null = null;
      const debouncedUpdate = () => {
        updateContainerSize();
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(updateContainerSize, 80);
      };

      window.addEventListener('resize', debouncedUpdate);
      window.addEventListener('orientationchange', debouncedUpdate);

      // Visual Viewport API for mobile chrome retraction, keyboard, and pinch zoom
      if (typeof window !== 'undefined' && window.visualViewport) {
        window.visualViewport.addEventListener('resize', debouncedUpdate);
        window.visualViewport.addEventListener('scroll', debouncedUpdate);
      }

      // Screen Orientation API
      if (typeof screen !== 'undefined' && screen.orientation) {
        screen.orientation.addEventListener('change', debouncedUpdate);
      }

      // ResizeObserver on the actual camera viewport container
      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        // Measures the camera box again. The page is watched too, but its own size is not the one to use.
        observer = new ResizeObserver(updateContainerSize);

        if (containerRef.current) {
          observer.observe(containerRef.current);
        }
        if (document.body) {
          observer.observe(document.body);
        }
      }

      return () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        window.removeEventListener('resize', debouncedUpdate);
        window.removeEventListener('orientationchange', debouncedUpdate);
        if (typeof window !== 'undefined' && window.visualViewport) {
          window.visualViewport.removeEventListener('resize', debouncedUpdate);
          window.visualViewport.removeEventListener('scroll', debouncedUpdate);
        }
        if (typeof screen !== 'undefined' && screen.orientation) {
          screen.orientation.removeEventListener('change', debouncedUpdate);
        }
        if (observer) {
          observer.disconnect();
        }
      };
    }, [updateContainerSize]);

    // 1. Initialize WebGL2 Renderer with Canvas 2D Fallback
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        const glRenderer = new WebGL2Renderer(canvas);
        rendererRef.current = glRenderer;
        onRendererType?.('webgl2');
      } catch {
        // Fallback gracefully to 2D Canvas if WebGL2 is unsupported or failed
        try {
          const fallback = new Canvas2DFallback(canvas);
          rendererRef.current = fallback;
          onRendererType?.('canvas2d');
        } catch {
          rendererRef.current = null;
        }
      }

      return () => {
        if (rendererRef.current) {
          rendererRef.current.destroy();
          rendererRef.current = null;
        }
      };
    }, [onRendererType, generation]);

    // 2a. Sync Photographic Filter + Tonal Adjustments with WebGL2 Renderer
    useEffect(() => {
      if (!rendererRef.current) return;
      const baseFilter = getFilterById(activeFilterId);
      const isPalette = activePaletteId && activePaletteId !== 'none';
      const tintDef = isPalette
        ? getPaletteById(activePaletteId, customPalette)
        : getTintById(activeTintId, customTint);
      const params = applyAdjustments(
        baseFilter,
        adjustmentOverrides,
        tintDef,
        tintIntensity,
        isPalette ? (tintDef as any) : null,
        paletteStrength,
        {
          type: activeColorTreatment,
          monochrome: monochromeSettings,
          duotone: duotoneSettings,
        }
      );
      rendererRef.current.setToneParameters(params, 0);
    }, [
      activeFilterId,
      adjustmentOverrides,
      activeTintId,
      activePaletteId,
      tintIntensity,
      paletteStrength,
      customTint,
      customPalette,
      activeColorTreatment,
      monochromeSettings,
      duotoneSettings,
      generation,
    ]);

    // 2b. Sync Active Photo Mode & Parameters with WebGL2 Renderer
    useEffect(() => {
      if (!rendererRef.current) return;
      if ('setPhotoMode' in rendererRef.current) {
        const glRenderer = rendererRef.current as WebGL2Renderer;
        glRenderer.setPhotoMode(activePhotoModeId);
        const nvMaskMode =
          nightVisionMask === 'binocular' ? 2.0 : nightVisionMask === 'full' ? 0.0 : 1.0;
        const nvColor =
          NIGHT_VISION_PHOSPHOR_COLORS[nightVisionPhosphor] ?? [0.45, 1.0, 0.28];

        const isMonochromePhosphor = crtPhosphor !== 'color';
        glRenderer.setPhotoModeParameters({
          phosphorColor: CRT_PHOSPHOR_COLORS[crtPhosphor] ?? [0.96, 0.98, 1.0],
          isMonochromePhosphor,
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
          datamoshIntensity,
          datamoshMotion,
          datamoshBands,
          datamoshChannels: datamoshChannels ? 1.0 : 0.0,
          datamoshPersistence,
          nvColor,
          nvGain: nightVisionGain,
          nvNoise: nightVisionNoise,
          nvBloom: nightVisionBloom ? 1.0 : 0.0,
          nvGoggleMask: nvMaskMode,
          nvHexGrid: nightVisionHexGrid ? 1.0 : 0.0,
        });
      }
    }, [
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
      datamoshIntensity,
      datamoshMotion,
      datamoshBands,
      datamoshChannels,
      datamoshPersistence,
      nightVisionPhosphor,
      nightVisionMask,
      nightVisionGain,
      nightVisionNoise,
      nightVisionBloom,
      nightVisionHexGrid,
      generation,
    ]);

    // 2c. Sync Active Digicam Profile and Settings with WebGL2 Renderer
    useEffect(() => {
      if (!rendererRef.current) return;
      if ('setDigicamProfile' in rendererRef.current) {
        const glRenderer = rendererRef.current as WebGL2Renderer;
        glRenderer.setDigicamProfile(
          activeDigicamId,
          digicamSettings,
          activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
        );
      }
    }, [activeDigicamId, activeDigicam, digicamSettings, generation]);

    // 2d. The effects of old lenses and film belong to the photo, not to the strips around it
    useEffect(() => {
      const renderer = rendererRef.current;
      if (!renderer || !('setPicture' in renderer)) return;
      const picture =
        feedBox && pictureBox && feedBox.width > 0 && feedBox.height > 0
          ? {
              x: (pictureBox.left - feedBox.left) / feedBox.width,
              y: (pictureBox.top - feedBox.top) / feedBox.height,
              width: pictureBox.width / feedBox.width,
              height: pictureBox.height / feedBox.height,
            }
          : null;
      renderer.setPicture(picture, shouldMirror);
    }, [feedBox, pictureBox, shouldMirror, generation]);

    // Helper functions to manage the requestAnimationFrame render loop
    const startRenderLoop = useCallback(() => {
      if (animationFrameIdRef.current !== null) return;
      if (isPausedRef.current || document.hidden) return;

      const renderFrame = () => {
        if (isPausedRef.current || document.hidden) {
          return;
        }
        const video = videoRef.current;
        if (rendererRef.current && video) {
          const w = containerSizeRef.current.width;
          const h = containerSizeRef.current.height;
          rendererRef.current.render(video, w, h);
          if (frameListenerRef.current && canvasRef.current) {
            frameListenerRef.current(canvasRef.current);
          }
        }
        animationFrameIdRef.current = window.requestAnimationFrame(renderFrame);
      };

      animationFrameIdRef.current = window.requestAnimationFrame(renderFrame);
    }, []);

    const stopRenderLoop = useCallback(() => {
      if (animationFrameIdRef.current !== null) {
        window.cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
    }, []);

    // 3. Manage MediaStream Attachment & Render Loop
    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;

      if (stream) {
        video.srcObject = stream;
        video
          .play()
          .then(() => {
            onVideoReady?.(video);
          })
          .catch(() => {
            // Autoplay policy or interrupt handling
          });
      } else {
        video.srcObject = null;
      }

      if (!isPausedRef.current && !document.hidden) {
        startRenderLoop();
      }

      return () => {
        stopRenderLoop();
        if (video) {
          video.srcObject = null;
        }
      };
    }, [stream, onVideoReady, startRenderLoop, stopRenderLoop]);

    // 3b. Zoom: hardware zoom on cameras that support it, otherwise digital zoom in the renderer
    const zoom = useCameraStore((state) => state.zoom);
    const capabilities = useCameraStore((state) => state.capabilities);
    useEffect(() => {
      const track = stream?.getVideoTracks?.()[0];
      void applyCameraZoom(track, capabilities, zoom, rendererRef.current);
    }, [stream, zoom, capabilities, generation]);

    // 3b-2. Steady light for video (flash button in video mode)
    const torchOn = useCameraStore((state) => state.torchOn);
    useEffect(() => {
      if (!capabilities.torch) return;
      void setTorch(stream?.getVideoTracks?.()[0], torchOn);
    }, [stream, torchOn, capabilities.torch]);

    // 3c. Brightness (exposure compensation) from the tap-to-focus sun slider
    const exposure = useCameraStore((state) => state.exposure);
    useEffect(() => {
      if (!capabilities.exposure) return;
      void applyExposure(stream?.getVideoTracks?.()[0], exposure);
    }, [stream, exposure, capabilities]);

    // 4. Manage Render Loop pause/resume on paused prop changes
    useEffect(() => {
      isPausedRef.current = paused;
      if (paused) {
        stopRenderLoop();
      } else {
        startRenderLoop();
      }
    }, [paused, startRenderLoop, stopRenderLoop]);

    // 5. Manage Render Loop pause/resume on visibility changes
    useEffect(() => {
      const handleVisibilityChange = () => {
        if (document.hidden) {
          stopRenderLoop();
        } else if (!isPausedRef.current) {
          startRenderLoop();
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }, [startRenderLoop, stopRenderLoop]);

    return (
      <div
        ref={containerRef}
        className={`camera-viewport-fullscreen select-none pointer-events-none ${className}`}
        style={{
          position: 'fixed',
          ...(feedBox ? { inset: 'auto', ...feedBox } : { inset: 0, width: '100%', height: '100dvh' }),
          backgroundColor: '#0A0A0A',
        }}
        data-testid="camera-view-container"
      >
        {/*
          Offscreen video source feeding frames directly into WebGL2 textures.
          Configured with iOS webkit-playsinline and disablePictureInPicture.
        */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          disablePictureInPicture
          webkit-playsinline="true"
          x5-playsinline="true"
          crossOrigin="anonymous"
          className="hidden"
          aria-hidden="true"
          data-testid="camera-hidden-video"
        />

        {/*
          Real-time CPU-Side Computer Vision Analysis & Tactical Overlay for Blob Tracking Photo Mode
        */}
        <BlobTrackingOverlay
          ref={blobTrackerRef}
          videoElement={videoRef.current}
          active={activePhotoModeId === 'blob-tracking'}
          sensitivity={blobSensitivity}
          maxTargets={blobMaxTargets}
          shouldMirror={shouldMirror}
        />

        {/*
          Real-time Tactical HUD Overlay for Night Vision Photo Mode
        */}
        {(activePhotoModeId === 'night-vision' || activePhotoModeId === 'night_vision') && (
          <NightVisionOverlay phosphor={nightVisionPhosphor} />
        )}

        {/*
          Active WebGL2 / 2D Canvas Viewport.
          Fills its container edge-to-edge with object-cover, mirrored on front-facing camera and
          never stretched. The container is the whole screen unless the picture would not fit on it.
        */}
        <canvas
          key={generation}
          ref={canvasRef}
          data-testid="camera-canvas"
          className={`absolute inset-0 w-full h-full block object-cover select-none pointer-events-none transition-transform duration-150 ${
 shouldMirror ? '-scale-x-100' : 'scale-x-100'
 }`}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            display: 'block',
            objectFit: 'cover',
          }}
        />

      </div>
    );
  }
);

CameraView.displayName = 'CameraView';
