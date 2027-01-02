import type { EditRecipe } from '@awwcam/shared-types';
import { AspectRatio, CustomDimensions, OutputResolution } from '../types/capture';
import { ToneParameters, WebGL2Renderer, RenderSource, PhotoModeParameters } from '../rendering/WebGL2Renderer';
import { Canvas2DFallback } from '../rendering/Canvas2DFallback';
import type { PictureRect } from '../rendering/filmStage';
import { getTrackDimensions, calculateCappedDimensions } from '../rendering/resolution';
import { computeCropRect, calculateOutputDimensions, generateFilename } from './captureUtils';
import { compositeReceiptImage } from '../photoModes/receiptPaper';
import { renderBlobOverlay } from '../photoModes/blobTracker';
import { renderNightVisionHUD } from '../photoModes/nightVision';
import type { DigicamSettings } from '../stores/digicamStore';
import type { DigicamProfile } from '../digicams/types';
import { compositeFrame, compositeFrameFromBlob } from '../frames/frameCompositor';
import type { FrameSettings, FrameId } from '../types/frame';
import { getDigicamById } from '../digicams/registry';
import { drawDateStamp, formatDateStamp } from '../utils/dateStamp';
import { stripApp1ExifFromJpegBlob } from '../utils/exifParser';

export interface CaptureResult {
  blob: Blob;
  rawBlob: Blob;
  framedBlob?: Blob;
  filename: string;
  width: number;
  height: number;
  framedWidth?: number;
  framedHeight?: number;
  frameId?: FrameId;
  /** When the photo was taken, if it has that date printed on it. Editing prints the same date again. */
  stampedAt?: number;
  colorTreatmentType?: 'none' | 'monochrome' | 'duotone';
  monochromeColor?: string;
  monochromeStrength?: number;
  duotoneShadowColor?: string;
  duotoneHighlightColor?: string;
  duotoneStrength?: number;
  duotoneMidpoint?: number;
}

export class CaptureError extends Error {
  public readonly code: 'VIDEO_NOT_READY' | 'CANVAS_TAINTED' | 'ENCODE_FAILED' | 'OOM' | 'WEBGL_FAILED';

  constructor(code: CaptureError['code'], message: string) {
    super(message);
    this.name = 'CaptureError';
    this.code = code;
  }
}

// ── Encode Worker Pool ──────────────────────────────────────────────────

let encodeWorker: Worker | null = null;
let workerSupported: boolean | null = null;
let workerMessageId = 0;
const pendingWorkerJobs = new Map<number, {
  resolve: (blob: Blob) => void;
  reject: (err: Error) => void;
}>();

function getEncodeWorker(): Worker | null {
  // Only probe once
  if (workerSupported === false) return null;

  if (!encodeWorker) {
    try {
      // Vite handles `?worker` imports. Use inline worker as fallback.
      if (typeof OffscreenCanvas === 'undefined') {
        workerSupported = false;
        return null;
      }

      encodeWorker = new Worker(
        new URL('./encodeWorker.ts', import.meta.url),
        { type: 'module' }
      );

      encodeWorker.onmessage = (e: MessageEvent) => {
        const { id, blob, error } = e.data;
        const job = pendingWorkerJobs.get(id);
        if (job) {
          pendingWorkerJobs.delete(id);
          if (error) {
            job.reject(new Error(error));
          } else {
            job.resolve(blob);
          }
        }
      };

      encodeWorker.onerror = () => {
        // Worker failed to load — fall back permanently
        workerSupported = false;
        encodeWorker = null;
        // Reject all pending jobs
        for (const [, job] of pendingWorkerJobs) {
          job.reject(new Error('Encode worker crashed'));
        }
        pendingWorkerJobs.clear();
      };

      workerSupported = true;
    } catch {
      workerSupported = false;
      return null;
    }
  }

  return encodeWorker;
}

/**
 * Encode a canvas to JPEG via the worker (off main thread) when supported,
 * or fall back to main-thread toBlob.
 */
