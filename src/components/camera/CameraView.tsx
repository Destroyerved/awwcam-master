import { useEffect, useRef, type FC } from 'react';
import { CameraFacingMode } from '../../types/camera';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';

interface CameraViewProps {
  stream: MediaStream | null;
  facingMode?: CameraFacingMode;
  className?: string;
  onVideoReady?: (video: HTMLVideoElement) => void;
  onRendererType?: (type: 'webgl2' | 'canvas2d') => void;
}

export const CameraView: FC<CameraViewProps> = ({
  stream,
  facingMode = 'environment',
  className = '',
  onVideoReady,
  onRendererType,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGL2Renderer | Canvas2DFallback | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const isPausedRef = useRef<boolean>(false);

  const isFrontFacing = facingMode === 'user';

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

  // 2. Manage MediaStream Attachment & Render Loop with Visibility Handling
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
    </div>
  );
};
