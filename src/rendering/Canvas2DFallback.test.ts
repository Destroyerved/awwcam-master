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
});
