import {
  detectBlobs,
  updateBlobTracking,
  renderBlobOverlay,
  TrackedBlob,
  DEFAULT_BLOB_TRACKER_CONFIG,
  BlobTrackerConfig,
} from '../blobTracker';

export interface BlobTrackerProcessorOptions {
  sensitivity?: number;
  maxTargets?: number;
}

export class BlobTrackerProcessor {
  private trackedBlobs: TrackedBlob[] = [];
  private prevGrayscale: Uint8Array | null = null;
  private nextIdRef = { current: 1 };
  private config: BlobTrackerConfig = { ...DEFAULT_BLOB_TRACKER_CONFIG };

  public processFrame(
    imageData: ImageData,
    options: BlobTrackerProcessorOptions = {}
  ): TrackedBlob[] {
    const config: BlobTrackerConfig = {
      ...this.config,
      ...(options.sensitivity !== undefined ? { sensitivity: options.sensitivity } : {}),
      ...(options.maxTargets !== undefined ? { maxTargets: options.maxTargets } : {}),
    };
    const { blobs, currentGrayscale } = detectBlobs(imageData, this.prevGrayscale, config);
    this.prevGrayscale = currentGrayscale;
    this.trackedBlobs = updateBlobTracking(
      blobs,
      this.trackedBlobs,
      this.nextIdRef,
      config,
      performance.now()
    );
    return this.trackedBlobs;
  }

  public renderOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    renderBlobOverlay({
      ctx,
      trackedBlobs: this.trackedBlobs,
      renderWidth: width,
      renderHeight: height,
      analysisWidth: this.config.analysisWidth,
      analysisHeight: this.config.analysisHeight,
    });
  }

  public reset(): void {
    this.trackedBlobs = [];
    this.prevGrayscale = null;
    this.nextIdRef.current = 1;
  }
}
