import { describe, it, expect, vi } from 'vitest';
import {
  imageToGrayscale,
  computeDifferenceMask,
  morphologicalClean,
  extractBlobs,
  detectBlobs,
} from './detector';
import { updateBlobTracking } from './tracker';
import { renderBlobOverlay } from './renderer';
import { DEFAULT_BLOB_TRACKER_CONFIG } from './constants';
import { TrackedBlob } from './types';

describe('Blob Tracker - CV Detector', () => {
  it('converts RGBA ImageData to Rec. 709 grayscale', () => {
    const width = 2;
    const height = 2;
    // Pure Red, Pure Green, Pure Blue, Pure White
    const data = new Uint8ClampedArray([
      255, 0, 0, 255,     // Rec.709 Red ~ 54
      0, 255, 0, 255,     // Rec.709 Green ~ 182
      0, 0, 255, 255,     // Rec.709 Blue ~ 18
      255, 255, 255, 255, // White ~ 255
    ]);
    const mockImageData = { data, width, height } as unknown as ImageData;

    const gray = imageToGrayscale(mockImageData);
    expect(gray.length).toBe(4);
    expect(gray[0]).toBeCloseTo(54, -1);
    expect(gray[1]).toBeCloseTo(182, -1);
    expect(gray[2]).toBeCloseTo(18, -1);
    expect(gray[3]).toBe(255);
  });

  it('computes difference mask with thresholding', () => {
    const curr = new Uint8Array([100, 150, 200, 50]);
    const prev = new Uint8Array([100, 120, 250, 40]);
    const threshold = 25;

    const mask = computeDifferenceMask(curr, prev, threshold);
    // |100-100|=0 <= 25 -> 0
    // |150-120|=30 > 25 -> 1
    // |200-250|=50 > 25 -> 1
    // |50-40|=10 <= 25 -> 0
    expect(Array.from(mask)).toEqual([0, 1, 1, 0]);
  });

  it('filters noise with morphological opening (erosion + dilation)', () => {
    const width = 5;
    const height = 5;
    const mask = new Uint8Array(25);
    // Place a single isolated noisy pixel at (2, 2)
    mask[2 * 5 + 2] = 1;

    const cleaned = morphologicalClean(mask, width, height);
    // Isolated pixel without surrounding 3x3 block should be eliminated
    expect(cleaned[2 * 5 + 2]).toBe(0);

    // Place a solid 3x3 block from (1,1) to (3,3)
    for (let y = 1; y <= 3; y++) {
      for (let x = 1; x <= 3; x++) {
        mask[y * 5 + x] = 1;
      }
    }
    const cleanedBlock = morphologicalClean(mask, width, height);
    // Center pixel (2,2) had all 8 neighbors, so it survives erosion and dilates
    expect(cleanedBlock[2 * 5 + 2]).toBe(1);
  });

  it('extracts connected component blobs using iterative BFS flood fill', () => {
    const width = 10;
    const height = 10;
    const mask = new Uint8Array(100);

    // Create a 3x3 connected blob at top-left: x=[1..3], y=[1..3] -> 9 pixels
    for (let y = 1; y <= 3; y++) {
      for (let x = 1; x <= 3; x++) {
        mask[y * 10 + x] = 1;
      }
    }

    // Create a 4x4 connected blob at bottom-right: x=[5..8], y=[5..8] -> 16 pixels
    for (let y = 5; y <= 8; y++) {
      for (let x = 5; x <= 8; x++) {
        mask[y * 10 + x] = 1;
      }
    }

    const config = {
      ...DEFAULT_BLOB_TRACKER_CONFIG,
      minArea: 4,
      maxTargets: 5,
    };

    const blobs = extractBlobs(mask, width, height, config);

    // Should detect both blobs, sorted by area descending
    expect(blobs.length).toBe(2);

    // Blob 0 should be the 16-pixel one
    expect(blobs[0].area).toBe(16);
    expect(blobs[0].minX).toBe(5);
    expect(blobs[0].maxX).toBe(8);
    expect(blobs[0].minY).toBe(5);
    expect(blobs[0].maxY).toBe(8);
    expect(blobs[0].centroidX).toBeCloseTo(6.5, 1);
    expect(blobs[0].centroidY).toBeCloseTo(6.5, 1);

    // Blob 1 should be the 9-pixel one
    expect(blobs[1].area).toBe(9);
    expect(blobs[1].minX).toBe(1);
    expect(blobs[1].maxX).toBe(3);
    expect(blobs[1].centroidX).toBe(2);
    expect(blobs[1].centroidY).toBe(2);
  });

  it('detectBlobs returns empty blobs on first frame and valid blobs on motion', () => {
    const width = 10;
    const height = 10;
    const imgData1 = {
      width,
      height,
      data: new Uint8ClampedArray(400).fill(100),
    } as unknown as ImageData;

    // First frame (no previous frame)
    const res1 = detectBlobs(imgData1, null, DEFAULT_BLOB_TRACKER_CONFIG);
    expect(res1.blobs.length).toBe(0);
    expect(res1.currentGrayscale.length).toBe(100);

    // Second frame with moving object
    const imgData2Data = new Uint8ClampedArray(400).fill(100);
    // Draw a moving patch with strong brightness
    for (let y = 2; y <= 6; y++) {
      for (let x = 2; x <= 6; x++) {
        const idx = (y * 10 + x) * 4;
        imgData2Data[idx] = 240;
        imgData2Data[idx + 1] = 240;
        imgData2Data[idx + 2] = 240;
      }
    }
    const imgData2 = { width, height, data: imgData2Data } as unknown as ImageData;

    const res2 = detectBlobs(imgData2, res1.currentGrayscale, {
      ...DEFAULT_BLOB_TRACKER_CONFIG,
      minArea: 2,
    });
    expect(res2.blobs.length).toBeGreaterThan(0);
  });
});

