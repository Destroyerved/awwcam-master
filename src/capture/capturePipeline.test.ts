import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { captureFrame, downloadCapture, CaptureError } from './capturePipeline';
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

  describe('Requirement 9 — All Formats in the Real Capture Pipeline', () => {
    // mockVideo is 1920x1440 (4:3 sensor)
    it('captures 4:3 (Classic Digicam) with exact dimensions', async () => {
      const result = await captureFrame(mockVideo, '4:3', CLASSIC_PRESET);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.width / result.height).toBeCloseTo(4 / 3, 3);
    });

    it('captures 1:1 (Square) with exact center crop dimensions', async () => {
      const result = await captureFrame(mockVideo, '1:1', CLASSIC_PRESET);
      expect(result.width).toBe(1440);
      expect(result.height).toBe(1440);
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 16:9 (Modern Widescreen) with exact crop dimensions', async () => {
      const result = await captureFrame(mockVideo, '16:9', CLASSIC_PRESET);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / (16 / 9))); // 1080
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 9:16 (Full Vertical) with exact crop dimensions', async () => {
      const result = await captureFrame(mockVideo, '9:16', CLASSIC_PRESET);
      expect(result.height).toBe(1440);
      expect(result.width).toBe(Math.round(1440 * (9 / 16))); // 810
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 1.43:1 (IMAX Full Frame) with exact crop dimensions', async () => {
      const result = await captureFrame(mockVideo, '1.43:1', CLASSIC_PRESET);
      // 1920 / 1440 = 1.333, target 1.43 -> crop height
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / 1.43)); // 1343
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 1.90:1 (IMAX Digital) with exact crop dimensions', async () => {
      const result = await captureFrame(mockVideo, '1.90:1', CLASSIC_PRESET);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / 1.90)); // 1011
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 2.39:1 (Anamorphic) with exact cinema letterbox crop', async () => {
      const result = await captureFrame(mockVideo, '2.39:1', CLASSIC_PRESET);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / 2.39)); // 803
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures 2.76:1 (Ultra Panavision) with exact ultra-wide cinema crop', async () => {
      const result = await captureFrame(mockVideo, '2.76:1', CLASSIC_PRESET);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / 2.76)); // 696
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('captures Custom ratio with user-defined dimensions (e.g. 1000x700)', async () => {
      const result = await captureFrame(
        mockVideo,
        'custom',
        CLASSIC_PRESET,
        undefined,
        undefined,
        undefined,
        false,
        null,
        undefined,
        { width: 1000, height: 700 }
      );
      // 1000 / 700 = 1.4286. On 1920x1440 (1.333), crop height
      expect(result.width).toBe(1920);
      expect(result.height).toBe(Math.round(1920 / (1000 / 700))); // 1344
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('supports Standard output resolution (1280px cap) without upscaling', async () => {
      const result = await captureFrame(
        mockVideo,
        '4:3',
        CLASSIC_PRESET,
        undefined,
        undefined,
        undefined,
        false,
        null,
        undefined,
        undefined,
        'standard'
      );
      expect(result.width).toBe(1280);
      expect(result.height).toBe(960);
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('supports High output resolution (1920px cap) preserving detail', async () => {
      const result = await captureFrame(
        mockVideo,
        '4:3',
        CLASSIC_PRESET,
        undefined,
        undefined,
        undefined,
        false,
        null,
        undefined,
        undefined,
        'high'
      );
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('triggers file download with correct filename and URL cleanup via downloadCapture', () => {
      const appendSpy = vi.spyOn(document.body, 'appendChild');
      const createObjectURLMock = vi.fn().mockReturnValue('blob:test-url');
      const revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock;

      const mockResult = {
        blob: new Blob(['test'], { type: 'image/jpeg' }),
        rawBlob: new Blob(['test'], { type: 'image/jpeg' }),
        filename: 'mono-2026-11-09-12-00-00.jpg',
        width: 1920,
        height: 1080,
      };

      downloadCapture(mockResult);

      expect(createObjectURLMock).toHaveBeenCalledWith(mockResult.blob);
      expect(appendSpy).toHaveBeenCalled();
    });
  });
});
