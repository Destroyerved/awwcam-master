export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  maxBinCount: number;
  totalPixels: number;
  meanLuma: number;
  clippedShadowsPct: number;
  clippedHighlightsPct: number;
}

/**
 * Computes 256-bin RGB + Rec.709 Luminance histograms from RGBA pixel data.
 */
export function computeHistogramFromRgba(data: Uint8ClampedArray): HistogramData {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);

  const totalPixels = Math.floor(data.length / 4);
  if (totalPixels <= 0) {
    return {
      r,
      g,
      b,
      luma,
      maxBinCount: 1,
      totalPixels: 0,
      meanLuma: 0,
      clippedShadowsPct: 0,
      clippedHighlightsPct: 0,
    };
  }

  let lumaSum = 0;
  let clippedShadows = 0;
  let clippedHighlights = 0;

  for (let i = 0; i < totalPixels * 4; i += 4) {
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];

    const lv = Math.min(255, Math.max(0, Math.round(0.2126 * rv + 0.7152 * gv + 0.0722 * bv)));

    r[rv] += 1;
    g[gv] += 1;
    b[bv] += 1;
    luma[lv] += 1;

    lumaSum += lv;
    if (lv <= 2) clippedShadows += 1;
    if (lv >= 253) clippedHighlights += 1;
  }

  let maxBinCount = 1;
  for (let bin = 0; bin < 256; bin++) {
    if (r[bin] > maxBinCount) maxBinCount = r[bin];
    if (g[bin] > maxBinCount) maxBinCount = g[bin];
    if (b[bin] > maxBinCount) maxBinCount = b[bin];
    if (luma[bin] > maxBinCount) maxBinCount = luma[bin];
  }

  return {
    r,
    g,
    b,
    luma,
    maxBinCount,
    totalPixels,
    meanLuma: Math.round((lumaSum / totalPixels / 255) * 100),
    clippedShadowsPct: Number(((clippedShadows / totalPixels) * 100).toFixed(1)),
    clippedHighlightsPct: Number(((clippedHighlights / totalPixels) * 100).toFixed(1)),
  };
}

/**
 * Samples a canvas down to <= maxSampleSize pixels on longest edge for fast 60fps histogram updates.
 */
export function computeHistogramFromCanvas(
  canvas: HTMLCanvasElement,
  maxSampleEdge = 256
): HistogramData | null {
  if (!canvas || canvas.width <= 0 || canvas.height <= 0) return null;

  try {
    const scale = Math.min(1, maxSampleEdge / Math.max(canvas.width, canvas.height));
    const sw = Math.max(1, Math.round(canvas.width * scale));
    const sh = Math.max(1, Math.round(canvas.height * scale));

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = sw;
    sampleCanvas.height = sh;
    const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(canvas, 0, 0, sw, sh);
    const imgData = ctx.getImageData(0, 0, sw, sh);
    return computeHistogramFromRgba(imgData.data);
  } catch {
    return null;
  }
}
