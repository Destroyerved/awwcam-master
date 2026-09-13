import {
  detectBlobs,
  trackBlobs,
  renderBlobOverlay,
  TrackedBlob,
  BlobTrackingState,
} from '../blobTracker';

export interface BlobTrackerProcessorOptions {
  sensitivity?: number;
  maxTargets?: number;
  mirror?: boolean;
}

export class BlobTrackerProcessor {
  private trackingState: BlobTrackingState = {
    trackedBlobs: [],
    nextId: 1,
    lastTimestamp: 0,
  };

  public processFrame(
    canvasOrVideo: HTMLCanvasElement | HTMLVideoElement,
    width: number,
    height: number,
    options: BlobTrackerProcessorOptions = {}
  ): TrackedBlob[] {
    const rawDetections = detectBlobs(canvasOrVideo, width, height, options.sensitivity ?? 50);
    this.trackingState = trackBlobs(
      this.trackingState,
      rawDetections,
      performance.now(),
      options.maxTargets ?? 5
    );
    return this.trackingState.trackedBlobs;
  }

  public renderOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options: BlobTrackerProcessorOptions = {}
  ): void {
    renderBlobOverlay(ctx, this.trackingState.trackedBlobs, width, height, options.mirror);
  }

  public reset(): void {
    this.trackingState = {
      trackedBlobs: [],
      nextId: 1,
      lastTimestamp: 0,
    };
  }
}
