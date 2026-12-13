import { describe, it, expect, vi } from 'vitest';
import { canTapToFocus, focusAt, formatExposure, screenToCameraPoint } from './focus';

describe('screenToCameraPoint', () => {
  // A 1080x1920 portrait feed shown on a 360x780 screen: scaled to 438.75 wide, sides cut off
  const viewport = { width: 360, height: 780 };
  const video = { width: 1080, height: 1920 };

  it('maps the screen center to the picture center', () => {
    expect(screenToCameraPoint({ x: 180, y: 390 }, viewport, video)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('accounts for the part of the picture cut off at the screen edges', () => {
    const point = screenToCameraPoint({ x: 0, y: 0 }, viewport, video);
    expect(point.x).toBeCloseTo((438.75 - 360) / 2 / 438.75, 4);
    expect(point.y).toBe(0);
  });

  it('accounts for digital zoom and the selfie mirror', () => {
    const zoomed = screenToCameraPoint({ x: 180, y: 0 }, viewport, video, { digitalZoom: 2 });
    expect(zoomed.y).toBeCloseTo(0.25, 4);
    const mirrored = screenToCameraPoint({ x: 0, y: 390 }, viewport, video, { mirrored: true });
    expect(mirrored.x).toBeGreaterThan(0.5);
  });
});

describe('focusAt', () => {
  const caps = { zoom: null, torch: false, focusModes: ['manual', 'single-shot', 'continuous'], pointsOfInterest: true };

  it('keeps continuous autofocus and focuses around the tapped point', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const ok = await focusAt({ applyConstraints } as unknown as MediaStreamTrack, caps, { x: 0.2, y: 0.7 });
    expect(ok).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({
      advanced: [{ pointsOfInterest: [{ x: 0.2, y: 0.7 }], focusMode: 'continuous' }],
    });
  });

  it('does nothing on cameras without focus points (iPhone, desktop webcams)', async () => {
    const applyConstraints = vi.fn();
    expect(canTapToFocus({ zoom: null, torch: false })).toBe(false);
    expect(await focusAt({ applyConstraints } as unknown as MediaStreamTrack, { zoom: null, torch: false }, { x: 0, y: 0 })).toBe(false);
    expect(applyConstraints).not.toHaveBeenCalled();
  });

  it('formats exposure like a camera app', () => {
    expect(formatExposure(0)).toBe('0');
    expect(formatExposure(0.6667)).toBe('+0.7');
    expect(formatExposure(-1.3333)).toBe('−1.3');
  });
});
