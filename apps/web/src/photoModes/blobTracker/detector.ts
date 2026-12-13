import { RawBlob, BlobTrackerConfig } from './types';

/**
 * Converts ImageData RGBA buffer to a single Uint8 grayscale luminance array using Rec. 709 weights.
 */
export function imageToGrayscale(imageData: ImageData): Uint8Array {
  const data = imageData.data;
  const numPixels = imageData.width * imageData.height;
  const grayscale = new Uint8Array(numPixels);

  for (let i = 0, j = 0; i < numPixels; i++, j += 4) {
    const r = data[j];
    const g = data[j + 1];
    const b = data[j + 2];
    grayscale[i] = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }

  return grayscale;
}

/**
 * Computes absolute frame difference and thresholds into a binary mask (0 or 1).
 */
export function computeDifferenceMask(
  curr: Uint8Array,
  prev: Uint8Array,
  threshold: number
): Uint8Array {
  const len = curr.length;
  const mask = new Uint8Array(len);

  for (let i = 0; i < len; i++) {
    const diff = Math.abs(curr[i] - prev[i]);
    mask[i] = diff > threshold ? 1 : 0;
  }

  return mask;
}

/**
 * Applies 3x3 morphological erosion followed by dilation (opening) to eliminate sensor noise.
 */
export function morphologicalClean(
  mask: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const eroded = new Uint8Array(width * height);
  const cleaned = new Uint8Array(width * height);

  // 1. Erosion Pass (Pixel stays 1 ONLY if all 8 neighbors are 1)
  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOffset + x;
      if (
        mask[idx] === 1 &&
        mask[idx - 1] === 1 &&
        mask[idx + 1] === 1 &&
        mask[idx - width] === 1 &&
        mask[idx + width] === 1 &&
        mask[idx - width - 1] === 1 &&
        mask[idx - width + 1] === 1 &&
        mask[idx + width - 1] === 1 &&
        mask[idx + width + 1] === 1
      ) {
        eroded[idx] = 1;
      }
    }
  }

  // 2. Dilation Pass (Pixel turns 1 IF any neighbor is 1)
  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOffset + x;
      if (
        eroded[idx] === 1 ||
        eroded[idx - 1] === 1 ||
        eroded[idx + 1] === 1 ||
        eroded[idx - width] === 1 ||
        eroded[idx + width] === 1 ||
        eroded[idx - width - 1] === 1 ||
        eroded[idx - width + 1] === 1 ||
        eroded[idx + width - 1] === 1 ||
        eroded[idx + width + 1] === 1
      ) {
        cleaned[idx] = 1;
      }
    }
  }

  return cleaned;
}

/**
 * Extracts connected components from binary mask using an iterative stack-based BFS flood fill.
 */
export function extractBlobs(
  mask: Uint8Array,
  width: number,
  height: number,
  config: BlobTrackerConfig
): RawBlob[] {
  const visited = new Uint8Array(width * height);
  const blobs: RawBlob[] = [];
  const maxAllowedArea = Math.round(width * height * config.maxArea);

  // Pre-allocated stack for flood fill to avoid memory thrashing
  const stackX = new Int32Array(width * height);
  const stackY = new Int32Array(width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const startIdx = rowOffset + x;

      if (mask[startIdx] === 1 && visited[startIdx] === 0) {
        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;
        let sumX = 0;
        let sumY = 0;
        let area = 0;

        let stackPtr = 0;
        stackX[stackPtr] = x;
        stackY[stackPtr] = y;
        stackPtr++;
        visited[startIdx] = 1;

        while (stackPtr > 0) {
          stackPtr--;
          const cx = stackX[stackPtr];
          const cy = stackY[stackPtr];

          area++;
          sumX += cx;
          sumY += cy;

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          // 4-connectivity neighbors
          const neighbors = [
            [cx + 1, cy],
            [cx - 1, cy],
            [cx, cy + 1],
            [cx, cy - 1],
          ];

          for (let n = 0; n < 4; n++) {
            const [nx, ny] = neighbors[n];
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              const nIdx = ny * width + nx;
              if (mask[nIdx] === 1 && visited[nIdx] === 0) {
                visited[nIdx] = 1;
                stackX[stackPtr] = nx;
                stackY[stackPtr] = ny;
                stackPtr++;
              }
            }
          }
        }

        // Filter out tiny noise blobs and massive whole-frame lighting flashes
        if (area >= config.minArea && area <= maxAllowedArea) {
          blobs.push({
            minX,
            minY,
            maxX,
            maxY,
            centroidX: sumX / area,
            centroidY: sumY / area,
            area,
          });
        }
      }
    }
  }

  // Sort by area descending and limit to top maxTargets
  blobs.sort((a, b) => b.area - a.area);
  return blobs.slice(0, config.maxTargets);
}

/**
 * Main detection entry point: processes downscaled frame into detected candidate blobs.
 */
export function detectBlobs(
  imageData: ImageData,
  prevGrayscale: Uint8Array | null,
  config: BlobTrackerConfig
): { blobs: RawBlob[]; currentGrayscale: Uint8Array } {
  const currentGrayscale = imageToGrayscale(imageData);

  if (!prevGrayscale || prevGrayscale.length !== currentGrayscale.length) {
    return { blobs: [], currentGrayscale };
  }

  const rawMask = computeDifferenceMask(currentGrayscale, prevGrayscale, config.sensitivity);
  const cleanedMask = morphologicalClean(rawMask, imageData.width, imageData.height);
  const blobs = extractBlobs(cleanedMask, imageData.width, imageData.height, config);

  return { blobs, currentGrayscale };
}
