import { calculateCappedDimensions } from './resolution';
import { ToneParameters, CLASSIC_PRESET, RenderSource, getRenderSourceDimensions } from './WebGL2Renderer';

export class Canvas2DFallback {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private toneParams: ToneParameters = { ...CLASSIC_PRESET };
  private isDestroyed = false;

  constructor(canvas: HTMLCanvasElement, initialParams: ToneParameters = CLASSIC_PRESET) {
    this.canvas = canvas;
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

  public render(source: RenderSource): void {
    if (this.isDestroyed || !this.ctx) return;

    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const { width, height } = calculateCappedDimensions(
      srcWidth,
      srcHeight,
      1280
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

          // 10. Duotone Tone / Tint Output Stage
          const sc = this.toneParams.shadowColor || [0.0, 0.0, 0.0];
          const hc = this.toneParams.highlightColor || [1.0, 1.0, 1.0];
          const tintInt =
            this.toneParams.tintIntensity !== undefined ? this.toneParams.tintIntensity : 1.0;

          const duoR = sc[0] + (hc[0] - sc[0]) * L;
          const duoG = sc[1] + (hc[1] - sc[1]) * L;
          const duoB = sc[2] + (hc[2] - sc[2]) * L;

          const finalR = L + (duoR - L) * tintInt;
          const finalG = L + (duoG - L) * tintInt;
          const finalB = L + (duoB - L) * tintInt;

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
