import { useEffect, useRef, useCallback, useState, forwardRef, useImperativeHandle, type FC } from 'react';
import { CameraFacingMode } from '../../types/camera';
import { AspectRatio } from '../../types/capture';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';
import { useFilterStore } from '../../stores/filterStore';
import { useCaptureStore } from '../../stores/captureStore';
import { getFilterById } from '../../filters/registry';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { aspectRatioToNumeric } from '../../capture/captureUtils';

interface CameraViewProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  onVideoReady?: (video: HTMLVideoElement) => void;
  onRendererType?: (type: 'webgl2' | 'canvas2d') => void;
}

export interface CameraViewHandle {
  getVideoElement: () => HTMLVideoElement | null;
}

// ── Crop Overlay ─────────────────────────────────────────────────────────
// CSS-only overlay that masks out-of-ratio areas with semi-transparent scrims.
// The canvas renders full-frame; this overlay is purely cosmetic.
const CropOverlay: FC<{
  aspectRatio: AspectRatio;
  containerWidth: number;
  containerHeight: number;
}> = ({ aspectRatio, containerWidth, containerHeight }) => {
  if (containerWidth <= 0 || containerHeight <= 0) return null;

  const targetAR = aspectRatioToNumeric(aspectRatio);
  const containerAR = containerWidth / containerHeight;

  // Default 4:3: if the container matches or is narrower than target, no overlay needed
  // for pillarbox. If container is wider, we show pillarbox. If taller, letterbox.

  let cropWidth: number;
  let cropHeight: number;

  if (containerAR > targetAR) {
    // Container is wider than target → pillarbox (bars on left/right)
    cropHeight = containerHeight;
    cropWidth = containerHeight * targetAR;
  } else {
    // Container is taller than target → letterbox (bars on top/bottom)
    cropWidth = containerWidth;
    cropHeight = containerWidth / targetAR;
  }

  const offsetX = (containerWidth - cropWidth) / 2;
  const offsetY = (containerHeight - cropHeight) / 2;

  // If crop matches container closely, no overlay needed
  if (offsetX < 1 && offsetY < 1) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none z-[5]"
      data-testid="crop-overlay"
      aria-hidden="true"
    >
      {/* Top scrim */}
      {offsetY > 0 && (
        <div
          className="absolute left-0 right-0 top-0 bg-black/50"
          style={{ height: `${offsetY}px` }}
        />
      )}
      {/* Bottom scrim */}
      {offsetY > 0 && (
        <div
          className="absolute left-0 right-0 bottom-0 bg-black/50"
          style={{ height: `${offsetY}px` }}
        />
      )}
      {/* Left scrim */}
      {offsetX > 0 && (
        <div
          className="absolute left-0 bg-black/50"
          style={{
            top: `${offsetY}px`,
            width: `${offsetX}px`,
            height: `${cropHeight}px`,
          }}
        />
      )}
      {/* Right scrim */}
      {offsetX > 0 && (
        <div
          className="absolute right-0 bg-black/50"
          style={{
            top: `${offsetY}px`,
            width: `${offsetX}px`,
            height: `${cropHeight}px`,
          }}
        />
      )}

      {/* Crop frame border (subtle hairline) */}
      <div
        className="absolute border border-gray-500/30"
        style={{
          left: `${offsetX}px`,
          top: `${offsetY}px`,
          width: `${cropWidth}px`,
          height: `${cropHeight}px`,
        }}
      />
    </div>
  );
};

// ── CameraView ───────────────────────────────────────────────────────────
export const CameraView = forwardRef<CameraViewHandle, CameraViewProps>(
  (
    {
      stream,
      facingMode = 'environment',
      className = '',
      onVideoReady,
      onRendererType,
    },
    ref
  ) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const rendererRef = useRef<WebGL2Renderer | Canvas2DFallback | null>(null);
    const animationFrameIdRef = useRef<number | null>(null);
    const isPausedRef = useRef<boolean>(false);

    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

    const { activeFilterId, adjustmentOverrides } = useFilterStore();
    const { aspectRatio } = useCaptureStore();
    const isFrontFacing = facingMode === 'user';

    // Expose the video element to parent via imperative handle
    useImperativeHandle(
      ref,
      () => ({
        getVideoElement: () => videoRef.current,
      }),
      []
    );

    // Track container size for crop overlay positioning
    const updateContainerSize = useCallback(() => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setContainerSize({ width: rect.width, height: rect.height });
      }
    }, []);

    useEffect(() => {
      updateContainerSize();

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => {
          updateContainerSize();
        });

        if (containerRef.current) {
          observer.observe(containerRef.current);
        }

        return () => {
          observer.disconnect();
        };
      }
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
    }, [onRendererType]);

    // 2. Drive Shader Tone Parameters from Active Filter & Adjustments via applyAdjustments
    useEffect(() => {
      if (!rendererRef.current) return;

      const activeFilter = getFilterById(activeFilterId);
      const targetParams = applyAdjustments(activeFilter, adjustmentOverrides);

      rendererRef.current.setToneParameters(targetParams, 150);
    }, [activeFilterId, adjustmentOverrides]);

    // 3. Manage MediaStream Attachment & Render Loop with Visibility Handling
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

      // Render loop powered by requestAnimationFrame
      const renderFrame = () => {
        if (!isPausedRef.current && rendererRef.current && video) {
          rendererRef.current.render(video);
        }
        animationFrameIdRef.current = requestAnimationFrame(renderFrame);
      };

      // Start render loop
      animationFrameIdRef.current = requestAnimationFrame(renderFrame);

      // Pause rendering when tab is hidden or backgrounded
      const handleVisibilityChange = () => {
        if (document.hidden) {
          isPausedRef.current = true;
          if (animationFrameIdRef.current !== null) {
            cancelAnimationFrame(animationFrameIdRef.current);
            animationFrameIdRef.current = null;
          }
        } else {
          isPausedRef.current = false;
          if (animationFrameIdRef.current === null) {
            animationFrameIdRef.current = requestAnimationFrame(renderFrame);
          }
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (animationFrameIdRef.current !== null) {
          cancelAnimationFrame(animationFrameIdRef.current);
          animationFrameIdRef.current = null;
        }
        if (video) {
          video.srcObject = null;
        }
      };
    }, [stream, onVideoReady]);

    return (
      <div
        ref={containerRef}
        className={`relative w-full h-full overflow-hidden bg-background ${className}`}
        data-testid="camera-view-container"
      >
        {/*
          Offscreen video source feeding frames directly into WebGL2 textures.
        */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="hidden"
          aria-hidden="true"
          data-testid="camera-hidden-video"
        />

        {/*
          Active WebGL2 / 2D Canvas Viewport.
          Mirrored with scaleX(-1) for front-facing camera preview only.
        */}
        <canvas
          ref={canvasRef}
          data-testid="camera-canvas"
          className={`w-full h-full object-cover select-none pointer-events-none transition-transform duration-150 ${
            isFrontFacing ? '-scale-x-100' : 'scale-x-100'
          }`}
        />

        {/* Crop Overlay — shows active aspect ratio frame */}
        <CropOverlay
          aspectRatio={aspectRatio}
          containerWidth={containerSize.width}
          containerHeight={containerSize.height}
        />
      </div>
    );
  }
);

CameraView.displayName = 'CameraView';
