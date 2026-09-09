import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Canvas2DFallback } from './Canvas2DFallback';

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
    expect(mockCtx.drawImage).toHaveBeenCalledWith(mockVideo, 0, 0, 1920, 1080);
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
    expect(mockCtx.drawImage).toHaveBeenCalledWith(mockVideo, 0, 0, 1280, 720);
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
});