async function encodeCanvasToBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  const worker = getEncodeWorker();

  if (worker && typeof createImageBitmap !== 'undefined') {
    try {
      const bitmap = await createImageBitmap(canvas);
      const id = ++workerMessageId;

      return new Promise<Blob>((resolve, reject) => {
        pendingWorkerJobs.set(id, { resolve, reject });
        worker.postMessage({ id, bitmap, quality }, [bitmap]);
      });
    } catch {
      // createImageBitmap failed, fall through to main-thread path
    }
  }

  // Main-thread fallback
  return canvasToBlob(canvas, quality);
}

export type ExportImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Helper to encode an HTMLCanvasElement into a JPEG, PNG, or WebP Blob.
 */
export function canvasToFormattedBlob(
  canvas: HTMLCanvasElement,
  format: ExportImageFormat = 'image/jpeg',
  quality = 0.92
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(
              new CaptureError(
                'ENCODE_FAILED',
                `Image encoding (${format}) returned null. The image may be too large or the canvas is tainted.`
              )
            );
            return;
          }
          resolve(result);
        },
        format,
        format === 'image/png' ? undefined : quality
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'SecurityError') {
        reject(
          new CaptureError(
            'CANVAS_TAINTED',
            'Canvas is tainted by cross-origin data. Capture is not allowed.'
          )
        );
      } else {
        reject(
          new CaptureError(
            'ENCODE_FAILED',
            `Image encoding failed: ${err instanceof Error ? err.message : 'Unknown error'}`
          )
        );
      }
    }
  });
}

/**
 * Helper to encode an HTMLCanvasElement into a JPEG Blob.
 */
export function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return canvasToFormattedBlob(canvas, 'image/jpeg', quality);
}

/**
 * Release a canvas backing store by zeroing its dimensions.
 * This eagerly frees GPU/CPU memory that would otherwise linger.
 */
function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/** Prints the day a photo was taken into its corner, in the color of the camera that took it. */
function printDate(canvas: HTMLCanvasElement, takenAt: number, profile: DigicamProfile | null | undefined): void {
  const ctx = canvas.getContext('2d');
  if (ctx) drawDateStamp(ctx, canvas.width, canvas.height, formatDateStamp(new Date(takenAt)), profile?.camera?.stampColor);
}

/** What a photo needs besides its colors. The film effects follow the picture, not the whole camera frame. */
function preparePhoto(
  renderer: WebGL2Renderer | Canvas2DFallback,
  digitalZoom = 1,
  picture: PictureRect | null = null,
  mirrored = false
): void {
  if (!(renderer instanceof WebGL2Renderer)) return;
  // The pooled renderer keeps what the last photo needed, so always set both
  renderer.setDigitalZoom(digitalZoom);
  renderer.setPicture(picture, mirrored);
}

// ── Offscreen WebGL Context Pool ────────────────────────────────────────

let pooledCanvas: HTMLCanvasElement | null = null;
let pooledRenderer: WebGL2Renderer | null = null;
let poolInUse = false;

function acquirePooledRenderer(
  toneParams: ToneParameters,
  width: number,
  height: number,
  photoModeId?: string,
  photoModeParams?: Partial<PhotoModeParameters>,
  digicamId?: string | null,
  digicamSettings?: Partial<DigicamSettings>,
  digicamProfileOverride?: DigicamProfile | null
): { canvas: HTMLCanvasElement; renderer: WebGL2Renderer } | null {
  if (poolInUse) return null; // Already in use, caller must create a fresh one
  if (pooledRenderer?.isLost) {
    pooledRenderer = null;
    pooledCanvas = null;
  }

  try {
    if (!pooledCanvas) {
      pooledCanvas = document.createElement('canvas');
    }

    if (!pooledRenderer) {
      pooledRenderer = new WebGL2Renderer(pooledCanvas, toneParams, {
        preserveDrawingBuffer: true,
        maxEdge: Infinity,
      });
    }

    // Resize if needed
    pooledCanvas.width = width;
    pooledCanvas.height = height;

    pooledRenderer.setToneParameters(toneParams, 0);
    pooledRenderer.setDigicamProfile(digicamId ?? null, digicamSettings, digicamProfileOverride);
    if (photoModeId) {
      pooledRenderer.setPhotoMode(photoModeId);
      if (photoModeParams) {
        pooledRenderer.setPhotoModeParameters(photoModeParams);
      }
    } else {
      pooledRenderer.setPhotoMode('none');
    }
    poolInUse = true;

    return { canvas: pooledCanvas, renderer: pooledRenderer };
  } catch {
    // WebGL context creation failed
    pooledRenderer?.destroy();
    pooledRenderer = null;
    pooledCanvas = null;
    return null;
  }
}

