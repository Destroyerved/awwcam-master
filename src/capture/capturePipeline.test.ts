import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { captureFrame, CaptureError } from './capturePipeline';
import { CLASSIC_PRESET } from '../rendering/WebGL2Renderer';

describe('capturePipeline - captureFrame', () => {
  let mockVideo: HTMLVideoElement;

  beforeEach(() => {
    mockVideo = document.createElement('video');
    Object.defineProperty(mockVideo, 'readyState', { value: 4, writable: true });
    Object.defineProperty(mockVideo, 'videoWidth', { value: 1920, writable: true });
    Object.defineProperty(mockVideo, 'videoHeight', { value: 1440, writable: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('throws VIDEO_NOT_READY when video element is not ready or has 0 dimensions', async () => {
    const unreadyVideo = document.createElement('video');
    Object.defineProperty(unreadyVideo, 'readyState', { value: 0 });

    await expect(
      captureFrame(unreadyVideo, '4:3', CLASSIC_PRESET)
    ).rejects.toThrow(CaptureError);
  });

  it('captures frame with mirror = false without applying horizontal canvas flips', async () => {
    const translateSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'translate');
    const scaleSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'scale');

    const result = await captureFrame(
      mockVideo,
      '4:3',
      CLASSIC_PRESET,
      undefined,
      undefined,
      undefined,
      false
    );

    expect(result).toBeDefined();
    expect(result.width).toBe(1920);
    expect(result.height).toBe(1440);
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.rawBlob).toBeInstanceOf(Blob);
    expect(result.filename.endsWith('.jpg')).toBe(true);

    // No horizontal flip translation/scale should have been called
    expect(translateSpy).not.toHaveBeenCalled();
    expect(scaleSpy).not.toHaveBeenCalled();
  });

  it('captures frame with mirror = true applying horizontal flips to both processed and raw canvases', async () => {
    const translateSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'translate');
    const scaleSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'scale');
    const saveSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'save');
    const restoreSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'restore');

    const result = await captureFrame(
      mockVideo,
      '4:3',
      CLASSIC_PRESET,
      undefined,
      undefined,
      undefined,
      true
    );

    expect(result).toBeDefined();
    expect(result.width).toBe(1920);
    expect(result.height).toBe(1440);
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.rawBlob).toBeInstanceOf(Blob);

    // Both processed canvas and raw canvas should have been flipped horizontally
    expect(translateSpy).toHaveBeenCalledWith(1920, 0);
    expect(scaleSpy).toHaveBeenCalledWith(-1, 1);
    expect(saveSpy).toHaveBeenCalledTimes(2);
    expect(restoreSpy).toHaveBeenCalledTimes(2);
  });

  it('invokes onFrameGrab callback at exact moment of frame grab', async () => {
    const onFrameGrab = vi.fn();

    await captureFrame(
      mockVideo,
      '4:3',
      CLASSIC_PRESET,
      onFrameGrab,
      undefined,
      undefined,
      false
    );

    expect(onFrameGrab).toHaveBeenCalledTimes(1);
  });
});
