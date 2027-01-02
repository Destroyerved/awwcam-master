import { useEffect, useRef, useState, type FC } from 'react';
import type { EditRecipe } from '@awwcam/shared-types';
import { useCanvasRevival } from '../../hooks/useCanvasRevival';
import { WebGL2Renderer } from '../../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../../rendering/Canvas2DFallback';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { computeHistogramFromCanvas, type HistogramData } from '../../utils/histogram';
import { drawDateStamp, formatDateStamp } from '../../utils/dateStamp';
import { BeforeAfterSlider } from '../review/BeforeAfterSlider';

export type StudioZoomMode = 'fit' | '100' | '200';

export interface StudioStageCanvasProps {
  sourceBlob: Blob | null;
  rawBlob?: Blob | null;
  /** When the photo was taken, if it has the date on it */
  stampedAt?: number;
  liveStream?: MediaStream | null;
  isLivePreview?: boolean;
  showBeforeAfter: boolean;
  showZebraClipping: boolean;
  zoomMode: StudioZoomMode;
  crop: NonNullable<EditRecipe['crop']>;
  onHistogramChange?: (hist: HistogramData | null) => void;
  onRenderTick?: number;
}

export const StudioStageCanvas: FC<StudioStageCanvasProps> = ({
  sourceBlob,
  rawBlob,
  stampedAt,
  liveStream,
  isLivePreview = false,
  showBeforeAfter,
  showZebraClipping,
  zoomMode,
  crop,
  onHistogramChange,
  onRenderTick = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const generation = useCanvasRevival(canvasRef);
  const zebraCanvasRef = useRef<HTMLCanvasElement>(null);
  const dateCanvasRef = useRef<HTMLCanvasElement>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement>(null);
  const rendererRef = useRef<WebGL2Renderer | Canvas2DFallback | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [rawUrl, setRawUrl] = useState<string | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [rendererBackendLabel, setRendererBackendLabel] = useState<'WEBGL2' | 'CANVAS2D'>('WEBGL2');

  const { activeDigicamId, activeDigicam, digicamSettings } = useDigicamStore();
  const {
    activeFilterId,
    activePhotoModeId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    adjustmentOverrides,
  } = useFilterStore();
  const { activeColorTreatment, monochromeSettings, duotoneSettings } =
    useColorTreatmentStore();

  // Initialize renderer once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      rendererRef.current = new WebGL2Renderer(canvas, undefined, {
        preserveDrawingBuffer: true,
        maxEdge: 2048,
      });
      setRendererBackendLabel('WEBGL2');
    } catch {
      try {
        rendererRef.current = new Canvas2DFallback(canvas, undefined, { maxEdge: 2048 });
        setRendererBackendLabel('CANVAS2D');
      } catch {
        rendererRef.current = null;
      }
    }

    return () => {
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, [generation]);

  // Load raw comparison URL when rawBlob changes
  useEffect(() => {
    const candidate = rawBlob || sourceBlob;
    if (!candidate) {
      setRawUrl(null);
      return;
    }
    try {
      const safeBlob =
        candidate instanceof Blob
          ? candidate
          : new Blob([candidate as BlobPart], {
              type: (candidate as { type?: string }).type || 'image/jpeg',
            });
      const url = URL.createObjectURL(safeBlob);
      setRawUrl(url);
      return () => URL.revokeObjectURL(url);
    } catch {
      setRawUrl(null);
    }
  }, [rawBlob, sourceBlob]);

  // Helper to update Zebra clipping overlay & histogram
  const updateTelemetryFromCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;

    const hist = computeHistogramFromCanvas(canvas, 240);
    onHistogramChange?.(hist);

    const zebra = zebraCanvasRef.current;
    if (zebra) {
      if (!showZebraClipping) {
        const zCtx = zebra.getContext('2d');
        zCtx?.clearRect(0, 0, zebra.width, zebra.height);
      } else {
        const zw = Math.min(320, canvas.width);
        const zh = Math.max(1, Math.round((canvas.height / canvas.width) * zw));
        zebra.width = zw;
        zebra.height = zh;
        const zCtx = zebra.getContext('2d', { willReadFrequently: true });
        if (zCtx) {
          zCtx.drawImage(canvas, 0, 0, zw, zh);
          try {
            const imgData = zCtx.getImageData(0, 0, zw, zh);
            const d = imgData.data;
            for (let y = 0; y < zh; y++) {
              for (let x = 0; x < zw; x++) {
                const idx = (y * zw + x) * 4;
                const maxCh = Math.max(d[idx], d[idx + 1], d[idx + 2]);
                if (maxCh >= 248 && ((x + y) % 6 < 3)) {
                  d[idx] = 255;
                  d[idx + 1] = 46;
                  d[idx + 2] = 126;
                  d[idx + 3] = 210;
                } else {
                  d[idx + 3] = 0;
                }
              }
            }
            zCtx.putImageData(imgData, 0, 0);
          } catch {
            // Ignore readback error
          }
        }
      }
    }
  };

  // Render static photo whenever source or grading parameters change
  useEffect(() => {
    if (isLivePreview) return;
    const activeBlob = rawBlob || sourceBlob;
    if (!activeBlob) {
      loadedImageRef.current = null;
      onHistogramChange?.(null);
      return;
    }

    let cancelled = false;
    let url = '';
    try {
      const safeBlob =
        activeBlob instanceof Blob
          ? activeBlob
          : new Blob([activeBlob as BlobPart], {
              type: (activeBlob as { type?: string }).type || 'image/jpeg',
            });
      url = URL.createObjectURL(safeBlob);
    } catch {
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      loadedImageRef.current = img;

      const renderer = rendererRef.current;
      const canvas = canvasRef.current;
      if (!renderer || !canvas) return;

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

      renderer.setToneParameters(toneParams, 0);
      if ('setDigicamProfile' in renderer) {
        (renderer as WebGL2Renderer).setDigicamProfile(
          activeDigicamId,
          digicamSettings,
          activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
        );
      }
      if ('setPhotoMode' in renderer) {
        (renderer as WebGL2Renderer).setPhotoMode(activePhotoModeId);
      }

      const w = img.naturalWidth || img.width || 1280;
      const h = img.naturalHeight || img.height || 960;
      const scale = Math.min(1, 1600 / Math.max(w, h));
      renderer.renderAtResolution(img, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));

      const dateCanvas = dateCanvasRef.current;
      if (dateCanvas) {
        // Setting the size clears what was there before
        dateCanvas.width = canvas.width;
        dateCanvas.height = canvas.height;
        const ctx = stampedAt ? dateCanvas.getContext('2d') : null;
        if (ctx) {
          const day = formatDateStamp(new Date(stampedAt!));
          drawDateStamp(ctx, canvas.width, canvas.height, day, activeDigicam.camera?.stampColor);
        }
      }

      updateTelemetryFromCanvas();

      if (showBeforeAfter && typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (cancelled || !blob) return;
          const nextProc = URL.createObjectURL(blob);
          setProcessedUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextProc;
          });
        }, 'image/jpeg', 0.92);
      }
    };
    img.src = url;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [
    isLivePreview,
    sourceBlob,
    rawBlob,
    stampedAt,
    generation,
    activeDigicamId,
    activeDigicam,
    digicamSettings,
    activeFilterId,
    activePhotoModeId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    adjustmentOverrides,
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
    showZebraClipping,
    showBeforeAfter,
    onRenderTick,
  ]);

  // Live webcam preview loop inside Studio when Live Capture Dock is active
  useEffect(() => {
    if (!isLivePreview || !liveStream) return;
    const video = hiddenVideoRef.current;
    if (!video) return;

    video.srcObject = liveStream;
    void video.play?.().catch(() => {});

    let active = true;
    let frameCount = 0;

    const tick = () => {
      if (!active) return;
      const renderer = rendererRef.current;
      if (renderer && video.readyState >= 2) {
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
        renderer.setToneParameters(toneParams, 0);
        if ('setDigicamProfile' in renderer) {
          (renderer as WebGL2Renderer).setDigicamProfile(
            activeDigicamId,
            digicamSettings,
            activeDigicam?.id === activeDigicamId ? activeDigicam : undefined
          );
        }
        if ('setPhotoMode' in renderer) {
          (renderer as WebGL2Renderer).setPhotoMode(activePhotoModeId);
        }
        renderer.render(video);
        frameCount++;
        if (frameCount % 8 === 0) {
          updateTelemetryFromCanvas();
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      active = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      video.srcObject = null;
    };
  }, [
    isLivePreview,
    liveStream,
    generation,
    activeDigicamId,
    activeDigicam,
    digicamSettings,
    activeFilterId,
    activePhotoModeId,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    adjustmentOverrides,
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
    showZebraClipping,
  ]);

  useEffect(() => {
    return () => {
      if (processedUrl) URL.revokeObjectURL(processedUrl);
    };
  }, [processedUrl]);

  const zoomScale = zoomMode === '200' ? 2 : zoomMode === '100' ? 1.35 : 1;
  const hasCrop = crop.x > 0 || crop.y > 0 || crop.width < 1 || crop.height < 1;
  const isEmpty = !isLivePreview && !sourceBlob && !rawBlob;
  const isSplit = showBeforeAfter && !isLivePreview && Boolean(rawUrl && processedUrl);

  return (
    <div
      data-testid="studio-stage-canvas"
      className="relative flex h-full w-full items-center justify-center overflow-auto bg-background"
    >
      <video ref={hiddenVideoRef} muted playsInline className="hidden" />

      <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2 text-xs font-semibold">
        {rendererBackendLabel === 'CANVAS2D' && (
          <span className="rounded-full bg-gray-800 px-3 py-1 text-gray-200">Simple preview: no WebGL here</span>
        )}
        {isLivePreview && <span className="rounded-full bg-accent-deep px-3 py-1 text-white">● Live camera</span>}
      </div>

      {isSplit && (
        <div className="h-full w-full p-4">
          <BeforeAfterSlider rawSrc={rawUrl ?? ''} processedSrc={processedUrl ?? ''} />
        </div>
      )}
      {isEmpty && (
        <div className="max-w-sm p-8 text-center">
          <p className="font-display text-xl font-bold text-foreground">Pick a photo to start</p>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            Choose one on the left, or drop photos from your computer there.
          </p>
        </div>
      )}

      {/* Always in the page: the renderer is made once and keeps drawing on this canvas */}
      <div
        className={`relative max-h-full max-w-full items-center justify-center transition-transform duration-150 ${
          isEmpty || isSplit ? 'hidden' : 'flex'
        }`}
        style={{
          transform: `scale(${zoomScale}) rotate(${crop.rotationDegrees || 0}deg)`,
        }}
      >
        <canvas
          key={generation}
          ref={canvasRef}
          data-testid="studio-preview-canvas"
          className="max-h-[calc(100vh-10rem)] max-w-full rounded-lg object-contain shadow-2xl"
        />

        <canvas
          ref={dateCanvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${isLivePreview ? 'hidden' : ''}`}
        />

        <canvas
          ref={zebraCanvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
            showZebraClipping ? 'opacity-90' : 'opacity-0'
          }`}
        />

        {hasCrop && (
          <div
            data-testid="studio-crop-overlay"
            className="pointer-events-none absolute border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  );
};