function releasePooledRenderer(): void {
  poolInUse = false;
}

/**
 * Reprocesses a full-res raw source (e.g. HTMLImageElement, HTMLCanvasElement, ImageBitmap)
 * through the WebGL2 shader pipeline (with Canvas2D fallback) and encodes to a Blob.
 * Uses a pooled WebGL context to avoid context thrashing on repeated calls.
 */
export async function reprocessFrame(
  source: RenderSource,
  width: number,
  height: number,
  toneParams: ToneParameters,
  photoModeId?: string,
  photoModeParams?: Partial<PhotoModeParameters>,
  digicamId?: string | null,
  digicamSettings?: Partial<DigicamSettings>,
  digicamProfileOverride?: DigicamProfile | null,
  format: ExportImageFormat = 'image/jpeg',
  quality = 0.92,
  /** Prints this date on the photo again */
  stampedAt?: number
): Promise<Blob> {
  const withExtras = (rendered: HTMLCanvasElement): HTMLCanvasElement => {
    let canvas = rendered;
    if (stampedAt) {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(rendered, 0, 0);
      printDate(canvas, stampedAt, digicamProfileOverride ?? getDigicamById(digicamId ?? ''));
    }
    return photoModeId === 'receipt' || photoModeId === 'receipt-paper' ? compositeReceiptImage(canvas) : canvas;
  };

  const encode = (canvas: HTMLCanvasElement): Promise<Blob> =>
    format === 'image/jpeg' ? encodeCanvasToBlob(canvas, quality) : canvasToFormattedBlob(canvas, format, quality);

  /**
   * Nothing if the browser took the graphics chip away meanwhile, because the picture is black then.
   * Without the chip only a simpler version of the look is possible, which `acceptSimple` allows.
   */
  const develop = async (acceptSimple: boolean): Promise<Blob | null> => {
    // Try pooled renderer first
    const pooled = acquirePooledRenderer(
      toneParams,
      width,
      height,
      photoModeId,
      photoModeParams,
      digicamId,
      digicamSettings,
      digicamProfileOverride
    );

    if (pooled) {
      try {
        preparePhoto(pooled.renderer);
        pooled.renderer.renderAtResolution(source, width, height);
        const blob = await encode(withExtras(pooled.canvas));
        return pooled.renderer.isLost ? null : blob;
      } finally {
        releasePooledRenderer();
      }
    }

    // Fallback: create a fresh context (pool was busy or failed)
    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = width;
    offscreenCanvas.height = height;

    let renderer: WebGL2Renderer | Canvas2DFallback | null = null;
    try {
      try {
        const glRenderer = new WebGL2Renderer(offscreenCanvas, toneParams, {
          preserveDrawingBuffer: true,
          maxEdge: Infinity,
        });
        glRenderer.setToneParameters(toneParams, 0);
        glRenderer.setDigicamProfile(digicamId ?? null, digicamSettings, digicamProfileOverride);
        if (photoModeId) {
          glRenderer.setPhotoMode(photoModeId);
          if (photoModeParams) {
            glRenderer.setPhotoModeParameters(photoModeParams);
          }
        }
        glRenderer.renderAtResolution(source, width, height);
        renderer = glRenderer;
      } catch {
        if (!acceptSimple) return null;
        // Fallback to Canvas2D if WebGL2 is not available (e.g. headless / test / unsupported)
        const fallback = new Canvas2DFallback(offscreenCanvas, toneParams);
        fallback.setToneParameters(toneParams, 0);
        fallback.render(source);
        renderer = fallback;
      }

      const blob = await encode(withExtras(offscreenCanvas));
      return renderer instanceof WebGL2Renderer && renderer.isLost ? null : blob;
    } finally {
      renderer?.destroy();
      releaseCanvas(offscreenCanvas);
    }
  };

  let blob = await develop(true);
  for (let attempt = 1; !blob && attempt <= 3; attempt++) {
    // The chip needs a moment to come back
    await new Promise((resolve) => setTimeout(resolve, 400));
    blob = await develop(attempt === 3);
  }
  if (!blob) throw new CaptureError('WEBGL_FAILED', 'The phone ran out of memory for graphics. Please try again.');
  return blob;
}

