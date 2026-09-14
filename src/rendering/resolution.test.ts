import { describe, it, expect, afterEach } from 'vitest';
import {
  calculateCappedDimensions,
  calculateScaledDimensions,
  calculatePreviewDimensions,
  computeCropCoverScale,
  getClampedDevicePixelRatio,
  getTrackDimensions,
  DEFAULT_MAX_EDGE,
} from './resolution';

describe('calculateCappedDimensions', () => {
  it('returns 0x0 for non-positive dimensions', () => {
    expect(calculateCappedDimensions(0, 0)).toEqual({ width: 0, height: 0 });
    expect(calculateCappedDimensions(-100, 100)).toEqual({ width: 0, height: 0 });
    expect(calculateCappedDimensions(1920, 0)).toEqual({ width: 0, height: 0 });
  });

  it('keeps 1080p and 1440p dimensions unscaled under the new 2560px default cap', () => {
    // 1080p landscape
    expect(calculateCappedDimensions(1920, 1080)).toEqual({ width: 1920, height: 1080 });
    // 1080p portrait
    expect(calculateCappedDimensions(1080, 1920)).toEqual({ width: 1080, height: 1920 });
    // 1440p (QHD)
    expect(calculateCappedDimensions(2560, 1440)).toEqual({ width: 2560, height: 1440 });
  });

  it('caps 4K (3840x2160) to 2560x1440 with 2560px default maxEdge', () => {
    const result = calculateCappedDimensions(3840, 2160);
    expect(result.width).toBe(2560);
    expect(result.height).toBe(1440);
  });

  it('supports explicit custom maxEdge overrides', () => {
    // Custom 1280px cap
    expect(calculateCappedDimensions(1920, 1080, 1280)).toEqual({ width: 1280, height: 720 });
    // Custom 4096px cap
    expect(calculateCappedDimensions(3840, 2160, 4096)).toEqual({ width: 3840, height: 2160 });
  });

  it('caps square 3000x3000 to 2560x2560 with default maxEdge', () => {
    const result = calculateCappedDimensions(3000, 3000);
    expect(result.width).toBe(DEFAULT_MAX_EDGE);
    expect(result.height).toBe(DEFAULT_MAX_EDGE);
  });
});

describe('getClampedDevicePixelRatio', () => {
  const originalDpr = window.devicePixelRatio;

  afterEach(() => {
    Object.defineProperty(window, 'devicePixelRatio', {
      value: originalDpr,
      configurable: true,
      writable: true,
    });
  });

  it('returns 1.0 for 1x standard display', () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 1.0, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(1.0);
  });

  it('returns 2.0 for 2x Retina display', () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 2.0, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(2.0);
  });

  it('clamps 3x and 4x super-dense mobile screens to max 2.0 to prevent fillrate exhaustion', () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 3.0, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(2.0);

    Object.defineProperty(window, 'devicePixelRatio', { value: 4.0, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(2.0);
  });

  it('handles invalid or fractional DPRs safely (minimum 1.0)', () => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 0, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(1.0);

    Object.defineProperty(window, 'devicePixelRatio', { value: 1.5, configurable: true });
    expect(getClampedDevicePixelRatio()).toBe(1.5);
  });
});

describe('calculateScaledDimensions', () => {
  it('returns zeros for non-positive inputs', () => {
    expect(calculateScaledDimensions(0, 0)).toEqual({
      logicalWidth: 0,
      logicalHeight: 0,
      physicalWidth: 0,
      physicalHeight: 0,
      dpr: 1.0,
    });
  });

  it('calculates physical pixel buffer dimensions with 2x DPR scaling', () => {
    // 1280x720 at 2x DPR -> logical 1280x720, physical 2560x1440
    const scaled = calculateScaledDimensions(1280, 720, 2.0);
    expect(scaled.logicalWidth).toBe(1280);
    expect(scaled.logicalHeight).toBe(720);
    expect(scaled.physicalWidth).toBe(2560);
    expect(scaled.physicalHeight).toBe(1440);
    expect(scaled.dpr).toBe(2.0);
  });

  it('clamps DPR to 2.0 max even if 3.0 is provided', () => {
    const scaled = calculateScaledDimensions(1000, 500, 3.0);
    expect(scaled.dpr).toBe(2.0);
    expect(scaled.logicalWidth).toBe(1000);
    expect(scaled.logicalHeight).toBe(500);
    expect(scaled.physicalWidth).toBe(2000);
    expect(scaled.physicalHeight).toBe(1000);
  });
});

