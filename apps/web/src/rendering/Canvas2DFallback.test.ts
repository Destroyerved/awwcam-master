import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Canvas2DFallback } from './Canvas2DFallback';
import { NONE_PRESET } from './WebGL2Renderer';

describe('Canvas2DFallback', () => {
  let mockCtx: Record<string, ReturnType<typeof vi.fn>>;
  let mockCanvas: HTMLCanvasElement;

  beforeEach(() => {
    mockCtx = {
      drawImage: vi.fn(),
      clearRect: vi.fn(),
    };

    mockCanvas = document.createElement('canvas');
    vi.spyOn(mockCanvas, 'getContext').mockImplementation((type: string) => {
      if (type === '2d') return mockCtx as unknown as CanvasRenderingContext2D;
      return null;
    });
  });

  it('initializes 2D context successfully', () => {
    const fallback = new Canvas2DFallback(mockCanvas);
    expect(fallback).toBeDefined();
  });

  it('throws error if 2D context is unavailable', () => {
    const brokenCanvas = document.createElement('canvas');
    vi.spyOn(brokenCanvas, 'getContext').mockReturnValue(null);

    expect(() => new Canvas2DFallback(brokenCanvas)).toThrow('Canvas 2D context is not available');
  });

  it('draws 1080p video frame at full resolution under default 2560px cap', () => {
    const fallback = new Canvas2DFallback(mockCanvas);

    const mockVideo = {
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    fallback.render(mockVideo);

    expect(mockCanvas.width).toBe(1920);
    expect(mockCanvas.height).toBe(1080);
    expect(mockCtx.drawImage).toHaveBeenCalledWith(mockVideo, 0, 0, 1920, 1080, 0, 0, 1920, 1080);
  });

  it('draws video frame capped to custom maxEdge when option provided', () => {
    const fallback = new Canvas2DFallback(mockCanvas, undefined, { maxEdge: 1280 });

    const mockVideo = {
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    fallback.render(mockVideo);

    expect(mockCanvas.width).toBe(1280);
    expect(mockCanvas.height).toBe(720);
    expect(mockCtx.drawImage).toHaveBeenCalledWith(mockVideo, 0, 0, 1920, 1080, 0, 0, 1280, 720);
  });

  it('stops rendering after destroy()', () => {
    const fallback = new Canvas2DFallback(mockCanvas);
    fallback.destroy();

    const mockVideo = {
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    fallback.render(mockVideo);
    expect(mockCtx.drawImage).not.toHaveBeenCalled();
  });

  it('preserves color values when monochrome is 0.0 and converts to grayscale when monochrome is 1.0', () => {
    // Setup mock getImageData and putImageData
    // A red pixel: [255, 0, 0, 255]
    const pixelData = new Uint8ClampedArray([255, 0, 0, 255]);
    const mockImageData = {
      data: pixelData,
      width: 1,
      height: 1,
    };
    mockCtx.getImageData = vi.fn().mockReturnValue(mockImageData);
    mockCtx.putImageData = vi.fn();

    const fallback = new Canvas2DFallback(mockCanvas, {
      ...NONE_PRESET,
      monochrome: 0.0,
      tintIntensity: 0.0,
    });

    const mockImg = {
      width: 1,
      height: 1,
    } as unknown as HTMLImageElement;

    // Render with monochrome = 0.0
    fallback.render(mockImg);

    // Pixel should remain predominantly red (r=255, g=0, b=0)
    expect(pixelData[0]).toBe(255);
    expect(pixelData[1]).toBe(0);
    expect(pixelData[2]).toBe(0);

    // Now switch to monochrome = 1.0
    pixelData[0] = 255;
    pixelData[1] = 0;
    pixelData[2] = 0;
    fallback.setToneParameters({ monochrome: 1.0 });
    fallback.render(mockImg);

    // Red's Rec.709 luminance is 0.2126 * 255 = ~54
    // So R = G = B = ~54
    expect(pixelData[0]).toBe(54);
    expect(pixelData[1]).toBe(54);
    expect(pixelData[2]).toBe(54);
  });

  it('applies custom Monochrome treatment with tint in Canvas2D fallback', () => {
    // White pixel: [255, 255, 255, 255]
    const pixelData = new Uint8ClampedArray([128, 128, 128, 255]);
    const mockImageData = {
      data: pixelData,
      width: 1,
      height: 1,
    };
    mockCtx.getImageData = vi.fn().mockReturnValue(mockImageData);
    mockCtx.putImageData = vi.fn();

    const fallback = new Canvas2DFallback(mockCanvas, {
      ...NONE_PRESET,
      colorTreatmentType: 1.0,
      monoHasTint: 1.0,
      monoColor: [0.0, 0.5, 1.0], // Cyan tint
      monoStrength: 1.0,
      monoContrast: 1.0,
      monoBlackPoint: 0.0,
      monoWhitePoint: 1.0,
    });

    const mockImg = { width: 1, height: 1 } as unknown as HTMLImageElement;
    fallback.render(mockImg);

    // Midtone tinted: G and B should be elevated relative to R
    expect(pixelData[0]).toBeLessThan(pixelData[2]);
    expect(mockCtx.putImageData).toHaveBeenCalled();
  });

  it('applies custom Duotone treatment mapping shadows and highlights in Canvas2D fallback', () => {
    // Pure black pixel -> maps to shadow color
    const blackPixel = new Uint8ClampedArray([0, 0, 0, 255]);
    mockCtx.getImageData = vi.fn().mockReturnValue({
      data: blackPixel,
      width: 1,
      height: 1,
    });
    mockCtx.putImageData = vi.fn();

    const fallback = new Canvas2DFallback(mockCanvas, {
      ...NONE_PRESET,
      colorTreatmentType: 2.0,
      duoShadowColor: [0.1, 0.0, 0.2], // Deep violet shadow
      duoHighlightColor: [1.0, 0.9, 0.8], // Warm cream highlight
      duoStrength: 1.0,
      duoMidpoint: 0.5,
      duoContrast: 1.0,
      duoBlackPoint: 0.0,
      duoWhitePoint: 1.0,
    });

    const mockImg = { width: 1, height: 1 } as unknown as HTMLImageElement;
    fallback.render(mockImg);

    // Black pixel mapped to shadow: R=~26, G=0, B=~51
    expect(blackPixel[0]).toBeCloseTo(26, -1);
    expect(blackPixel[1]).toBe(0);
    expect(blackPixel[2]).toBeCloseTo(51, -1);

    // Pure white pixel -> maps to highlight color
    const whitePixel = new Uint8ClampedArray([255, 255, 255, 255]);
    mockCtx.getImageData = vi.fn().mockReturnValue({
      data: whitePixel,
      width: 1,
      height: 1,
    });
    fallback.render(mockImg);

    // White pixel mapped to highlight: R=255, G=~230, B=~204
    expect(whitePixel[0]).toBe(255);
    expect(whitePixel[1]).toBeGreaterThan(200);
    expect(whitePixel[2]).toBeGreaterThan(180);
  });
});