/**
 * Captures the current frame at native resolution, processes it through the
 * identical WebGL2 shader pipeline, center-crops to the selected aspect ratio,
 * and encodes both raw and processed versions as JPEGs.
 *
 * Two-stage approach:
 *   Stage A: Render full video through shader on an offscreen WebGL2 canvas at native res.
 *   Stage B: Center-crop the rendered output onto a final 2D canvas, AND center-crop
 *            the raw video onto a raw 2D canvas, then encode both in parallel.
 *
 * Encoding is offloaded to a Web Worker (OffscreenCanvas) where supported.
 */
/**
 * Maps a crop rectangle taken from a digitally zoomed render back to the unzoomed frame:
 * zooming by z around the center turns a point x into W/2 + (x - W/2) / z.
 */
export function zoomCropRect(
  crop: { sx: number; sy: number; sw: number; sh: number },
  frameWidth: number,
  frameHeight: number,
  zoom: number
): { sx: number; sy: number; sw: number; sh: number } {
  if (!(zoom > 1)) return crop;
  return {
    sx: frameWidth / 2 + (crop.sx - frameWidth / 2) / zoom,
    sy: frameHeight / 2 + (crop.sy - frameHeight / 2) / zoom,
    sw: crop.sw / zoom,
    sh: crop.sh / zoom,
  };
}

