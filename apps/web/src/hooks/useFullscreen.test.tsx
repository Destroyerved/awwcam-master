import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFullscreen } from './useFullscreen';

describe('useFullscreen', () => {
  beforeEach(() => {
    Object.defineProperty(document, 'fullscreenEnabled', {
      writable: true,
      configurable: true,
      value: true,
    });
    Object.defineProperty(document, 'fullscreenElement', {
      writable: true,
      configurable: true,
      value: null,
    });
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with isFullscreen: false when no fullscreenElement', () => {
    const { result } = renderHook(() => useFullscreen());
    expect(result.current.isFullscreen).toBe(false);
    expect(result.current.isSupported).toBe(true);
  });

  it('requests fullscreen on enterFullscreen', async () => {
    const { result } = renderHook(() => useFullscreen());

    await act(async () => {
      await result.current.enterFullscreen();
    });

    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('exits fullscreen on exitFullscreen', async () => {
    Object.defineProperty(document, 'fullscreenElement', {
      writable: true,
      configurable: true,
      value: document.documentElement,
    });

    const { result } = renderHook(() => useFullscreen());

    await act(async () => {
      await result.current.exitFullscreen();
    });

    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('toggles fullscreen state on toggleFullscreen', async () => {
    const { result } = renderHook(() => useFullscreen());

    await act(async () => {
      await result.current.toggleFullscreen();
    });
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);

    // Simulate entering fullscreen
    Object.defineProperty(document, 'fullscreenElement', {
      writable: true,
      configurable: true,
      value: document.documentElement,
    });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    expect(result.current.isFullscreen).toBe(true);

    // Toggle again to exit
    await act(async () => {
      await result.current.toggleFullscreen();
    });
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
  });
});
