import { FILTER_REGISTRY, FilterDefinition } from '../../filters/registry';
import { scenePicture } from '../../digicams/looks';

/**
 * Thumbnail dimensions for filter previews.
 * Small landscape ratio (3:2) - 72px x 48px.
 * Consistent across all presets.
 */
export const PREVIEW_THUMBNAIL_WIDTH = 72;
export const PREVIEW_THUMBNAIL_HEIGHT = 48;
/** Drawn larger than shown, so it stays sharp on phones */
const RENDER_WIDTH = PREVIEW_THUMBNAIL_WIDTH * 3;
const RENDER_HEIGHT = PREVIEW_THUMBNAIL_HEIGHT * 3;

/**
 * In-memory cache of rendered filter preview data URLs.
 * Derived once from the same canonical source scene, eliminating redundant processing.
 */
const previewCache = new Map<string, string>();

/**
 * GLSL smoothstep equivalent:
 * Returns 0.0 if x <= edge0, 1.0 if x >= edge1, and performs smooth Hermite interpolation between 0 and 1.
 */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0.0), 1.0);
  return t * t * (3.0 - 2.0 * t);
}

let scene: HTMLImageElement | null = null;

/** Loads the picture the filters are shown on: the same one as for the looks. */
export async function loadPreviewScene(): Promise<void> {
  const url = scenePicture();
  if (scene || !url || typeof Image === 'undefined') return;
  const image = new Image();
  image.src = url;
  if (typeof image.decode !== 'function') return;
  try {
    await image.decode();
  } catch {
    return;
  }
  scene = image;
  previewCache.clear();
}

/** The middle of the picture, which is square, in the shape of the preview. */
function drawScene(ctx: CanvasRenderingContext2D, image: HTMLImageElement): void {
  const height = (image.naturalWidth * RENDER_HEIGHT) / RENDER_WIDTH;
  const top = (image.naturalHeight - height) / 2;
  ctx.drawImage(image, 0, top, image.naturalWidth, height, 0, 0, RENDER_WIDTH, RENDER_HEIGHT);
}

/**
 * Applies the authentic mathematical Awwcam filter processing pipeline to pixel data.
 * Exactly mirrors the WebGL shader transformations in `base.frag.ts`:
 *
 * 1. Rec.709 Luminance extraction
 * 2. Exposure scaling (pow(2.0, exposure))
 * 3. Black point & White point levels remap
 * 4. Gamma power curve
 * 5. Midpoint contrast pivot (0.5)
 * 6. Smoothstep split Shadows & Highlights adjustment
 * 7. Blacks / Whites extreme trim
 * 8. Smooth radial vignette falloff
 * 9. Procedural film grain injection
 * 10. Monochrome output clamping
 */
export function applyAwwcamFilterProcessing(
  imageData: ImageData,
  filter: FilterDefinition,
  width: number,
  height: number
): void {
  const data = imageData.data;
  const len = data.length;

  const exposure = filter.exposure ?? 0.0;
  const blackPoint = filter.blackPoint ?? 0.0;
  const whitePoint = filter.whitePoint ?? 1.0;
  const gamma = filter.gamma ?? 1.0;
  const contrast = filter.contrast ?? 1.0;
  const shadows = filter.shadows ?? 0.0;
  const highlights = filter.highlights ?? 0.0;
  const blacksTrim = filter.blacksTrim ?? 0.0;
  const whitesTrim = filter.whitesTrim ?? 0.0;
  const vignetteStrength = filter.vignetteStrength ?? filter.vignette ?? 0.0;
  const grainAmount = filter.grainAmount ?? filter.grain ?? 0.0;

  const expScale = Math.pow(2.0, exposure);
  const levelsRange = Math.max(whitePoint - blackPoint, 0.0001);
  const invGamma = 1.0 / Math.max(gamma, 0.0001);

  for (let i = 0; i < len; i += 4) {
    const pixelIdx = i / 4;
    const x = pixelIdx % width;
    const y = Math.floor(pixelIdx / width);

    const r = data[i] / 255.0;
    const g = data[i + 1] / 255.0;
    const b = data[i + 2] / 255.0;

    // 1. Rec.709 Neutral Luminance
    let L = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    // 2. Exposure scaling
    L *= expScale;

    // 3. Levels remap using blackPoint and whitePoint
    L = Math.min(Math.max((L - blackPoint) / levelsRange, 0.0), 1.0);

    // 4. Gamma curve
    L = Math.pow(L, invGamma);

    // 5. Contrast adjustment pivoted around midpoint (0.5)
    L = (L - 0.5) * contrast + 0.5;
    L = Math.min(Math.max(L, 0.0), 1.0);

    // 6. Smoothstep-weighted Shadows / Highlights split adjustment
    if (Math.abs(shadows) > 0.0001 || Math.abs(highlights) > 0.0001) {
      const shadowWeight = 1.0 - smoothstep(0.0, 0.5, L);
      const highlightWeight = smoothstep(0.5, 1.0, L);
      L += shadows * shadowWeight * (1.0 - L) * 0.4;
      L += highlights * highlightWeight * L * 0.4;
      L = Math.min(Math.max(L, 0.0), 1.0);
    }

    // 7. Blacks / Whites extreme trim
    if (Math.abs(blacksTrim) > 0.0001 || Math.abs(whitesTrim) > 0.0001) {
      const blackTrimWeight = 1.0 - smoothstep(0.0, 0.2, L);
      const whiteTrimWeight = smoothstep(0.8, 1.0, L);
      L += blacksTrim * blackTrimWeight * 0.2;
      L += whitesTrim * whiteTrimWeight * 0.2;
      L = Math.min(Math.max(L, 0.0), 1.0);
    }

    // 8. Smooth Radial Vignette
    if (vignetteStrength > 0.001) {
      const u = x / width - 0.5;
      const v = y / height - 0.5;
      const dist = Math.hypot(u, v);
      const vig = 1.0 - smoothstep(0.3, 0.85, dist) * vignetteStrength * 1.8;
      L *= Math.min(Math.max(vig, 0.0), 1.0);
    }

    // 9. Procedural Film Grain
    if (grainAmount > 0.0001) {
      const sinVal = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = (sinVal - Math.floor(sinVal)) * 2.0 - 1.0;
      L += noise * grainAmount;
      L = Math.min(Math.max(L, 0.0), 1.0);
    }

    const val = Math.round(L * 255.0);
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }
}

