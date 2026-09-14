import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import App from '../../App';
import { useCameraStore } from '../../stores/cameraStore';
import { useUIStore } from '../../stores/uiStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useGalleryStore } from '../../stores/galleryStore';
import { photoRepository } from '../../storage/photoRepository';

import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

// Mock WebGL2 context
class MockWebGL2RenderingContext {}
(window as unknown as { WebGL2RenderingContext: typeof MockWebGL2RenderingContext }).WebGL2RenderingContext = MockWebGL2RenderingContext;

const createMockStream = () => {
  const track = {
    kind: 'video',
    stop: vi.fn(),
    applyConstraints: vi.fn().mockResolvedValue(undefined),
    getSettings: () => ({ width: 1920, height: 1080, facingMode: 'environment' }),
  } as unknown as MediaStreamTrack;

  return {
    getVideoTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
};

describe('Responsive Layout & Breakpoints System', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useUIStore.setState({ currentScreen: 'camera' });
    useGalleryStore.getState().clearGallery();
    useCameraStore.getState().reset();

    useCaptureStore.setState({
      aspectRatio: '4:3',
      timerMode: 0,
      flowState: 'idle',
      lastCapturedResult: null,
    });

    useFilterStore.setState({
      activeFilterId: 'normal',
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      writable: true,
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(createMockStream()),
        enumerateDevices: vi.fn().mockResolvedValue([
          { deviceId: 'mock-1', kind: 'videoinput', label: 'Back Camera' },
          { deviceId: 'mock-2', kind: 'videoinput', label: 'Front Camera' },
        ]),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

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

    vi.spyOn(photoRepository, 'getAllPhotos').mockResolvedValue([]);
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const setViewport = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height });
    window.dispatchEvent(new Event('resize'));
  };

  it('1. Small Mobile (375px x 667px): renders full-bleed with all thumb-reachable controls', async () => {
    setViewport(375, 667);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    expect(screen.getByRole('main')).toHaveClass('h-dvh-screen');
    expect(screen.getByTestId('shutter-button')).toBeInTheDocument();
    expect(screen.getByTestId('filter-strip')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-ratio-btn')).toBeInTheDocument();
    expect(screen.getByTestId('overflow-menu-btn')).toBeInTheDocument();

    // Open overflow menu to access adjust/timer/sound buttons
    fireEvent.click(screen.getByTestId('overflow-menu-btn'));
    expect(screen.getByTestId('toggle-adjustments-btn')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-timer-btn')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-sound-btn')).toBeInTheDocument();
  });

  it('2. Large Mobile (430px x 932px): renders spacious mobile composition', async () => {
    setViewport(430, 932);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('shutter-button')).toBeInTheDocument();
    });

    expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
  });

  it('3. Tablet Portrait (768px x 1024px): renders middle-ground instrument layout', async () => {
    setViewport(768, 1024);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    expect(screen.getByTestId('filter-strip')).toBeInTheDocument();
    expect(screen.getByTestId('shutter-button')).toBeInTheDocument();
  });

  it('4. Tablet Landscape (1024px x 768px) & Laptop (1440px x 900px): renders full-bleed camera console', async () => {
    setViewport(1440, 900);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    const viewportContainer = screen.getByTestId('camera-view-container').parentElement;
    expect(viewportContainer).toHaveClass('w-full');
    expect(viewportContainer).toHaveClass('h-full');
    expect(viewportContainer).not.toHaveClass('lg:max-w-5xl');
  });

  it('5. Large Desktop (1920px+ x 1080px): renders precision full-bleed darkroom workstation', async () => {
    setViewport(1920, 1080);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    const viewportContainer = screen.getByTestId('camera-view-container').parentElement;
    expect(viewportContainer).toHaveClass('w-full');
    expect(viewportContainer).toHaveClass('h-full');
    expect(viewportContainer).not.toHaveClass('desktop-viewfinder-frame');
  });

  it('6. Touch Target Minimums: all primary HUD and action buttons meet minimum touch area requirements', async () => {
    setViewport(375, 667);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    const galleryBtn = screen.getByTestId('toggle-gallery-btn');
    const ratioBtn = screen.getByTestId('toggle-ratio-btn');
    const overflowBtn = screen.getByTestId('overflow-menu-btn');
    const shutterBtn = screen.getByTestId('shutter-button');

    expect(galleryBtn).toHaveClass('min-h-[44px]');
    expect(ratioBtn).toHaveClass('min-h-[44px]');
    expect(overflowBtn).toHaveClass('min-h-[44px]');
    expect(shutterBtn).toHaveClass('w-20');
    expect(shutterBtn).toHaveClass('h-20');

    // Open overflow to check inner button sizes
    fireEvent.click(overflowBtn);
    const adjustBtn = screen.getByTestId('toggle-adjustments-btn');
    const timerBtn = screen.getByTestId('toggle-timer-btn');
    const soundBtn = screen.getByTestId('toggle-sound-btn');

    expect(adjustBtn).toHaveClass('min-h-[44px]');
    expect(timerBtn).toHaveClass('min-h-[44px]');
    expect(soundBtn).toHaveClass('min-h-[44px]');
  });

  it('7. Non-Hover Affordance Parity: all HUD buttons and actions are directly clickable/touchable without hover state', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('overflow-menu-btn')).toBeInTheDocument();
    });

    // Open overflow menu first
    fireEvent.click(screen.getByTestId('overflow-menu-btn'));

    // Toggle adjustments panel directly
    fireEvent.click(screen.getByTestId('toggle-adjustments-btn'));
    expect(screen.getByTestId('adjustments-container')).toBeInTheDocument();

    // Close adjustments panel
    fireEvent.click(screen.getByTestId('close-adjustments-btn'));
    expect(screen.queryByTestId('adjustments-container')).not.toBeInTheDocument();

    // Toggle aspect ratio directly
    fireEvent.click(screen.getByTestId('toggle-ratio-btn'));
    expect(screen.getByTestId('ratio-container')).toBeInTheDocument();

    // Open overflow menu again for timer
    fireEvent.click(screen.getByTestId('overflow-menu-btn'));

    // Toggle timer directly
    fireEvent.click(screen.getByTestId('toggle-timer-btn'));
    expect(screen.getByTestId('timer-container')).toBeInTheDocument();
  });

  it('8. Dynamic Viewport Orientation Change: updates dimensions without page reload', async () => {
    setViewport(390, 844); // Portrait
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    // Simulate orientation change to Landscape
    act(() => {
      setViewport(844, 390);
      window.dispatchEvent(new Event('orientationchange'));
    });

    expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
  });

  it('9. Desktop 1366x768 & 2560x1440: renders true full-screen camera without letterboxing margins', async () => {
    // 1366x768 (Standard Laptop/Desktop)
    setViewport(1366, 768);
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    let cameraContainer = screen.getByTestId('camera-view-container');
    expect(cameraContainer).toHaveClass('w-full');
    expect(cameraContainer).toHaveClass('h-full');
    expect(screen.getByTestId('camera-canvas')).toHaveClass('object-cover');
    unmount();

    // 2560x1440 (QHD High-Res Desktop)
    setViewport(2560, 1440);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    cameraContainer = screen.getByTestId('camera-view-container');
    expect(cameraContainer).toHaveClass('w-full');
    expect(cameraContainer).toHaveClass('h-full');
  });

  it('10. Ultrawide 3440x1440: fills the entire viewport without artificial centered black frames', async () => {
    setViewport(3440, 1440);
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    const cameraContainer = screen.getByTestId('camera-view-container');
    expect(cameraContainer).toHaveClass('w-full');
    expect(cameraContainer).toHaveClass('h-full');
    expect(screen.getByTestId('camera-canvas')).toHaveStyle({ objectFit: 'cover' });
  });

  it('11. Browser Zoom Scaling: handles DPR at 100%, 125%, 150%, and 200%', async () => {
    const dprLevels = [1.0, 1.25, 1.5, 2.0];

    for (const dpr of dprLevels) {
      Object.defineProperty(window, 'devicePixelRatio', {
        writable: true,
        configurable: true,
        value: dpr,
      });

      setViewport(1920, 1080);
      const { unmount } = render(<App />);

      await waitFor(() => {
        expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
      });

      expect(screen.getByTestId('camera-canvas')).toBeInTheDocument();
      unmount();
    }
  });

  it('12. Fullscreen API Toggle: triggers Fullscreen mode via top bar and overflow dropdown', async () => {
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-fullscreen-btn')).toBeInTheDocument();
    });

    // 1. Click top-bar fullscreen button
    fireEvent.click(screen.getByTestId('toggle-fullscreen-btn'));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);

    // 2. Open overflow and click overflow fullscreen button
    fireEvent.click(screen.getByTestId('overflow-menu-btn'));
    expect(screen.getByTestId('overflow-fullscreen-btn')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('overflow-fullscreen-btn'));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(2);
  });
});