describe('Blob Tracker - Target Tracking', () => {
  it('assigns sequential IDs and persists target ID across frames via centroid proximity', () => {
    const nextIdRef = { current: 1 };
    const config = DEFAULT_BLOB_TRACKER_CONFIG;

    const frame1Blobs = [
      {
        minX: 10,
        minY: 10,
        maxX: 30,
        maxY: 30,
        centroidX: 20,
        centroidY: 20,
        area: 400,
      },
    ];

    // Frame 1: New target acquisition
    const tracked1 = updateBlobTracking(frame1Blobs, [], nextIdRef, config, 1000);
    expect(tracked1.length).toBe(1);
    expect(tracked1[0].id).toBe('TGT-001');
    expect(tracked1[0].framesTracked).toBe(1);
    expect(tracked1[0].missedFrames).toBe(0);

    // Frame 2: Target slightly moved (dx=2, dy=1)
    const frame2Blobs = [
      {
        minX: 12,
        minY: 11,
        maxX: 32,
        maxY: 31,
        centroidX: 22,
        centroidY: 21,
        area: 400,
      },
    ];

    const tracked2 = updateBlobTracking(frame2Blobs, tracked1, nextIdRef, config, 1080);
    expect(tracked2.length).toBe(1);
    expect(tracked2[0].id).toBe('TGT-001'); // Persistent ID retained
    expect(tracked2[0].framesTracked).toBe(2);
    expect(tracked2[0].missedFrames).toBe(0);
    expect(tracked2[0].firstSeen).toBe(1000);
  });

  it('retains missed targets during keep-alive grace period and expires after threshold', () => {
    const nextIdRef = { current: 1 };
    const config = { ...DEFAULT_BLOB_TRACKER_CONFIG, keepAliveFrames: 2 };

    const initialTracked: TrackedBlob[] = [
      {
        id: 'TGT-001',
        minX: 10,
        minY: 10,
        maxX: 30,
        maxY: 30,
        centroidX: 20,
        centroidY: 20,
        area: 400,
        framesTracked: 5,
        missedFrames: 0,
        firstSeen: 1000,
        matchConfidence: 0.9,
      },
    ];

    // Frame with no detected blobs
    const trackedFrame1 = updateBlobTracking([], initialTracked, nextIdRef, config, 1100);
    expect(trackedFrame1.length).toBe(1);
    expect(trackedFrame1[0].id).toBe('TGT-001');
    expect(trackedFrame1[0].missedFrames).toBe(1);

    // Second missed frame
    const trackedFrame2 = updateBlobTracking([], trackedFrame1, nextIdRef, config, 1200);
    expect(trackedFrame2.length).toBe(1);
    expect(trackedFrame2[0].missedFrames).toBe(2);

    // Third missed frame exceeds keepAliveFrames (2), target should be dropped
    const trackedFrame3 = updateBlobTracking([], trackedFrame2, nextIdRef, config, 1300);
    expect(trackedFrame3.length).toBe(0);
  });
});

describe('Blob Tracker - Canvas Overlay Renderer', () => {
  it('renders bounding reticles, centroid crosshairs, and badges without errors', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      stroke: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn().mockReturnValue({ width: 40 }),
      fillText: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      font: '',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    const trackedBlobs: TrackedBlob[] = [
      {
        id: 'TGT-001',
        minX: 10,
        minY: 10,
        maxX: 30,
        maxY: 30,
        centroidX: 20,
        centroidY: 20,
        area: 400,
        framesTracked: 1,
        missedFrames: 0,
        firstSeen: performance.now() - 100, // active acquisition pulse
        matchConfidence: 0.85,
      },
      {
        id: 'TGT-002',
        minX: 50,
        minY: 50,
        maxX: 80,
        maxY: 80,
        centroidX: 65,
        centroidY: 65,
        area: 900,
        framesTracked: 8,
        missedFrames: 1, // missed keep-alive state
        firstSeen: performance.now() - 500,
        matchConfidence: 0.70,
      },
    ];

    renderBlobOverlay({
      ctx,
      trackedBlobs,
      renderWidth: 640,
      renderHeight: 360,
      analysisWidth: 160,
      analysisHeight: 90,
    });

    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
  });
});