export async function captureFrame(
  video: HTMLVideoElement,
  aspectRatio: AspectRatio,
  toneParams: ToneParameters,
  onFrameGrab?: () => void,
  photoModeId?: string,
  photoModeParams?: Partial<PhotoModeParameters>,
  mirror = false,
  digicamId?: string | null,
  digicamSettings?: Partial<DigicamSettings>,
  customDimensions?: CustomDimensions,
  outputResolution: OutputResolution = 'maximum',
  frameSettings?: FrameSettings,
  activeDigicamName?: string,
  digicamProfileOverride?: DigicamProfile | null,
  digitalZoom = 1
): Promise<CaptureResult> {
  // 1. Validate video readiness
  if (
    !video ||
    video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
    !video.videoWidth ||
    !video.videoHeight
  ) {
    throw new CaptureError(
      'VIDEO_NOT_READY',
      'Video source is not ready for capture. Ensure the camera feed is active.'
    );
  }

  const streamDims = getTrackDimensions(video, video.videoWidth || 1920, video.videoHeight || 1080);
  const nativeWidth = streamDims.width;
  const nativeHeight = streamDims.height;
  const crop = computeCropRect(nativeWidth, nativeHeight, aspectRatio, customDimensions);
  const takenAt = Date.now();
  const profile = digicamProfileOverride ?? (digicamId ? getDigicamById(digicamId) : null);
  // The Digicam Date frame prints a date of its own
  const stampsDate = Boolean(digicamSettings?.dateStamp) && frameSettings?.frameId !== 'digicam_date';

  // 2. Stage A: Render full-frame through WebGL2 shader at native resolution
  // Use pooled renderer when available to avoid context thrashing
  let offscreenGLCanvas: HTMLCanvasElement;
  let offscreenRenderer: WebGL2Renderer | Canvas2DFallback | null = null;
  let usingPool = false;

  try {
    const pooled = acquirePooledRenderer(
      toneParams,
      nativeWidth,
      nativeHeight,
      photoModeId,
      photoModeParams,
      digicamId,
      digicamSettings,
      digicamProfileOverride
    );
    if (pooled) {
      offscreenGLCanvas = pooled.canvas;
      offscreenRenderer = pooled.renderer;
      usingPool = true;
    } else {
      offscreenGLCanvas = document.createElement('canvas');
      offscreenGLCanvas.width = nativeWidth;
      offscreenGLCanvas.height = nativeHeight;
      try {
        const glRenderer = new WebGL2Renderer(offscreenGLCanvas, toneParams, {
          preserveDrawingBuffer: true,
          maxEdge: Infinity,
        });
        glRenderer.setToneParameters(toneParams, 0);
        glRenderer.setDigicamProfile(digicamId ?? null, digicamSettings, digicamProfileOverride);
        if (photoModeId) {
          glRenderer.setPhotoMode(photoModeId);
          if (photoModeParams) {
            glRenderer.setPhotoModeParameters(photoModeParams);
          }
        }
        offscreenRenderer = glRenderer;
      } catch {
        // Fallback to Canvas2D if WebGL2 is unsupported / headless
        const fallback = new Canvas2DFallback(offscreenGLCanvas, toneParams);
        fallback.setToneParameters(toneParams, 0);
        offscreenRenderer = fallback;
      }
    }

    // Same zoom as the preview, and the film effects belong to the part that is cut out below
    preparePhoto(
      offscreenRenderer,
      digitalZoom,
      {
        x: crop.sx / nativeWidth,
        y: crop.sy / nativeHeight,
        width: crop.sw / nativeWidth,
        height: crop.sh / nativeHeight,
      },
      mirror
    );

    // Render one frame at native resolution (Exact frame grab)
    offscreenRenderer.renderAtResolution(video, nativeWidth, nativeHeight);

    // Synchronously notify frame grab moment
    onFrameGrab?.();
  } catch (err) {
    if (usingPool) {
      releasePooledRenderer();
    } else {
      offscreenRenderer?.destroy();
    }

    if (err instanceof Error && err.message.includes('WebGL2')) {
      throw new CaptureError(
        'WEBGL_FAILED',
        'Failed to initialize WebGL2 for capture. Your device may not support high-resolution rendering.'
      );
    }

    // Likely OOM when allocating large canvas
    throw new CaptureError(
      'OOM',
      `Failed to allocate capture buffer (${nativeWidth}×${nativeHeight}). Device may be low on memory.`
    );
  }

  // 3. Stage B: Center-crop the rendered output & raw video frame with outputResolution caps
  const targetDims = calculateOutputDimensions(crop.sw, crop.sh, outputResolution);
  let finalWidth = targetDims.width;
  let finalHeight = targetDims.height;

  let cropCanvas: HTMLCanvasElement;
  let rawCropCanvas: HTMLCanvasElement;
  let cropCtx: CanvasRenderingContext2D | null;
  let rawCropCtx: CanvasRenderingContext2D | null;

  try {
    // Processed canvas
    cropCanvas = document.createElement('canvas');
    cropCanvas.width = finalWidth;
    cropCanvas.height = finalHeight;
    cropCtx = cropCanvas.getContext('2d');

    // Raw (unprocessed camera frame) canvas
    rawCropCanvas = document.createElement('canvas');
    rawCropCanvas.width = finalWidth;
    rawCropCanvas.height = finalHeight;
    rawCropCtx = rawCropCanvas.getContext('2d');

    if (!cropCtx || !rawCropCtx) {
      throw new Error('Failed to get 2D context for crop canvas');
    }

    // Draw the cropped region from the processed WebGL output (with horizontal mirroring if selfie)
    if (mirror) {
      cropCtx.save();
      cropCtx.translate(finalWidth, 0);
      cropCtx.scale(-1, 1);
    }
    cropCtx.drawImage(
      offscreenGLCanvas,
      crop.sx, crop.sy, crop.sw, crop.sh,  // source rect
      0, 0, finalWidth, finalHeight          // dest rect
    );
    if (mirror) {
      cropCtx.restore();
    }

    // The date goes on the picture, so the paper of a camera ends up around it
    if (stampsDate) printDate(cropCanvas, takenAt, profile);

    // Draw the identical cropped region directly from the raw video (with matching horizontal mirroring)
    if (mirror) {
      rawCropCtx.save();
      rawCropCtx.translate(finalWidth, 0);
      rawCropCtx.scale(-1, 1);
    }
    // The processed frame is zoomed around the center; take the same region from the raw video
    const rawCrop = zoomCropRect(crop, nativeWidth, nativeHeight, digitalZoom);
    rawCropCtx.drawImage(
      video,
      rawCrop.sx, rawCrop.sy, rawCrop.sw, rawCrop.sh,  // source rect
      0, 0, finalWidth, finalHeight                    // dest rect
    );
    if (mirror) {
      rawCropCtx.restore();
    }

    // If active photo mode is Receipt Paper, composite the printed receipt chrome
    if (photoModeId === 'receipt' || photoModeId === 'receipt-paper') {
      const comp = compositeReceiptImage(cropCanvas);
      cropCanvas = comp;
      finalWidth = comp.width;
      finalHeight = comp.height;
    }

    // If active photo mode is Blob Tracking, composite the tactical HUD reticles & telemetry
    if (
      (photoModeId === 'blob-tracking' || photoModeId === 'blob_tracking') &&
      photoModeParams?.trackedBlobs &&
      photoModeParams.trackedBlobs.length > 0
    ) {
      const analysisW = 160;
      const analysisH = 90;
      let inputBlobs = photoModeParams.trackedBlobs;
      if (mirror) {
        inputBlobs = inputBlobs.map((b) => ({
          ...b,
          minX: analysisW - b.maxX,
          maxX: analysisW - b.minX,
          centroidX: analysisW - b.centroidX,
        }));
      }
      const transformedBlobs = inputBlobs.map((blob) => {
        const origVideoMinX = (blob.minX / analysisW) * nativeWidth;
        const origVideoMaxX = (blob.maxX / analysisW) * nativeWidth;
        const origVideoMinY = (blob.minY / analysisH) * nativeHeight;
        const origVideoMaxY = (blob.maxY / analysisH) * nativeHeight;
        const origVideoCentroidX = (blob.centroidX / analysisW) * nativeWidth;
        const origVideoCentroidY = (blob.centroidY / analysisH) * nativeHeight;

        return {
          ...blob,
          minX: origVideoMinX - crop.sx,
          maxX: origVideoMaxX - crop.sx,
          minY: origVideoMinY - crop.sy,
          maxY: origVideoMaxY - crop.sy,
          centroidX: origVideoCentroidX - crop.sx,
          centroidY: origVideoCentroidY - crop.sy,
        };
      });

      renderBlobOverlay({
        ctx: cropCtx,
        trackedBlobs: transformedBlobs,
        renderWidth: finalWidth,
        renderHeight: finalHeight,
        analysisWidth: finalWidth,
        analysisHeight: finalHeight,
      });
    }

    // If active photo mode is Night Vision, composite the tactical HUD readouts
    if (photoModeId === 'night-vision' || photoModeId === 'night_vision') {
      renderNightVisionHUD({
        ctx: cropCtx,
        width: finalWidth,
        height: finalHeight,
      });
    }
  } catch (err) {
    if (usingPool) {
      releasePooledRenderer();
    } else {
      offscreenRenderer!.destroy();
    }

    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new CaptureError(
        'CANVAS_TAINTED',
        'Canvas is tainted by cross-origin data. Capture is not allowed.'
      );
    }

    throw new CaptureError(
      'OOM',
      `Failed to allocate crop buffer (${finalWidth}×${finalHeight}). Device may be low on memory.`
    );
  }

  // 4. Release offscreen WebGL resources
  if (usingPool) {
    releasePooledRenderer();
  } else {
    offscreenRenderer!.destroy();
    releaseCanvas(offscreenGLCanvas!);
  }

  // 5. Photographic Frame Compositing (if active frame is selected)
  let framedCanvas: HTMLCanvasElement | null = null;
  let framedWidth: number | undefined;
  let framedHeight: number | undefined;

  if (frameSettings && frameSettings.frameId !== 'none') {
    try {
      framedCanvas = compositeFrame({
        sourceCanvas: cropCanvas!,
        settings: frameSettings,
        activeDigicamName,
      });
      framedWidth = framedCanvas.width;
      framedHeight = framedCanvas.height;
    } catch (err) {
      console.error('[Capture] Frame compositing failed:', err);
      framedCanvas = null;
    }
  }

  // 6. Encode processed, raw, and framed frames to JPEG blobs in parallel (off main thread when possible)
  const encoded = await Promise.all([
    encodeCanvasToBlob(cropCanvas!, 0.92),
    encodeCanvasToBlob(rawCropCanvas!, 0.92),
    framedCanvas ? encodeCanvasToBlob(framedCanvas, 0.92) : Promise.resolve(undefined),
  ]);
  const rawBlob = encoded[1];
  let [blob, , framedBlob] = encoded;

  if (offscreenRenderer instanceof WebGL2Renderer && offscreenRenderer.isLost) {
    // The picture stayed black, but the camera frame is safe: develop the photo again from that
    blob = await reprocessFrame(
      rawCropCanvas!,
      rawCropCanvas!.width,
      rawCropCanvas!.height,
      toneParams,
      photoModeId,
      photoModeParams,
      digicamId,
      digicamSettings,
      digicamProfileOverride,
      'image/jpeg',
      0.92,
      stampsDate ? takenAt : undefined
    ).catch(() => rawBlob);
    if (framedCanvas && frameSettings) {
      framedBlob = (await compositeFrameFromBlob(blob, frameSettings, activeDigicamName)).blob;
    }
  }

  // 7. Release crop canvas backing stores
  releaseCanvas(cropCanvas!);
  releaseCanvas(rawCropCanvas!);
  if (framedCanvas && framedCanvas !== cropCanvas) {
    releaseCanvas(framedCanvas);
  }

  const filename = generateFilename();

  return {
    blob,
    rawBlob,
    framedBlob,
    filename,
    width: finalWidth,
    height: finalHeight,
    framedWidth,
    framedHeight,
    frameId: frameSettings?.frameId,
    ...(stampsDate ? { stampedAt: takenAt } : {}),
  };
}

