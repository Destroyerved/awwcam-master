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

          // 10. Luminance-derived color adjustment curve
          const lumaRatio = baseL > 0.0001 ? L / baseL : 1.0;
          let adjR = baseL > 0.0001 ? Math.min(Math.max(r * lumaRatio, 0.0), 1.0) : L;
          let adjG = baseL > 0.0001 ? Math.min(Math.max(g * lumaRatio, 0.0), 1.0) : L;
          let adjB = baseL > 0.0001 ? Math.min(Math.max(b * lumaRatio, 0.0), 1.0) : L;

          // 11. 3-Way Color Balance Palette Grading on colorAdjusted
          const pStrength = this.toneParams.paletteStrength !== undefined ? this.toneParams.paletteStrength : 0.0;
          if (pStrength > 0.0001) {
            const stc = this.toneParams.shadowTintColor || [0.0, 0.0, 0.0];
            const mtc = this.toneParams.midtoneTintColor || [0.5, 0.5, 0.5];
            const htc = this.toneParams.highlightTintColor || [1.0, 1.0, 1.0];

            const clampSmooth = (val: number, edge0: number, edge1: number) => {
              const xNorm = Math.max(0.0, Math.min(1.0, (val - edge0) / (edge1 - edge0)));
              return xNorm * xNorm * (3.0 - 2.0 * xNorm);
            };

            const shadowWeight = 1.0 - clampSmooth(L, 0.0, 0.5);
            const highlightWeight = clampSmooth(L, 0.5, 1.0);
            const midtoneWeight = Math.max(0.0, 1.0 - shadowWeight - highlightWeight);

            let tr = adjR;
            let tg = adjG;
            let tb = adjB;

            // Shadows (Lift)
            tr = tr * (1.0 - shadowWeight) + tr * (stc[0] * 2.0) * shadowWeight;
            tg = tg * (1.0 - shadowWeight) + tg * (stc[1] * 2.0) * shadowWeight;
            tb = tb * (1.0 - shadowWeight) + tb * (stc[2] * 2.0) * shadowWeight;

            // Midtones (Gamma)
            tr = tr * (1.0 - midtoneWeight) + tr * (mtc[0] * 2.0) * midtoneWeight;
            tg = tg * (1.0 - midtoneWeight) + tg * (mtc[1] * 2.0) * midtoneWeight;
            tb = tb * (1.0 - midtoneWeight) + tb * (mtc[2] * 2.0) * midtoneWeight;

            // Highlights (Gain)
            const hBlendR = tr * 0.5 + htc[0] * 0.5;
            const hBlendG = tg * 0.5 + htc[1] * 0.5;
            const hBlendB = tb * 0.5 + htc[2] * 0.5;
            const hFactor = highlightWeight * 0.7;
            tr = tr * (1.0 - hFactor) + hBlendR * hFactor;
            tg = tg * (1.0 - hFactor) + hBlendG * hFactor;
            tb = tb * (1.0 - hFactor) + hBlendB * hFactor;

            adjR = adjR * (1.0 - pStrength) + Math.min(Math.max(tr, 0.0), 1.0) * pStrength;
            adjG = adjG * (1.0 - pStrength) + Math.min(Math.max(tg, 0.0), 1.0) * pStrength;
            adjB = adjB * (1.0 - pStrength) + Math.min(Math.max(tb, 0.0), 1.0) * pStrength;
          }

          // 12. Monochrome blend: 0.0 = full color (adjR, adjG, adjB), 1.0 = grayscale (L)
          const mono =
            this.toneParams.monochrome !== undefined ? this.toneParams.monochrome : 1.0;
          let finalR = adjR + (L - adjR) * mono;
          let finalG = adjG + (L - adjG) * mono;
          let finalB = adjB + (L - adjB) * mono;

          // 13. Darkroom Duotone stage (only applies when monochrome > 0 and tint is active)
          const tintInt =
            this.toneParams.tintIntensity !== undefined ? this.toneParams.tintIntensity : 0.0;
          if (mono > 0.001 && tintInt > 0.0001) {
            const sc = this.toneParams.shadowColor || [0.0, 0.0, 0.0];
            const mc = this.toneParams.midtoneColor || [0.5, 0.5, 0.5];
            const hc = this.toneParams.highlightColor || [1.0, 1.0, 1.0];

            let duotoneR: number, duotoneG: number, duotoneB: number;
            if (L < 0.5) {
              const t = L * 2.0;
              duotoneR = sc[0] + (mc[0] - sc[0]) * t;
              duotoneG = sc[1] + (mc[1] - sc[1]) * t;
              duotoneB = sc[2] + (mc[2] - sc[2]) * t;
            } else {
              const t = (L - 0.5) * 2.0;
              duotoneR = mc[0] + (hc[0] - mc[0]) * t;
              duotoneG = mc[1] + (hc[1] - mc[1]) * t;
              duotoneB = mc[2] + (hc[2] - mc[2]) * t;
            }

            finalR = finalR + (duotoneR - finalR) * tintInt;
            finalG = finalG + (duotoneG - finalG) * tintInt;
            finalB = finalB + (duotoneB - finalB) * tintInt;
          }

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
