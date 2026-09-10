import { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import {
  TrackedBlob,
  BlobTrackerConfig,
  DEFAULT_BLOB_TRACKER_CONFIG,
  detectBlobs,
  updateBlobTracking,
  renderBlobOverlay,
} from '../../photoModes/blobTracker';

export interface BlobTrackingOverlayProps {
  videoElement: HTMLVideoElement | null;
  active: boolean;
  sensitivity?: number;
  maxTargets?: number;
  shouldMirror?: boolean;
  onBlobsUpdated?: (blobs: TrackedBlob[]) => void;
}

export interface BlobTrackingOverlayHandle {
  getTrackedBlobs: () => TrackedBlob[];
}

const ANALYSIS_WIDTH = 160;
const ANALYSIS_HEIGHT = 90;
const TARGET_FRAME_INTERVAL_MS = 1000 / 14; // ~14 fps analysis loop

export const BlobTrackingOverlay = forwardRef<
  BlobTrackingOverlayHandle,
  BlobTrackingOverlayProps
>(
  (
    {
      videoElement,
      active,
      sensitivity = DEFAULT_BLOB_TRACKER_CONFIG.sensitivity,
      maxTargets = DEFAULT_BLOB_TRACKER_CONFIG.maxTargets,
      shouldMirror = false,
      onBlobsUpdated,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const analysisCtxRef = useRef<CanvasRenderingContext2D | null>(null);

    const prevGrayscaleRef = useRef<Uint8Array | null>(null);
    const prevTrackedRef = useRef<TrackedBlob[]>([]);
    const trackedBlobsRef = useRef<TrackedBlob[]>([]);
    const nextIdRef = useRef<{ current: number }>({ current: 1 });
    const lastAnalysisTimeRef = useRef<number>(0);
    const animFrameIdRef = useRef<number | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        getTrackedBlobs: () => trackedBlobsRef.current,
      }),
      []
    );

    // Initialize offscreen analysis canvas once
    useEffect(() => {
      const offscreen = document.createElement('canvas');
      offscreen.width = ANALYSIS_WIDTH;
      offscreen.height = ANALYSIS_HEIGHT;
      analysisCanvasRef.current = offscreen;
      analysisCtxRef.current = offscreen.getContext('2d', {
        willReadFrequently: true,
      });

      return () => {
        analysisCanvasRef.current = null;
        analysisCtxRef.current = null;
      };
    }, []);

    // Reset tracking state when deactivated
    useEffect(() => {
      if (!active) {
        prevGrayscaleRef.current = null;
        prevTrackedRef.current = [];
        trackedBlobsRef.current = [];
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
        onBlobsUpdated?.([]);
      }
    }, [active, onBlobsUpdated]);

    // Active CV Analysis and Render Loop
    useEffect(() => {
      if (!active) return;

      const config: BlobTrackerConfig = {
        ...DEFAULT_BLOB_TRACKER_CONFIG,
        sensitivity,
        maxTargets,
        analysisWidth: ANALYSIS_WIDTH,
        analysisHeight: ANALYSIS_HEIGHT,
      };

      const loop = (now: number) => {
        if (!active || document.hidden) {
          animFrameIdRef.current = requestAnimationFrame(loop);
          return;
        }

        const video = videoElement;
        const analysisCtx = analysisCtxRef.current;
        const renderCanvas = canvasRef.current;

        if (
          video &&
          analysisCtx &&
          renderCanvas &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          // Throttled analysis step (12-15 fps)
          const elapsedSinceLastAnalysis = now - lastAnalysisTimeRef.current;
          if (elapsedSinceLastAnalysis >= TARGET_FRAME_INTERVAL_MS) {
            lastAnalysisTimeRef.current = now;

            // 1. Draw downscaled frame
            analysisCtx.drawImage(
              video,
              0,
              0,
              ANALYSIS_WIDTH,
              ANALYSIS_HEIGHT
            );

            // 2. Extract ImageData
            const imageData = analysisCtx.getImageData(
              0,
              0,
              ANALYSIS_WIDTH,
              ANALYSIS_HEIGHT
            );

            // 3. Detect moving blobs
            const { blobs, currentGrayscale } = detectBlobs(
              imageData,
              prevGrayscaleRef.current,
              config
            );
            prevGrayscaleRef.current = currentGrayscale;

            // 4. Multi-target tracker matching
            const tracked = updateBlobTracking(
              blobs,
              prevTrackedRef.current,
              nextIdRef.current,
              config,
              now
            );
            prevTrackedRef.current = tracked;
            trackedBlobsRef.current = tracked;
            onBlobsUpdated?.(tracked);
          }

          // Render step (every frame for smooth pulse animations & interpolation)
          const ctx = renderCanvas.getContext('2d');
          if (ctx) {
            // Resize canvas to match display client dimensions if needed
            const dpr = window.devicePixelRatio || 1;
            const displayW = renderCanvas.clientWidth;
            const displayH = renderCanvas.clientHeight;
            const targetPixelW = Math.round(displayW * dpr);
            const targetPixelH = Math.round(displayH * dpr);

            if (
              renderCanvas.width !== targetPixelW ||
              renderCanvas.height !== targetPixelH
            ) {
              renderCanvas.width = targetPixelW;
              renderCanvas.height = targetPixelH;
            }

            ctx.clearRect(0, 0, renderCanvas.width, renderCanvas.height);

            let blobsToDraw = trackedBlobsRef.current;
            if (shouldMirror && blobsToDraw.length > 0) {
              // Horizontally mirror blob coordinates so text stays readable
              blobsToDraw = blobsToDraw.map((b) => ({
                ...b,
                minX: ANALYSIS_WIDTH - b.maxX,
                maxX: ANALYSIS_WIDTH - b.minX,
                centroidX: ANALYSIS_WIDTH - b.centroidX,
              }));
            }

            renderBlobOverlay({
              ctx,
              trackedBlobs: blobsToDraw,
              renderWidth: renderCanvas.width,
              renderHeight: renderCanvas.height,
              analysisWidth: ANALYSIS_WIDTH,
              analysisHeight: ANALYSIS_HEIGHT,
              now,
            });
          }
        }

        animFrameIdRef.current = requestAnimationFrame(loop);
      };

      animFrameIdRef.current = requestAnimationFrame(loop);

      return () => {
        if (animFrameIdRef.current !== null) {
          cancelAnimationFrame(animFrameIdRef.current);
          animFrameIdRef.current = null;
        }
      };
    }, [active, videoElement, sensitivity, maxTargets, shouldMirror, onBlobsUpdated]);

    if (!active) return null;

    return (
      <canvas
        ref={canvasRef}
        data-testid="blob-tracking-canvas"
        className="absolute inset-0 w-full h-full pointer-events-none z-[6] select-none"
        aria-hidden="true"
      />
    );
  }
);

BlobTrackingOverlay.displayName = 'BlobTrackingOverlay';
