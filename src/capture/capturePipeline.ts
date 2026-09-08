import { AspectRatio } from '../types/capture';
import { ToneParameters, WebGL2Renderer } from '../rendering/WebGL2Renderer';
import { computeCropRect, generateFilename } from './captureUtils';

export interface CaptureResult {
  blob: Blob;
  rawBlob: Blob;
  filename: string;
  width: number;
  height: number;
}

export class CaptureError extends Error {
  public readonly code: 'VIDEO_NOT_READY' | 'CANVAS_TAINTED' | 'ENCODE_FAILED' | 'OOM' | 'WEBGL_FAILED';

  constructor(code: CaptureError['code'], message: string) {
    super(message);
    this.name = 'CaptureError';
    this.code = code;
  }
}

/**
 * Helper to encode an HTMLCanvasElement into a JPEG Blob.
 */
function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(
              new CaptureError(
                'ENCODE_FAILED',
                'JPEG encoding returned null. The image may be too large or the canvas is tainted.'
              )
            );
            return;
          }
          resolve(result);
        },
        'image/jpeg',
        quality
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
            `JPEG encoding failed: ${err instanceof Error ? err.message : 'Unknown error'}`
          )
        );
      }
    }
  });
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
 */
export async function captureFrame(
  video: HTMLVideoElement,
  aspectRatio: AspectRatio,
  toneParams: ToneParameters,
  onFrameGrab?: () => void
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

  const nativeWidth = video.videoWidth;
  const nativeHeight = video.videoHeight;

  // 2. Stage A: Render full-frame through WebGL2 shader at native resolution
  let offscreenGLCanvas: HTMLCanvasElement;
  let offscreenRenderer: WebGL2Renderer | null = null;

  try {
    offscreenGLCanvas = document.createElement('canvas');
    offscreenGLCanvas.width = nativeWidth;
    offscreenGLCanvas.height = nativeHeight;

    offscreenRenderer = new WebGL2Renderer(offscreenGLCanvas, toneParams, {
      preserveDrawingBuffer: true,
      maxEdge: Infinity,
    });

    // Set params with zero transition (instant)
    offscreenRenderer.setToneParameters(toneParams, 0);

    // Render one frame at native resolution (Exact frame grab)
    offscreenRenderer.renderAtResolution(video, nativeWidth, nativeHeight);

    // Synchronously notify frame grab moment
    onFrameGrab?.();
  } catch (err) {
    offscreenRenderer?.destroy();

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

  // 3. Stage B: Center-crop the rendered output & raw video frame
  const crop = computeCropRect(nativeWidth, nativeHeight, aspectRatio);
  const finalWidth = crop.sw;
  const finalHeight = crop.sh;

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

    // Draw the cropped region from the processed WebGL output
    cropCtx.drawImage(
      offscreenGLCanvas,
      crop.sx, crop.sy, crop.sw, crop.sh,  // source rect
      0, 0, finalWidth, finalHeight          // dest rect
    );

    // Draw the identical cropped region directly from the raw video
    rawCropCtx.drawImage(
      video,
      crop.sx, crop.sy, crop.sw, crop.sh,  // source rect
      0, 0, finalWidth, finalHeight          // dest rect
    );
  } catch (err) {
    offscreenRenderer.destroy();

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

  // 4. Cleanup offscreen WebGL renderer
  offscreenRenderer.destroy();

  // 5. Encode both processed and raw frames to JPEG blobs in parallel
  const [blob, rawBlob] = await Promise.all([
    canvasToBlob(cropCanvas, 0.92),
    canvasToBlob(rawCropCanvas, 0.92),
  ]);

  const filename = generateFilename();

  return {
    blob,
    rawBlob,
    filename,
    width: finalWidth,
    height: finalHeight,
  };
}

/**
 * Triggers a browser download of the captured blob.
 */
export function downloadCapture(result: CaptureResult): void {
  const url = URL.createObjectURL(result.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  // Cleanup
  requestAnimationFrame(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}
