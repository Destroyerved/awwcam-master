import { describe, it, expect, vi } from 'vitest';
import { applyCameraZoom, formatZoom, getZoomPresets, setTorch, zoomFromPinch } from './zoom';
import { zoomCropRect } from '../capture/capturePipeline';

describe('zoom presets and labels', () => {
  it('offers 1×/2×/5× for digital zoom and adds 0.5 only when the hardware zooms out', () => {
    expect(getZoomPresets({ min: 1, max: 5 })).toEqual([1, 2, 5]);
    expect(getZoomPresets({ min: 0.6, max: 10 })).toEqual([0.6, 1, 2, 5]);
    expect(getZoomPresets({ min: 1, max: 3.5 })).toEqual([1, 2, 3]);
    expect(getZoomPresets({ min: 1, max: 1.5 })).toEqual([1]);
  });

  it('formats zoom like a camera app', () => {
    expect(formatZoom(1)).toBe('1×');
    expect(formatZoom(2.44)).toBe('2.4×');
    expect(formatZoom(0.6)).toBe('0.6');
  });

  it('scales zoom with the pinch and clamps it to the range', () => {
    expect(zoomFromPinch(1, 100, 200, { min: 1, max: 5 })).toBe(2);
    expect(zoomFromPinch(2, 100, 50, { min: 1, max: 5 })).toBe(1);
    expect(zoomFromPinch(4, 100, 300, { min: 1, max: 5 })).toBe(5);
  });
});

describe('applyCameraZoom', () => {
  it('uses the camera hardware zoom when available and keeps the renderer unzoomed', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    const renderer = { setDigitalZoom: vi.fn() };
    const digital = await applyCameraZoom(
      { applyConstraints } as unknown as MediaStreamTrack,
      { zoom: { min: 1, max: 8, step: 0.1 }, torch: false },
      3,
      renderer
    );

    expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 3 }] });
    expect(renderer.setDigitalZoom).toHaveBeenCalledWith(1);
    expect(digital).toBe(1);
  });

  it('falls back to digital zoom without hardware support or when the camera rejects it', async () => {
    const renderer = { setDigitalZoom: vi.fn() };
    expect(await applyCameraZoom(undefined, { zoom: null, torch: false }, 2.5, renderer)).toBe(2.5);

    const applyConstraints = vi.fn().mockRejectedValue(new Error('OverconstrainedError'));
    const digital = await applyCameraZoom(
      { applyConstraints } as unknown as MediaStreamTrack,
      { zoom: { min: 1, max: 4, step: 0.1 }, torch: false },
      2,
      renderer
    );
    expect(digital).toBe(2);
    expect(renderer.setDigitalZoom).toHaveBeenLastCalledWith(2);
  });

  it('switches the torch through track constraints and reports failure', async () => {
    const applyConstraints = vi.fn().mockResolvedValue(undefined);
    expect(await setTorch({ applyConstraints } as unknown as MediaStreamTrack, true)).toBe(true);
    expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] });
    expect(await setTorch(undefined, true)).toBe(false);
  });
});

describe('zoomCropRect', () => {
  it('maps a crop of the zoomed render back onto the unzoomed frame', () => {
    expect(zoomCropRect({ sx: 0, sy: 0, sw: 1000, sh: 800 }, 1000, 800, 2)).toEqual({
      sx: 250,
      sy: 200,
      sw: 500,
      sh: 400,
    });
    const crop = { sx: 10, sy: 20, sw: 30, sh: 40 };
    expect(zoomCropRect(crop, 100, 100, 1)).toBe(crop);
  });
});
