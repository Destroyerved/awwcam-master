import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useViewfinderLayout } from './useViewfinderLayout';
import { useCameraStore } from '../stores/cameraStore';
import { useCaptureStore } from '../stores/captureStore';

function fakeVideo() {
  const video = document.createElement('video');
  const show = (width: number, height: number, event: string) => {
    Object.defineProperty(video, 'videoWidth', { value: width, configurable: true });
    Object.defineProperty(video, 'videoHeight', { value: height, configurable: true });
    video.dispatchEvent(new Event(event));
  };
  return { video, show };
}

const shape = (box?: { width: number; height: number } | null) => box!.width / box!.height;

describe('useViewfinderLayout', () => {
  beforeEach(() => {
    window.innerWidth = 390;
    window.innerHeight = 844;
    // The camera track says it is sideways, as phones do while the picture is upright
    useCameraStore.setState({ trackResolution: { width: 1920, height: 1080 } });
    useCaptureStore.setState({ aspectRatio: '3:4' });
  });

  it('follows the real picture size once the first frame arrives', () => {
    const { video, show } = fakeVideo();
    const { result } = renderHook(() => useViewfinderLayout(video));

    act(() => show(1080, 1920, 'loadedmetadata'));
    expect(result.current!.frame).toMatchObject({ width: 390, height: 520 });
    expect(shape(result.current!.feed)).toBeCloseTo(1080 / 1920, 2);
  });

  it('follows the phone being turned', () => {
    const { video, show } = fakeVideo();
    const { result } = renderHook(() => useViewfinderLayout(video));
    act(() => show(1080, 1920, 'loadedmetadata'));

    act(() => {
      window.innerWidth = 844;
      window.innerHeight = 390;
      window.dispatchEvent(new Event('resize'));
      show(1920, 1080, 'resize');
    });
    expect(result.current!.frame!.height).toBe(390);
    expect(shape(result.current!.frame)).toBeCloseTo(3 / 4, 1);
  });

  it('changes the frame as soon as another format is picked', () => {
    const { video, show } = fakeVideo();
    const { result } = renderHook(() => useViewfinderLayout(video));
    act(() => show(1080, 1920, 'loadedmetadata'));

    act(() => useCaptureStore.getState().setAspectRatio('1:1'));
    expect(result.current!.frame).toMatchObject({ width: 390, height: 390 });
  });
});
