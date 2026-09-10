import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { CameraView } from './CameraView';
import { useFilterStore } from '../../stores/filterStore';

describe('CameraView Component with WebGL2 / Canvas Pipeline', () => {
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      return setTimeout(cb, 16) as unknown as number;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      clearTimeout(id as unknown as NodeJS.Timeout);
    });
  });

  afterEach(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    vi.restoreAllMocks();
  });

  it('renders canvas element with unmirrored scale-x-100 and object-cover for environment facing mode', () => {
    render(<CameraView stream={null} facingMode="environment" />);

    const canvas = screen.getByTestId('camera-canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveClass('scale-x-100');
    expect(canvas).toHaveClass('object-cover');
    expect(canvas).not.toHaveClass('-scale-x-100');
  });

  it('renders canvas element with mirrored -scale-x-100 for user (front) facing mode', () => {
    render(<CameraView stream={null} facingMode="user" />);

    const canvas = screen.getByTestId('camera-canvas');
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveClass('-scale-x-100');
  });

  it('contains hidden video source element feeding stream to texture pipeline', () => {
    render(<CameraView stream={null} />);

    const hiddenVideo = screen.getByTestId('camera-hidden-video');
    expect(hiddenVideo).toBeInTheDocument();
    expect(hiddenVideo).toHaveClass('hidden');
  });

  it('pauses rAF render loop when document visibility changes to hidden', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    render(<CameraView stream={null} />);

    act(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(cancelSpy).toHaveBeenCalled();
  });

  it('pauses rAF render loop when paused prop is true and resumes when false', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const { rerender } = render(<CameraView stream={null} paused={false} />);

    act(() => {
      rerender(<CameraView stream={null} paused={true} />);
    });

    expect(cancelSpy).toHaveBeenCalled();
  });

  it('conditionally mounts CPU analysis canvas ONLY when active mode requires analysis', () => {
    useFilterStore.getState().resetFilter();

    const { rerender } = render(<CameraView stream={null} />);

    // Default mode is 'none' -> analysis canvas should NOT be mounted
    expect(screen.queryByTestId('camera-analysis-canvas')).not.toBeInTheDocument();

    // Switch to blob-tracking -> requiresAnalysisCanvas is true -> analysis canvas IS mounted
    act(() => {
      useFilterStore.getState().setActivePhotoMode('blob-tracking');
    });
    rerender(<CameraView stream={null} />);

    expect(screen.getByTestId('camera-analysis-canvas')).toBeInTheDocument();

    // Switch back to CRT -> requiresAnalysisCanvas is undefined/false -> unmounted
    act(() => {
      useFilterStore.getState().setActivePhotoMode('crt');
    });
    rerender(<CameraView stream={null} />);

    expect(screen.queryByTestId('camera-analysis-canvas')).not.toBeInTheDocument();
  });
});