describe('calculatePreviewDimensions', () => {
  it('returns zeros for non-positive viewport inputs', () => {
    expect(calculatePreviewDimensions(0, 0)).toEqual({
      logicalWidth: 0,
      logicalHeight: 0,
      physicalWidth: 0,
      physicalHeight: 0,
      dpr: 1.0,
    });
  });

  it('sizes preview drawing buffer directly from viewport CSS dimensions * effective DPR', () => {
    // 800x600 viewport at 2x DPR -> 1600x1200 physical buffer
    const dims = calculatePreviewDimensions(800, 600, 2.0);
    expect(dims.logicalWidth).toBe(800);
    expect(dims.logicalHeight).toBe(600);
    expect(dims.physicalWidth).toBe(1600);
    expect(dims.physicalHeight).toBe(1200);
    expect(dims.dpr).toBe(2.0);
  });

  it('caps 4K viewport on 2x DPR screen to maxEdge 2560px preventing GPU out-of-memory', () => {
    // 2560x1440 viewport at 2x DPR -> 5120x2880 raw -> capped to 2560x1440
    const dims = calculatePreviewDimensions(2560, 1440, 2.0);
    expect(dims.physicalWidth).toBe(2560);
    expect(dims.physicalHeight).toBe(1440);
  });

  it('clamps 3x mobile DPR to 2x for preview rendering', () => {
    const dims = calculatePreviewDimensions(390, 844, 3.0);
    expect(dims.dpr).toBe(2.0);
    expect(dims.physicalWidth).toBe(780);
    expect(dims.physicalHeight).toBe(1688);
  });
});

describe('computeCropCoverScale', () => {
  it('returns unit scale for matching aspect ratios', () => {
    const scale = computeCropCoverScale(1920, 1080, 1920, 1080);
    expect(scale).toEqual({ scaleX: 1.0, scaleY: 1.0, offsetX: 0.0, offsetY: 0.0 });
  });

  it('crops width when viewport is narrower/taller than source (e.g. mobile portrait with 16:9 feed)', () => {
    // Viewport 9:16 (0.5625), Feed 16:9 (1.7778)
    const scale = computeCropCoverScale(1920, 1080, 1080, 1920);
    // targetAR / srcAR = (1080/1920) / (1920/1080) = 0.5625 / 1.7778 = 0.3164
    expect(scale.scaleX).toBeCloseTo(0.3164, 3);
    expect(scale.scaleY).toBe(1.0);
    expect(scale.offsetX).toBe(0.0);
    expect(scale.offsetY).toBe(0.0);
  });

  it('crops height when viewport is wider than source (e.g. ultrawide screen with 4:3 feed)', () => {
    // Viewport 21:9 (2.333), Feed 4:3 (1.333)
    const scale = computeCropCoverScale(1440, 1080, 2520, 1080);
    expect(scale.scaleX).toBe(1.0);
    expect(scale.scaleY).toBeCloseTo(1.3333 / 2.3333, 3);
    expect(scale.offsetX).toBe(0.0);
    expect(scale.offsetY).toBe(0.0);
  });
});

describe('getTrackDimensions', () => {
  it('extracts width and height from valid MediaTrackSettings', () => {
    const trackSettings: MediaTrackSettings = {
      width: 1920,
      height: 1080,
      frameRate: 60,
    };
    expect(getTrackDimensions(trackSettings)).toEqual({ width: 1920, height: 1080 });
  });

  it('extracts width and height from HTMLVideoElement with videoWidth/videoHeight', () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'videoWidth', { value: 1280 });
    Object.defineProperty(video, 'videoHeight', { value: 720 });
    expect(getTrackDimensions(video)).toEqual({ width: 1280, height: 720 });
  });

  it('extracts width and height from HTMLVideoElement with srcObject stream track settings', () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'videoWidth', { value: 0 });
    Object.defineProperty(video, 'videoHeight', { value: 0 });

    const mockTrack = {
      getSettings: () => ({ width: 3840, height: 2160 }),
    };
    const mockStream = {
      getVideoTracks: () => [mockTrack],
    } as unknown as MediaStream;

    Object.defineProperty(video, 'srcObject', { value: mockStream });
    expect(getTrackDimensions(video)).toEqual({ width: 3840, height: 2160 });
  });

  it('falls back to default dimensions when settings are missing or invalid', () => {
    expect(getTrackDimensions(null, 1280, 720)).toEqual({ width: 1280, height: 720 });
    expect(getTrackDimensions({}, 1920, 1080)).toEqual({ width: 1920, height: 1080 });
  });
});
