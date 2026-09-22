import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { LandingView } from './LandingView';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';
import { CAMERA_REGISTRY } from '../common/cameraRegistry';

describe('LandingView & Camera Cabinet System', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUIStore.getState().resetUI();
    useFilterStore.setState({ activePhotoModeId: 'none', activeFilterId: 'classic' });
    vi.restoreAllMocks();

    // Mock scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const advanceTimers = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it('1. Camera Cabinet Layout: renders header, selected camera display, and camera rail', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();
    expect(screen.getByText('AWWCAM')).toBeInTheDocument();
    expect(screen.getByTestId('landing-gallery-btn')).toBeInTheDocument();
    expect(screen.getByTestId('landing-camera-btn')).toBeInTheDocument();
    expect(screen.getByTestId('hero-enter-camera-btn')).toBeInTheDocument();

    // Rail contains all cameras
    CAMERA_REGISTRY.forEach((cam) => {
      expect(screen.getByTestId(`cam-${cam.id}`)).toBeInTheDocument();
    });
  });

  it('2. Camera Selection: clicking a camera updates preview and description', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    // Select CRT camera on the rail
    const crtRailBtn = screen.getByTestId('cam-cam-crt');
    fireEvent.click(crtRailBtn);

    // Large preview updates to CRT
    expect(screen.getByTestId('camera-visual-cam-crt')).toBeInTheDocument();
    expect(screen.getByTestId('selected-camera-title')).toHaveTextContent('CRT');
    expect(screen.getByTestId('selected-camera-category')).toHaveTextContent('ANALOG DISPLAY');

    // Select 1-BIT camera on the rail
    const oneBitBtn = screen.getByTestId('cam-cam-1bit');
    fireEvent.click(oneBitBtn);

    expect(screen.getByTestId('camera-visual-cam-1bit')).toBeInTheDocument();
    expect(screen.getByTestId('selected-camera-title')).toHaveTextContent('1-BIT');
  });

  it('3. Launching Camera: sets up filter/mode store and triggers onEnterCamera', () => {
    const onEnterCameraMock = vi.fn();
    render(<LandingView onEnterCamera={onEnterCameraMock} />);

    // Select Night Vision
    const nvgBtn = screen.getByTestId('cam-cam-night-vision');
    fireEvent.click(nvgBtn);

    // Click USE CAMERA →
    const enterBtn = screen.getByTestId('hero-enter-camera-btn');
    fireEvent.click(enterBtn);

    advanceTimers(400);

    expect(useFilterStore.getState().activePhotoModeId).toBe('night-vision');
    expect(onEnterCameraMock).toHaveBeenCalled();
  });

  it('4. Keyboard Navigation: Left/Right arrows navigate rail, Enter launches camera', () => {
    const onEnterCameraMock = vi.fn();
    render(<LandingView onEnterCamera={onEnterCameraMock} />);

    // Press ArrowRight to move to next camera
    fireEvent.keyDown(window, { key: 'ArrowRight' });

    // Press Enter to use camera
    fireEvent.keyDown(window, { key: 'Enter' });
    advanceTimers(400);

    expect(onEnterCameraMock).toHaveBeenCalled();
  });

  it('5. Gallery Navigation: clicking GALLERY in header switches screen to camera and opens gallery panel', () => {
    render(<LandingView onEnterCamera={vi.fn()} />);

    const galleryBtn = screen.getByTestId('landing-gallery-btn');
    fireEvent.click(galleryBtn);

    expect(useUIStore.getState().currentScreen).toBe('camera');
    expect(useUIStore.getState().activePanel).toBe('gallery');
  });
});
