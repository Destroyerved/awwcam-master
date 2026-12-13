import { createHash } from 'node:crypto';
import type { FilmProfile } from '@awwcam/film-profiles';
import type { SpecularTargetGeometry, SyntheticTestChart } from './testChart.js';

export interface MonochromeDeltaMetrics {
  readonly maxRG: number;
  readonly maxGB: number;
  readonly maxRB: number;
  readonly maxDiff: number;
}

export interface ReferenceProcessingMetrics {
  readonly width: number;
  readonly height: number;
  readonly channelMeans: readonly [number, number, number];
  readonly rmsContrast: number;
  readonly specularHalationEnergy: number;
  readonly monochromeDelta: MonochromeDeltaMetrics;
  readonly nanCount: number;
  readonly outOfRangeCount: number;
  readonly checksum: string;
}

export interface ReferenceRenderResult {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  readonly metrics: ReferenceProcessingMetrics;
}

const LEAK_ORIGINS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.0],
  [1.0, 0.0],
  [1.0, 1.0],
  [0.0, 1.0],
];

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampRange(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) {
    return x >= edge1 ? 1.0 : 0.0;
  }
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3.0 - 2.0 * t);
}

function fract(x: number): number {
  return x - Math.floor(x);
}

function deterministicHash(x: number, y: number, sx: number, sy: number): number {
  const dotVal = x * sx + y * sy;
  return fract(Math.sin(dotVal) * 43758.5453) * 2.0 - 1.0;
}

function rec709Luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function sampleBilinear(
  src: Float32Array,
  width: number,
  height: number,
  u: number,
  v: number
): [number, number, number, number] {
  const cu = clamp01(u);
  const cv = clamp01(v);
  const px = clampRange(cu * width - 0.5, 0, width - 1);
  const py = clampRange(cv * height - 0.5, 0, height - 1);

  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);

  const fx = px - x0;
  const fy = py - y0;

  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  return [
    src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11,
    src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11,
    src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11,
    src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11,
  ];
}

function buildGaussianKernel(radius: number): Float32Array {
  const r = Math.max(1, Math.min(32, Math.round(radius)));
  const sigma = Math.max(0.6, r * 0.45);
  const size = r * 2 + 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = w;
    sum += w;
  }
  for (let i = 0; i < size; i++) {
    kernel[i] /= sum;
  }
  return kernel;
}

function gaussianBlur2D(
  mask: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.min(32, Math.round(radius)));
  const kernel = buildGaussianKernel(r);
  const temp = new Float32Array(width * height);
  const out = new Float32Array(width * height);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        acc += mask[rowOffset + sx] * kernel[k + r];
      }
      temp[rowOffset + x] = acc;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        acc += temp[sy * width + x] * kernel[k + r];
      }
      out[y * width + x] = acc;
    }
  }

  return out;
}

function applyToneCurveChannel(value: number, profile: FilmProfile): number {
  const tc = profile.toneCurve;
  const denom = Math.max(tc.whitePoint - tc.blackPoint, 0.0001);
  let c = clamp01((value - tc.blackPoint) / denom);
  c = Math.pow(Math.max(c, 0.0), 1.0 / Math.max(tc.gamma, 0.0001));

  const shadowW = 1.0 - smoothstep(0.0, 0.5, c);
  const highlightW = smoothstep(0.5, 1.0, c);
  const midtoneW = Math.max(0.0, 1.0 - shadowW - highlightW);

  c = clamp01(
    c +
      tc.shadows * shadowW * (1.0 - c) * 0.4 +
      tc.midtones * midtoneW * 0.25 +
      tc.highlights * highlightW * c * 0.4
  );
  return c;
}

/**
 * Computes summary metrics for any RGBA image buffer relative to the synthetic chart's specular geometry.
 */
