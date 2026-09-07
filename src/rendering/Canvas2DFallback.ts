import { calculateCappedDimensions } from './resolution';
import { ToneParameters, CLASSIC_PRESET } from './WebGL2Renderer';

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

  public setToneParameters(params: Partial<ToneParameters>): void {
    this.toneParams = {
      ...this.toneParams,
      ...params,
    };
  }

  public render(video: HTMLVideoElement): void {
    if (this.isDestroyed || !this.ctx) return;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (!video.videoWidth || !video.videoHeight) return;

    const { width, height } = calculateCappedDimensions(
      video.videoWidth,
      video.videoHeight,
      1280
    );

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    // Draw source frame to 2D canvas
    this.ctx.drawImage(video, 0, 0, width, height);

    // Apply exact Rec.709 luminance and tone mapping in CPU fallback without CSS grayscale
    try {
      const imgData = this.ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      const { exposure, blackPoint, whitePoint, gamma, contrast } = this.toneParams;
      const expFactor = Math.pow(2.0, exposure);
      const denom = Math.max(whitePoint - blackPoint, 0.0001);
      const gammaInv = 1.0 / Math.max(gamma, 0.0001);

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] / 255.0;
        const g = data[i + 1] / 255.0;
        const b = data[i + 2] / 255.0;

        // 1. Rec.709 Luminance
        let L = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        // 2. Exposure
        L *= expFactor;

        // 3. Levels remap
        L = Math.min(Math.max((L - blackPoint) / denom, 0.0), 1.0);

        // 4. Gamma
        L = Math.pow(L, gammaInv);

        // 5. Midpoint contrast
        L = (L - 0.5) * contrast + 0.5;
        L = Math.min(Math.max(L, 0.0), 1.0);

        const outByte = Math.round(L * 255.0);
        data[i] = outByte;
        data[i + 1] = outByte;
        data[i + 2] = outByte;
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