/**
 * Triggers a browser download of the captured blob.
 * Supports downloading with or without the active photographic frame.
 */
export function downloadCapture(result: CaptureResult, withFrame = false): void {
  const blobToDownload = withFrame && result.framedBlob ? result.framedBlob : result.blob;
  const url = URL.createObjectURL(blobToDownload);
  const a = document.createElement('a');
  a.href = url;
  const filename =
    withFrame && result.framedBlob && !result.filename.includes('_framed')
      ? result.filename.replace(/\.jpg$/, '_framed.jpg')
      : result.filename;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  // Cleanup
  requestAnimationFrame(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

export interface StudioExportOptions {
  sourceBlob: Blob;
  rawBlob?: Blob;
  sourceType: 'edited' | 'original';
  format: ExportImageFormat;
  quality: number; // 0.5 - 1.0
  maxEdge: number; // 0 = original native size
  includeFrame: boolean;
  stripGps: boolean;
  width: number;
  height: number;
  toneParams?: ToneParameters;
  photoModeId?: string;
  photoModeParams?: Partial<PhotoModeParameters>;
  digicamId?: string | null;
  digicamSettings?: Partial<DigicamSettings>;
  digicamProfileOverride?: DigicamProfile | null;
  frameSettings?: FrameSettings;
  activeDigicamName?: string;
  crop?: EditRecipe['crop'];
  aspectRatio?: AspectRatio;
  /** When the photo was taken, if it has the date on it */
  stampedAt?: number;
}

async function decodeBlobToSource(blob: Blob): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const safeBlob =
    blob instanceof Blob
      ? blob
      : new Blob([blob as BlobPart], {
          type: (blob as { type?: string }).type || 'image/jpeg',
        });

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(safeBlob);
      return {
        source: bitmap,
        width: bitmap.width || 1920,
        height: bitmap.height || 1080,
        cleanup: () => bitmap.close?.(),
      };
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  const url = URL.createObjectURL(safeBlob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        source: img,
        width: img.naturalWidth || img.width || 1920,
        height: img.naturalHeight || img.height || 1080,
        cleanup: () => {},
      });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Exports a Studio image with configurable format (JPEG/PNG/WebP), quality, max edge,
 * edited vs original source, optional framing, crop, and GPS privacy scrubbing.
 */
export async function exportStudioImage(options: StudioExportOptions): Promise<{
  blob: Blob;
  width: number;
  height: number;
  extension: 'jpg' | 'png' | 'webp';
}> {
  const extension: 'jpg' | 'png' | 'webp' =
    options.format === 'image/png' ? 'png' : options.format === 'image/webp' ? 'webp' : 'jpg';

  if (
    options.sourceType === 'original' &&
    !options.includeFrame &&
    options.maxEdge === 0 &&
    options.format === 'image/jpeg' &&
    options.rawBlob
  ) {
    const safeBlob = options.stripGps
      ? await stripApp1ExifFromJpegBlob(options.rawBlob)
      : options.rawBlob;
    return {
      blob: safeBlob,
      width: options.width,
      height: options.height,
      extension,
    };
  }

  // An edit starts from the original. The saved photo already has its look, date and frame on it.
  const activeBlob =
    options.rawBlob && (options.sourceType === 'original' || options.toneParams) ? options.rawBlob : options.sourceBlob;

  const decoded = await decodeBlobToSource(activeBlob);
  try {
    let targetW = decoded.width;
    let targetH = decoded.height;

    if (options.maxEdge > 0 && Math.max(targetW, targetH) > options.maxEdge) {
      const capped = calculateCappedDimensions(targetW, targetH, options.maxEdge);
      targetW = capped.width;
      targetH = capped.height;
    }

    let workingCanvas = document.createElement('canvas');
    workingCanvas.width = Math.max(1, targetW);
    workingCanvas.height = Math.max(1, targetH);

    if (options.sourceType === 'edited' && options.toneParams && options.rawBlob) {
      const renderedBlob = await reprocessFrame(
        decoded.source,
        workingCanvas.width,
        workingCanvas.height,
        options.toneParams,
        options.photoModeId,
        options.photoModeParams,
        options.digicamId,
        options.digicamSettings,
        options.digicamProfileOverride,
        'image/png',
        1.0,
        options.stampedAt
      );
      const renderedDecoded = await decodeBlobToSource(renderedBlob);
      try {
        const wCtx = workingCanvas.getContext('2d');
        wCtx?.drawImage(renderedDecoded.source, 0, 0, workingCanvas.width, workingCanvas.height);
      } finally {
        renderedDecoded.cleanup();
      }
    } else {
      const wCtx = workingCanvas.getContext('2d');
      wCtx?.drawImage(decoded.source, 0, 0, workingCanvas.width, workingCanvas.height);
    }

    if (options.crop && (options.crop.width < 1 || options.crop.height < 1 || options.crop.x > 0 || options.crop.y > 0)) {
      const sx = Math.max(0, Math.round(options.crop.x * workingCanvas.width));
      const sy = Math.max(0, Math.round(options.crop.y * workingCanvas.height));
      const sw = Math.max(1, Math.round(options.crop.width * workingCanvas.width));
      const sh = Math.max(1, Math.round(options.crop.height * workingCanvas.height));
      const cropOut = document.createElement('canvas');
      cropOut.width = sw;
      cropOut.height = sh;
      cropOut.getContext('2d')?.drawImage(workingCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      releaseCanvas(workingCanvas);
      workingCanvas = cropOut;
    }

    if (options.includeFrame && options.frameSettings && options.frameSettings.frameId !== 'none') {
      const framed = compositeFrame({
        sourceCanvas: workingCanvas,
        settings: options.frameSettings,
        activeDigicamName: options.activeDigicamName,
      });
      if (framed !== workingCanvas) {
        releaseCanvas(workingCanvas);
        workingCanvas = framed;
      }
    }

    const outW = workingCanvas.width;
    const outH = workingCanvas.height;
    const blob = await canvasToFormattedBlob(workingCanvas, options.format, options.quality);
    releaseCanvas(workingCanvas);
    return {
      blob,
      width: outW,
      height: outH,
      extension,
    };
  } finally {
    decoded.cleanup();
  }
}