export function computeReferenceMetrics(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  specularTarget: SpecularTargetGeometry
): ReferenceProcessingMetrics {
  const pixelCount = width * height;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumL = 0;
  let sumLSq = 0;

  let maxRG = 0;
  let maxGB = 0;
  let maxRB = 0;

  let haloEnergySum = 0;
  let haloPixelCount = 0;
  let baselineEnergySum = 0;
  let baselinePixelCount = 0;

  let nanCount = 0;
  let outOfRangeCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const a = rgba[idx + 3];

      for (const ch of [r, g, b, a]) {
        if (!Number.isFinite(ch)) nanCount++;
        if (ch < 0 || ch > 255) outOfRangeCount++;
      }

      sumR += r;
      sumG += g;
      sumB += b;

      const luma = rec709Luminance(r / 255.0, g / 255.0, b / 255.0);
      sumL += luma;
      sumLSq += luma * luma;

      const dRG = Math.abs(r - g);
      const dGB = Math.abs(g - b);
      const dRB = Math.abs(r - b);
      if (dRG > maxRG) maxRG = dRG;
      if (dGB > maxGB) maxGB = dGB;
      if (dRB > maxRB) maxRB = dRB;

      if (
        x >= specularTarget.box.x0 &&
        x <= specularTarget.box.x1 &&
        y >= specularTarget.box.y0 &&
        y <= specularTarget.box.y1
      ) {
        const dist = Math.hypot(x - specularTarget.cx, y - specularTarget.cy);
        const pixelEnergy = (r + g + b) / (3.0 * 255.0);
        if (
          dist >= specularTarget.haloInnerRadius &&
          dist <= specularTarget.haloOuterRadius
        ) {
          haloEnergySum += pixelEnergy;
          haloPixelCount++;
        } else if (
          dist >= specularTarget.baselineInnerRadius &&
          dist <= specularTarget.baselineOuterRadius
        ) {
          baselineEnergySum += pixelEnergy;
          baselinePixelCount++;
        }
      }
    }
  }

  const meanL = sumL / pixelCount;
  const varianceL = Math.max(0, sumLSq / pixelCount - meanL * meanL);
  const rmsContrast = Number(Math.sqrt(varianceL).toFixed(6));

  const haloMean = haloPixelCount > 0 ? haloEnergySum / haloPixelCount : 0;
  const baselineMean = baselinePixelCount > 0 ? baselineEnergySum / baselinePixelCount : 0;
  const specularHalationEnergy = Number(Math.max(0, haloMean - baselineMean).toFixed(6));

  const bytes = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  const checksum = createHash('sha256').update(bytes).digest('hex');

  return {
    width,
    height,
    channelMeans: [
      Number((sumR / pixelCount).toFixed(4)),
      Number((sumG / pixelCount).toFixed(4)),
      Number((sumB / pixelCount).toFixed(4)),
    ],
    rmsContrast,
    specularHalationEnergy,
    monochromeDelta: {
      maxRG,
      maxGB,
      maxRB,
      maxDiff: Math.max(maxRG, maxGB, maxRB),
    },
    nanCount,
    outOfRangeCount,
    checksum,
  };
}

/**
 * Computes Peak Signal-to-Noise Ratio (dB) between two RGBA buffers on RGB channels.
 * Returns Infinity when buffers match identically.
 */
export function computePsnr(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length) {
    throw new Error(`Buffer size mismatch: ${a.length} !== ${b.length}`);
  }
  const pixelCount = a.length / 4;
  let mseSum = 0;
  for (let i = 0; i < a.length; i += 4) {
    const dr = a[i] - b[i];
    const dg = a[i + 1] - b[i + 1];
    const db = a[i + 2] - b[i + 2];
    mseSum += dr * dr + dg * dg + db * db;
  }
  const mse = mseSum / (pixelCount * 3);
  if (mse === 0) return Infinity;
  return 10 * Math.log10((255 * 255) / mse);
}

/**
 * Computes normalized RGB RMS difference in [0..1] between two RGBA buffers.
 */
export function computeRmsDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  if (a.length !== b.length) {
    throw new Error(`Buffer size mismatch: ${a.length} !== ${b.length}`);
  }
  const pixelCount = a.length / 4;
  let mseSum = 0;
  for (let i = 0; i < a.length; i += 4) {
    const dr = (a[i] - b[i]) / 255.0;
    const dg = (a[i + 1] - b[i + 1]) / 255.0;
    const db = (a[i + 2] - b[i + 2]) / 255.0;
    mseSum += dr * dr + dg * dg + db * db;
  }
  return Math.sqrt(mseSum / (pixelCount * 3));
}

/**
 * Canonical cross-platform mathematical reference implementation of the Awwcam shared film engine
 * matching the WebGL2 / OpenGL ES 3.0 shader pipeline stages.
 */