/**
 * Fallback SVG generator for headless / non-canvas environments (e.g., JSDOM in Vitest).
 * Encodes the exact tonal characteristics of each preset into a clean, scalable vector image.
 */
function createFallbackVectorThumbnail(filter: FilterDefinition): string {
  // Compute approximate tonal stops for the preset
  const bp = filter.blackPoint ?? 0.0;
  const wp = filter.whitePoint ?? 1.0;
  const contrast = filter.contrast ?? 1.0;
  const gamma = filter.gamma ?? 1.0;

  const dark = Math.round(Math.min(Math.max((0.1 - bp) / (wp - bp) * contrast, 0), 1) * 255);
  const mid = Math.round(Math.pow(Math.min(Math.max((0.5 - bp) / (wp - bp), 0), 1), 1 / gamma) * contrast * 255);
  const light = Math.round(Math.min(Math.max((0.95 - bp) / (wp - bp), 0), 1) * 255);

  const hexDark = `rgb(${dark},${dark},${dark})`;
  const hexMid = `rgb(${mid},${mid},${mid})`;
  const hexLight = `rgb(${light},${light},${light})`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 48" width="72" height="48">
    <rect width="72" height="48" fill="${hexDark}"/>
    <rect x="0" y="0" width="72" height="22" fill="${hexLight}"/>
    <rect x="28" y="5" width="44" height="43" fill="${hexMid}"/>
    <rect x="6" y="9" width="20" height="39" fill="${hexDark}"/>
    <rect x="40" y="9" width="10" height="39" fill="${hexDark}"/>
    <rect x="0" y="36" width="72" height="12" fill="${hexDark}"/>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** The picture with the filter on it, as a data URL. Each one is made once. */
export function generateFilterPreview(filter: FilterDefinition): string {
  if (previewCache.has(filter.id)) {
    return previewCache.get(filter.id)!;
  }

  if (!scene) return createFallbackVectorThumbnail(filter);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = RENDER_WIDTH;
    canvas.height = RENDER_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return createFallbackVectorThumbnail(filter);

    drawScene(ctx, scene);
    if (filter.monochrome) {
      const imageData = ctx.getImageData(0, 0, RENDER_WIDTH, RENDER_HEIGHT);
      applyAwwcamFilterProcessing(imageData, filter, RENDER_WIDTH, RENDER_HEIGHT);
      ctx.putImageData(imageData, 0, 0);
    }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    previewCache.set(filter.id, dataUrl);
    return dataUrl;
  } catch {
    const fallback = createFallbackVectorThumbnail(filter);
    previewCache.set(filter.id, fallback);
    return fallback;
  }
}

/**
 * Returns the cached preview data URL for the requested filter ID.
 * Automatically resolves and generates the preview if not yet cached.
 */
export function getFilterPreviewUrl(filterId: string): string {
  if (previewCache.has(filterId)) {
    return previewCache.get(filterId)!;
  }

  const filter = FILTER_REGISTRY.find((f) => f.id === filterId);
  if (!filter) {
    return createFallbackVectorThumbnail(FILTER_REGISTRY[1]); // fallback to Classic
  }

  return generateFilterPreview(filter);
}

/**
 * Pre-warms the cache for all supported photographic presets in the registry.
 */
export function prewarmFilterPreviewCache(): void {
  FILTER_REGISTRY.forEach((filter) => {
    if (filter.id !== 'none' && filter.id !== 'dither-1bit') {
      generateFilterPreview(filter);
    }
  });
}
