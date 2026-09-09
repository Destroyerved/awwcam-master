import {
  calculateScaledDimensions,
  getClampedDevicePixelRatio,
  DEFAULT_MAX_EDGE,
} from './resolution';
import {
  ToneParameters,
  NONE_PRESET,
  RenderSource,
  RendererOptions,
  getRenderSourceDimensions,
} from './WebGL2Renderer';

export class Canvas2DFallback {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private toneParams: ToneParameters = { ...NONE_PRESET };
  private maxEdge: number;
  private isDestroyed = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialParams: ToneParameters = NONE_PRESET,
    options: RendererOptions = {}
  ) {
    this.canvas = canvas;
    this.maxEdge = options.maxEdge ?? DEFAULT_MAX_EDGE;
    this.toneParams = { ...initialParams };
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!this.ctx) {
      throw new Error('Canvas 2D context is not available.');
    }
  }

  public setToneParameters(params: Partial<ToneParameters>, _durationMs = 150): void {
    this.toneParams = {
      ...this.toneParams,
      ...params,
    };
  }

  public getToneParameters(): ToneParameters {
    return { ...this.toneParams };
  }

  public invalidateDimensions(): void {
    // No-op for immediate CPU render, provided for interface parity with WebGL2Renderer
  }

  public render(source: RenderSource): void {
    if (this.isDestroyed || !this.ctx) return;

    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const dpr = getClampedDevicePixelRatio();
    const { physicalWidth: width, physicalHeight: height } = calculateScaledDimensions(
      srcWidth,
      srcHeight,
      dpr,
      this.maxEdge
    );

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    // Draw source frame to 2D canvas
    this.ctx.drawImage(source as CanvasImageSource, 0, 0, width, height);

    // Apply exact Rec.709 luminance and tone mapping in CPU fallback without CSS grayscale
    try {
      const imgData = this.ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      const {
        intensity,
        exposure,
        blackPoint,
        whitePoint,
        gamma,
        contrast,
        shadows,
        highlights,
        blacksTrim,
        whitesTrim,
        vignetteStrength,
      } = this.toneParams;

      const expFactor = Math.pow(2.0, exposure);
      const denom = Math.max(whitePoint - blackPoint, 0.0001);
      const gammaInv = 1.0 / Math.max(gamma, 0.0001);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const maxDim = Math.max(width, height);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const r = data[i] / 255.0;
          const g = data[i + 1] / 255.0;
          const b = data[i + 2] / 255.0;

          // 1. Rec.709 Luminance
          const baseL = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          let L = baseL;

          // 2. Exposure
          L *= expFactor;

          // 3. Levels remap
          L = Math.min(Math.max((L - blackPoint) / denom, 0.0), 1.0);

          // 4. Gamma
          L = Math.pow(L, gammaInv);

          // 5. Midpoint contrast
          L = (L - 0.5) * contrast + 0.5;
          L = Math.min(Math.max(L, 0.0), 1.0);

          // 6. Shadows / Highlights
          if (shadows !== 0 || highlights !== 0) {
            const shadowWeight = Math.max(1.0 - L * 2.0, 0.0);
            const highlightWeight = Math.max((L - 0.5) * 2.0, 0.0);
            L += shadows * shadowWeight * (1.0 - L) * 0.4;
            L += highlights * highlightWeight * L * 0.4;
            L = Math.min(Math.max(L, 0.0), 1.0);
          }

          // 7. Blacks / Whites Trim
          if (blacksTrim !== 0 || whitesTrim !== 0) {
            const blackWeight = Math.max(1.0 - L * 5.0, 0.0);
            const whiteWeight = Math.max((L - 0.8) * 5.0, 0.0);
            L += blacksTrim * blackWeight * 0.2;
            L += whitesTrim * whiteWeight * 0.2;
            L = Math.min(Math.max(L, 0.0), 1.0);
          }

          // 8. Vignette
          if (vignetteStrength > 0.001) {
            const dx = (x - cx) / maxDim;
            const dy = (y - cy) / maxDim;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const vig = Math.min(Math.max(1.0 - dist * vignetteStrength * 2.5, 0.0), 1.0);
            L *= vig;
          }

          // 9. Intensity mix in-shader/CPU
          L = baseL * (1.0 - intensity) + L * intensity;

          // 10. 3-Way Color Balance Tone & Palette Output Stage
          const sc = this.toneParams.shadowColor || [0.0, 0.0, 0.0];
          const mc = this.toneParams.midtoneColor || [0.5, 0.5, 0.5];
          const hc = this.toneParams.highlightColor || [1.0, 1.0, 1.0];
          const tintInt =
            this.toneParams.tintIntensity !== undefined ? this.toneParams.tintIntensity : 1.0;

          let gradedR: number, gradedG: number, gradedB: number;
          if (L < 0.5) {
            const t = L * 2.0;
            gradedR = sc[0] + (mc[0] - sc[0]) * t;
            gradedG = sc[1] + (mc[1] - sc[1]) * t;
            gradedB = sc[2] + (mc[2] - sc[2]) * t;
          } else {
            const t = (L - 0.5) * 2.0;
            gradedR = mc[0] + (hc[0] - mc[0]) * t;
            gradedG = mc[1] + (hc[1] - mc[1]) * t;
            gradedB = mc[2] + (hc[2] - mc[2]) * t;
          }

          const mono =
            this.toneParams.monochrome !== undefined ? this.toneParams.monochrome : 1.0;

          const monoR = L + (gradedR - L) * tintInt;
          const monoG = L + (gradedG - L) * tintInt;
          const monoB = L + (gradedB - L) * tintInt;

          const finalR = r + (monoR - r) * mono;
          const finalG = g + (monoG - g) * mono;
          const finalB = b + (monoB - b) * mono;

          data[i] = Math.round(Math.min(Math.max(finalR, 0.0), 1.0) * 255.0);
          data[i + 1] = Math.round(Math.min(Math.max(finalG, 0.0), 1.0) * 255.0);
          data[i + 2] = Math.round(Math.min(Math.max(finalB, 0.0), 1.0) * 255.0);
        }
      }

      this.ctx.putImageData(imgData, 0, 0);
    } catch {
      // Ignore fallback manipulation error if canvas is tainted
    }
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.ctx = null;
  }
}