export function processReferenceImage(
  chart: SyntheticTestChart,
  profile: FilmProfile,
  strength: number = profile.defaultStrength
): ReferenceRenderResult {
  const { width, height, floatData, specularTarget } = chart;
  const pixelCount = width * height;
  const s = clamp01(Number.isFinite(strength) ? strength : profile.defaultStrength);

  const lensDist = profile.lensDistortion * s;
  const jpegStr = profile.jpegStrength * s;
  const ca = profile.chromaticAberration * s;

  const sampledBuf = new Float32Array(pixelCount * 3);
  const gradedBuf = new Float32Array(pixelCount * 3);
  const halationMask = new Float32Array(pixelCount);
  const bloomMask = new Float32Array(pixelCount);

  const wb = profile.whiteBalance;
  const m = profile.colorMatrix;

  // Pass 1: Lens geometry, chromatic aberration, sensor color, tone curve, sharpening, noise/grain, JPEG
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;

      let tcu = u;
      let tcv = v;

      // Barrel lens distortion
      if (lensDist > 0.0001) {
        const ccx = tcu - 0.5;
        const ccy = tcv - 0.5;
        const distSq = ccx * ccx + ccy * ccy;
        tcu += ccx * distSq * (lensDist * 0.8);
        tcv += ccy * distSq * (lensDist * 0.8);
      }

      // JPEG coordinate grid blockiness
      if (jpegStr > 0.0001) {
        const gridResX = width / (1.0 + jpegStr * 3.0);
        const gridResY = height / (1.0 + jpegStr * 3.0);
        tcu = Math.floor(tcu * gridResX) / gridResX;
        tcv = Math.floor(tcv * gridResY) / gridResY;
      }

      let sr: number;
      let sg: number;
      let sb: number;

      // Chromatic aberration & bilinear sampling
      if (ca > 0.0001) {
        const ccx = tcu - 0.5;
        const ccy = tcv - 0.5;
        const dirLen = Math.hypot(ccx + 0.0001, ccy + 0.0001);
        const dist = Math.hypot(ccx, ccy);
        const ax = (ccx + 0.0001) / dirLen;
        const ay = (ccy + 0.0001) / dirLen;
        const offX = ax * dist * ca * 2.0;
        const offY = ay * dist * ca * 2.0;

        sr = sampleBilinear(floatData, width, height, tcu + offX, tcv + offY)[0];
        sg = sampleBilinear(floatData, width, height, tcu, tcv)[1];
        sb = sampleBilinear(floatData, width, height, tcu - offX, tcv - offY)[2];
      } else {
        const sample = sampleBilinear(floatData, width, height, tcu, tcv);
        sr = sample[0];
        sg = sample[1];
        sb = sample[2];
      }

      sampledBuf[idx * 3] = sr;
      sampledBuf[idx * 3 + 1] = sg;
      sampledBuf[idx * 3 + 2] = sb;

      // Extract highlight masks from pre-clipped sensor luminance for halation & bloom
      const rawLum = rec709Luminance(sr, sg, sb);
      halationMask[idx] =
        profile.halation.strength * s > 0.0001
          ? smoothstep(profile.halation.threshold, 1.0, rawLum)
          : 0.0;
      bloomMask[idx] =
        profile.bloom.strength * s > 0.0001
          ? smoothstep(profile.bloom.threshold, 1.0, rawLum)
          : 0.0;

      // 1. White balance
      let r = sr * wb[0];
      let g = sg * wb[1];
      let b = sb * wb[2];

      // 2. Color matrix (row-major 3x3)
      const mr = clamp01(m[0] * r + m[1] * g + m[2] * b);
      const mg = clamp01(m[3] * r + m[4] * g + m[5] * b);
      const mb = clamp01(m[6] * r + m[7] * g + m[8] * b);

      // 3. Saturation
      const lum = rec709Luminance(mr, mg, mb);
      r = lum + (mr - lum) * profile.saturation;
      g = lum + (mg - lum) * profile.saturation;
      b = lum + (mb - lum) * profile.saturation;

      // 4. Direct flash radial falloff
      if (profile.flashProfile > 0.0001) {
        const dist = Math.hypot(u - 0.5, v - 0.5);
        const flashMask = 1.0 - smoothstep(0.1, 0.7, dist);
        const edgeFalloff = smoothstep(0.4, 0.9, dist);
        const flashDelta =
          flashMask * profile.flashProfile * 0.4 - edgeFalloff * profile.flashProfile * 0.3;
        r += flashDelta;
        g += flashDelta;
        b += flashDelta;
      }

      // 5. Tone curve & midpoint contrast
      r = applyToneCurveChannel(r, profile);
      g = applyToneCurveChannel(g, profile);
      b = applyToneCurveChannel(b, profile);

      r = (r - 0.5) * profile.contrast + 0.5;
      g = (g - 0.5) * profile.contrast + 0.5;
      b = (b - 0.5) * profile.contrast + 0.5;

      // 6. Highlight & shadow response clipping
      const loClip = Math.max(0.0, profile.shadowResponse);
      const hiClip = Math.min(1.0, profile.highlightResponse);
      r = clampRange(r, loClip, hiClip);
      g = clampRange(g, loClip, hiClip);
      b = clampRange(b, loClip, hiClip);

      // 7. Unsharp mask sharpening (4-tap high-frequency detail)
      if (profile.sharpening > 0.0001) {
        const tx = 1.0 / width;
        const ty = 1.0 / height;
        const pR = sampleBilinear(floatData, width, height, tcu + tx, tcv);
        const pL = sampleBilinear(floatData, width, height, tcu - tx, tcv);
        const pD = sampleBilinear(floatData, width, height, tcu, tcv + ty);
        const pU = sampleBilinear(floatData, width, height, tcu, tcv - ty);

        const blurR = (pR[0] + pL[0] + pD[0] + pU[0]) * 0.25;
        const blurG = (pR[1] + pL[1] + pD[1] + pU[1]) * 0.25;
        const blurB = (pR[2] + pL[2] + pD[2] + pU[2]) * 0.25;

        const sharpAmt = profile.sharpening * 0.75 * s;
        r += (sr - blurR) * sharpAmt;
        g += (sg - blurG) * sharpAmt;
        b += (sb - blurB) * sharpAmt;
      }

      // 8. Sensor noise & film grain (deterministic; strictly luminance-only for monochrome stocks)
      if (profile.noise > 0.0001) {
        const noiseMask = 1.0 - smoothstep(0.1, 0.8, lum);
        const scale = profile.noise * (0.5 + noiseMask * 0.5) * s;
        const n1 = deterministicHash(u + 1.0, v + 1.0, 12.9898, 78.233);
        if (profile.monochrome) {
          r += n1 * scale;
          g += n1 * scale;
          b += n1 * scale;
        } else {
          const n2 = deterministicHash(u + 1.5, v + 1.5, 39.346, 11.135);
          const n3 = deterministicHash(u + 2.0, v + 2.0, 73.156, 52.235);
          r += n1 * scale;
          g += n2 * scale;
          b += n3 * scale;
        }
      }

      if (profile.grain.amount > 0.0001) {
        const gx = Math.floor(x / Math.max(profile.grain.size, 0.5));
        const gy = Math.floor(y / Math.max(profile.grain.size, 0.5));
        const fine = deterministicHash(x + 3.1, y + 7.3, 12.9898, 78.233);
        const clumped = deterministicHash(gx + 1.618, gy + 2.718, 24.197, 57.319);
        const grainVal = fine * (1.0 - profile.grain.roughness) + clumped * profile.grain.roughness;
        const grainDelta = grainVal * profile.grain.amount * s;
        r += grainDelta;
        g += grainDelta;
        b += grainDelta;
      }

      // 9. JPEG quantization
      if (jpegStr > 0.0001) {
        const quantLevels = 256.0 * (1.0 - jpegStr) + 32.0 * jpegStr;
        r = Math.floor(clamp01(r) * quantLevels) / quantLevels;
        g = Math.floor(clamp01(g) * quantLevels) / quantLevels;
        b = Math.floor(clamp01(b) * quantLevels) / quantLevels;
      }

      // 10. Lens optical vignette falloff
      if (lensDist > 0.0001) {
        const cornerDist = Math.hypot(tcu - 0.5, tcv - 0.5);
        const lensFalloff = clamp01(1.0 - smoothstep(0.35, 0.85, cornerDist) * (lensDist * 2.2));
        r *= lensFalloff;
        g *= lensFalloff;
        b *= lensFalloff;
      }

      gradedBuf[idx * 3] = clamp01(r);
      gradedBuf[idx * 3 + 1] = clamp01(g);
      gradedBuf[idx * 3 + 2] = clamp01(b);
    }
  }

  // Pass 2: Spatial Halation & Bloom highlight scattering
  const halationGlow =
    profile.halation.strength * s > 0.0001
      ? gaussianBlur2D(halationMask, width, height, profile.halation.radius)
      : null;

  const bloomGlow =
    profile.bloom.strength * s > 0.0001
      ? gaussianBlur2D(bloomMask, width, height, profile.bloom.radius)
      : null;

  // Pass 3: Analog film character (halation, bloom, split tint, fade, light leak, vignette, monochrome, strength)
  const out = new Uint8ClampedArray(pixelCount * 4);
  const leakOrigin = LEAK_ORIGINS[profile.lightLeak.corner];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;

      let r = gradedBuf[idx * 3];
      let g = gradedBuf[idx * 3 + 1];
      let b = gradedBuf[idx * 3 + 2];

      if (halationGlow) {
        const hg = halationGlow[idx] * profile.halation.strength * 0.9;
        r += profile.halation.color[0] * hg;
        g += profile.halation.color[1] * hg;
        b += profile.halation.color[2] * hg;
      }

      if (bloomGlow) {
        const bg = bloomGlow[idx] * profile.bloom.strength * 0.65;
        r += bg;
        g += bg;
        b += bg;
      }

      // Split tint (shadows & highlights)
      const filmLum = rec709Luminance(r, g, b);
      const sWeight = 1.0 - smoothstep(0.0, 0.55, filmLum);
      const hWeight = smoothstep(0.45, 1.0, filmLum);
      r += profile.shadowTint[0] * sWeight + profile.highlightTint[0] * hWeight;
      g += profile.shadowTint[1] * sWeight + profile.highlightTint[1] * hWeight;
      b += profile.shadowTint[2] * sWeight + profile.highlightTint[2] * hWeight;

      // Matte fade
      const fade = profile.toneCurve.fade;
      if (fade > 0.0001) {
        r = r * (1.0 - fade) + fade;
        g = g * (1.0 - fade) + fade;
        b = b * (1.0 - fade) + fade;
      }

      // Light leak (screen blend)
      if (profile.lightLeak.strength > 0.0001) {
        const fx = (u - leakOrigin[0]) * 1.0;
        const fy = (v - leakOrigin[1]) * 1.4;
        const leakBloom = Math.exp(-(fx * fx + fy * fy) * 5.0);
        const streak =
          Math.exp(-Math.pow(Math.abs(u - leakOrigin[0]), 2.0) * 60.0) *
          (0.6 + 0.4 * Math.sin(v * 9.0 + leakOrigin[1] * 3.0));
        const leak = clamp01(leakBloom + streak * 0.5) * profile.lightLeak.strength;

        r = 1.0 - (1.0 - clamp01(r)) * (1.0 - profile.lightLeak.color[0] * leak);
        g = 1.0 - (1.0 - clamp01(g)) * (1.0 - profile.lightLeak.color[1] * leak);
        b = 1.0 - (1.0 - clamp01(b)) * (1.0 - profile.lightLeak.color[2] * leak);
      }

      // Film vignette
      if (profile.vignette.strength > 0.0001) {
        const inner = Math.max(0.05, profile.vignette.radius * 0.6);
        const outer = Math.max(
          inner + 0.05,
          profile.vignette.radius * 0.6 + profile.vignette.softness * 0.85
        );
        const dist = Math.hypot((u - 0.5) * 1.15, v - 0.5);
        const edge = smoothstep(inner, outer, dist);
        const vigFactor = clamp01(1.0 - edge * profile.vignette.strength);
        r *= vigFactor;
        g *= vigFactor;
        b *= vigFactor;
      }

      r = clamp01(r);
      g = clamp01(g);
      b = clamp01(b);

      // Monochrome film output collapse (guarantees R === G === B for non-tinted monochrome stocks)
      if (profile.monochrome) {
        const monoL = clamp01(rec709Luminance(r, g, b));
        r = monoL;
        g = monoL;
        b = monoL;
      }

      // Strength mix with original chart pixel
      const origR = floatData[idx * 4];
      const origG = floatData[idx * 4 + 1];
      const origB = floatData[idx * 4 + 2];
      const origA = floatData[idx * 4 + 3];

      const finalR = clamp01(origR * (1.0 - s) + r * s);
      const finalG = clamp01(origG * (1.0 - s) + g * s);
      const finalB = clamp01(origB * (1.0 - s) + b * s);

      out[idx * 4] = Math.round(finalR * 255.0);
      out[idx * 4 + 1] = Math.round(finalG * 255.0);
      out[idx * 4 + 2] = Math.round(finalB * 255.0);
      out[idx * 4 + 3] = Math.round(clamp01(origA) * 255.0);
    }
  }

  const metrics = computeReferenceMetrics(out, width, height, specularTarget);

  return {
    width,
    height,
    data: out,
    metrics,
  };
}
