import {
  calculateScaledDimensions,
  calculatePreviewDimensions,
  computeCropCoverScale,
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

  public render(source: RenderSource, containerWidth?: number, containerHeight?: number): void {
    if (this.isDestroyed || !this.ctx) return;

    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const dpr = getClampedDevicePixelRatio();
    const cssW =
      typeof containerWidth === 'number' && containerWidth > 0
        ? containerWidth
        : this.canvas.clientWidth > 0
        ? this.canvas.clientWidth
        : (this.canvas.parentElement?.clientWidth || 0);
    const cssH =
      typeof containerHeight === 'number' && containerHeight > 0
        ? containerHeight
        : this.canvas.clientHeight > 0
        ? this.canvas.clientHeight
        : (this.canvas.parentElement?.clientHeight || 0);

    let width: number;
    let height: number;

    if (cssW > 0 && cssH > 0) {
      const scaled = calculatePreviewDimensions(cssW, cssH, dpr, this.maxEdge);
      width = scaled.physicalWidth;
      height = scaled.physicalHeight;
    } else {
      const scaled = calculateScaledDimensions(srcWidth, srcHeight, dpr, this.maxEdge);
      width = scaled.physicalWidth;
      height = scaled.physicalHeight;
    }

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    // Crop-to-fill cover sampling: never stretch camera frames
    const cover = computeCropCoverScale(srcWidth, srcHeight, width, height);
    const sw = Math.round(srcWidth * cover.scaleX);
    const sh = Math.round(srcHeight * cover.scaleY);
    const sx = Math.round((srcWidth - sw) / 2);
    const sy = Math.round((srcHeight - sh) / 2);

    // Draw source frame to 2D canvas with cover crop
    this.ctx.drawImage(source as CanvasImageSource, sx, sy, sw, sh, 0, 0, width, height);

    this.applyToneMapping(width, height);
  }

  public renderAtResolution(source: RenderSource, targetWidth: number, targetHeight: number): void {
    if (this.isDestroyed || !this.ctx) return;

    const { ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    this.ctx.drawImage(source as CanvasImageSource, 0, 0, targetWidth, targetHeight);
    this.applyToneMapping(targetWidth, targetHeight);
  }

  private applyToneMapping(width: number, height: number): void {
    if (!this.ctx) return;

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

            const pStr = Math.min(Math.max(pStrength, 0.0), 1.0);
            const shadowStrength = Math.min(pStr * 1.4, 1.0);
            const highlightStrength = Math.min(pStr * 1.4, 1.0);
            const midtoneStrength = pStr;

            const clampSmooth = (val: number, edge0: number, edge1: number) => {
              const xNorm = Math.max(0.0, Math.min(1.0, (val - edge0) / (edge1 - edge0)));
              return xNorm * xNorm * (3.0 - 2.0 * xNorm);
            };

            const highBoost = clampSmooth(pStr, 0.7, 1.0);
            const shadowWeight = 1.0 - clampSmooth(L, 0.0, 0.5);
            const highlightWeight = clampSmooth(L, 0.5, 1.0);
            const midtoneWeight = Math.max(0.0, 1.0 - shadowWeight - highlightWeight);

            let tr = adjR;
            let tg = adjG;
            let tb = adjB;

            // Shadows (Lift)
            const sGradR = tr * (stc[0] * 2.0);
            const sGradG = tg * (stc[1] * 2.0);
            const sGradB = tb * (stc[2] * 2.0);
            const sDomR = sGradR * (1.0 - highBoost * 0.6) + (stc[0] * (L * 2.0 + 0.1)) * (highBoost * 0.6);
            const sDomG = sGradG * (1.0 - highBoost * 0.6) + (stc[1] * (L * 2.0 + 0.1)) * (highBoost * 0.6);
            const sDomB = sGradB * (1.0 - highBoost * 0.6) + (stc[2] * (L * 2.0 + 0.1)) * (highBoost * 0.6);
            const sMix = shadowWeight * shadowStrength;
            tr = tr * (1.0 - sMix) + sDomR * sMix;
            tg = tg * (1.0 - sMix) + sDomG * sMix;
            tb = tb * (1.0 - sMix) + sDomB * sMix;

            // Midtones (Gamma)
            const mGradR = tr * (mtc[0] * 2.0);
            const mGradG = tg * (mtc[1] * 2.0);
            const mGradB = tb * (mtc[2] * 2.0);
            const mMix = midtoneWeight * midtoneStrength;
            tr = tr * (1.0 - mMix) + mGradR * mMix;
            tg = tg * (1.0 - mMix) + mGradG * mMix;
            tb = tb * (1.0 - mMix) + mGradB * mMix;

            // Highlights (Gain)
            const hGradR = tr * 0.15 + htc[0] * 0.85;
            const hGradG = tg * 0.15 + htc[1] * 0.85;
            const hGradB = tb * 0.15 + htc[2] * 0.85;
            const hDomR = hGradR * (1.0 - highBoost * 0.4) + htc[0] * (highBoost * 0.4);
            const hDomG = hGradG * (1.0 - highBoost * 0.4) + htc[1] * (highBoost * 0.4);
            const hDomB = hGradB * (1.0 - highBoost * 0.4) + htc[2] * (highBoost * 0.4);
            const hMix = highlightWeight * highlightStrength;
            tr = tr * (1.0 - hMix) + hDomR * hMix;
            tg = tg * (1.0 - hMix) + hDomG * hMix;
            tb = tb * (1.0 - hMix) + hDomB * hMix;

            adjR = Math.min(Math.max(tr, 0.0), 1.0);
            adjG = Math.min(Math.max(tg, 0.0), 1.0);
            adjB = Math.min(Math.max(tb, 0.0), 1.0);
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

          // 14. Custom Color Treatment stage (Monochrome & Duotone)
          const treatmentType = this.toneParams.colorTreatmentType ?? 0.0;
          if (treatmentType > 0.5) {
            const treatBaseL = 0.2126 * finalR + 0.7152 * finalG + 0.0722 * finalB;

            if (treatmentType < 1.5) {
              // MONOCHROME TREATMENT
              const monoBp = this.toneParams.monoBlackPoint ?? 0.0;
              const monoWp = this.toneParams.monoWhitePoint ?? 1.0;
              const monoContrast = this.toneParams.monoContrast ?? 1.0;
              const monoStrength = Math.min(
                Math.max(this.toneParams.monoStrength ?? 1.0, 0.0),
                1.0
              );
              const monoHasTint = (this.toneParams.monoHasTint ?? 0.0) > 0.5;
              const monoColor = this.toneParams.monoColor ?? [0.0, 0.0, 0.0];

              // 1. Levels remap
              let monoL = Math.min(
                Math.max((treatBaseL - monoBp) / Math.max(monoWp - monoBp, 0.0001), 0.0),
                1.0
              );
              // 2. Contrast adjustment
              monoL = Math.min(Math.max((monoL - 0.5) * monoContrast + 0.5, 0.0), 1.0);

              let outR = monoL;
              let outG = monoL;
              let outB = monoL;

              if (monoHasTint && monoStrength > 0.0001) {
                let tintedR: number;
                let tintedG: number;
                let tintedB: number;

                if (monoL < 0.5) {
                  const factor = monoL * 2.0;
                  tintedR = monoColor[0] * factor;
                  tintedG = monoColor[1] * factor;
                  tintedB = monoColor[2] * factor;
                } else {
                  const factor = (monoL - 0.5) * 2.0;
                  tintedR = monoColor[0] + (1.0 - monoColor[0]) * factor;
                  tintedG = monoColor[1] + (1.0 - monoColor[1]) * factor;
                  tintedB = monoColor[2] + (1.0 - monoColor[2]) * factor;
                }

                outR = monoL * (1.0 - monoStrength) + tintedR * monoStrength;
                outG = monoL * (1.0 - monoStrength) + tintedG * monoStrength;
                outB = monoL * (1.0 - monoStrength) + tintedB * monoStrength;
              }

              finalR = outR;
              finalG = outG;
              finalB = outB;
            } else {
              // DUOTONE TREATMENT
              const duoBp = this.toneParams.duoBlackPoint ?? 0.0;
              const duoWp = this.toneParams.duoWhitePoint ?? 1.0;
              const duoContrast = this.toneParams.duoContrast ?? 1.0;
              const duoMidpoint = Math.min(
                Math.max(this.toneParams.duoMidpoint ?? 0.5, 0.01),
                0.99
              );
              const duoStrength = Math.min(
                Math.max(this.toneParams.duoStrength ?? 1.0, 0.0),
                1.0
              );
              const duoShadow = this.toneParams.duoShadowColor ?? [0.1, 0.09, 0.16];
              const duoHighlight = this.toneParams.duoHighlightColor ?? [0.96, 0.91, 0.82];

              // 1. Levels remap
              let duoL = Math.min(
                Math.max((treatBaseL - duoBp) / Math.max(duoWp - duoBp, 0.0001), 0.0),
                1.0
              );
              // 2. Contrast adjustment
              duoL = Math.min(Math.max((duoL - 0.5) * duoContrast + 0.5, 0.0), 1.0);

              // 3. Exponential midpoint gamma curve
              let t: number;
              if (duoL <= 0.0) {
                t = 0.0;
              } else if (duoL >= 1.0) {
                t = 1.0;
              } else {
                const gamma = Math.log(0.5) / Math.log(duoMidpoint);
                t = Math.min(Math.max(Math.pow(duoL, gamma), 0.0), 1.0);
              }

              // 4. Interpolate between shadow and highlight colors
              const duoR = duoShadow[0] * (1.0 - t) + duoHighlight[0] * t;
              const duoG = duoShadow[1] * (1.0 - t) + duoHighlight[1] * t;
              const duoB = duoShadow[2] * (1.0 - t) + duoHighlight[2] * t;

              finalR = finalR * (1.0 - duoStrength) + duoR * duoStrength;
              finalG = finalG * (1.0 - duoStrength) + duoG * duoStrength;
              finalB = finalB * (1.0 - duoStrength) + duoB * duoStrength;
            }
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
