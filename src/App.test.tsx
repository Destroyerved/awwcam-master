import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import App from './App';
import { useUIStore } from './stores/uiStore';
import { useGalleryStore } from './stores/galleryStore';
import { useCameraStore } from './stores/cameraStore';
import { useFilterStore } from './stores/filterStore';
import { photoRepository } from './storage/photoRepository';
import { preferencesRepository } from './storage/preferencesRepository';

describe('App Component', () => {
  beforeEach(async () => {
    useUIStore.getState().resetUI();
    useGalleryStore.getState().clearGallery();
    useCameraStore.getState().reset();
    useFilterStore.getState().resetFilter();
    await preferencesRepository.clearPreferences();

    const mockTrack = {
      stop: vi.fn(),
      readyState: 'live',
      getSettings: () => ({ deviceId: 'cam-1', facingMode: 'user' }),
    } as unknown as MediaStreamTrack;

    const mockStream = {
      getTracks: () => [mockTrack],
      getVideoTracks: () => [mockTrack],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      writable: true,
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
        enumerateDevices: vi.fn().mockResolvedValue([]),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    vi.spyOn(photoRepository, 'getAllPhotos').mockResolvedValue([]);
    vi.spyOn(photoRepository, 'getAllPhotoMetadata').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders LandingView camera collection first and transitions to camera on USE CAMERA', async () => {
    render(<App />);

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();

    // Skip awakening intro
    const skipBtn = screen.getByTestId('awakening-skip-btn');
    fireEvent.click(skipBtn);

    // Enter camera via USE CAMERA
    const enterBtn = screen.getByTestId('hero-enter-camera-btn');
    fireEvent.click(enterBtn);

    // Transitions to camera
    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });
  });

  it('renders minimal top HUD controls and camera rail in camera screen', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    expect(screen.getByTestId('toggle-ratio-btn')).toBeInTheDocument();
    expect(screen.getByTestId('top-timer-btn')).toBeInTheDocument();
    expect(screen.getByTestId('back-to-world-btn')).toBeInTheDocument();
    expect(screen.getByTestId('camera-selector-rail')).toBeInTheDocument();
  });

  it('switches cameras dynamically using the Camera Selector rail', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-selector-rail')).toBeInTheDocument();
    });

    // Switch to CRT camera via rail
    const crtBtn = screen.getByTestId('camera-select-btn-cam-crt');
    act(() => {
      fireEvent.click(crtBtn);
    });

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // Switch to NOIR look via rail
    const noirBtn = screen.getByTestId('camera-select-btn-cam-noir');
    act(() => {
      fireEvent.click(noirBtn);
    });

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');
  });

  it('opens and closes the contextual Camera Settings Sheet', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('open-camera-settings-btn')).toBeInTheDocument();
    });

    // Click SETTINGS →
    fireEvent.click(screen.getByTestId('open-camera-settings-btn'));

    expect(screen.getByTestId('camera-settings-sheet')).toBeInTheDocument();

    // Close settings
    const closeBtn = screen.getByTestId('close-settings-sheet-btn');
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('camera-settings-sheet')).not.toBeInTheDocument();
  });

  it('toggles GalleryView when GALLERY button is clicked and returns on CAMERA click', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    // Click GALLERY button in top HUD
    const galleryBtn = screen.getByTestId('toggle-gallery-btn');
    fireEvent.click(galleryBtn);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-view')).toBeInTheDocument();
    });

    // Click ← CAMERA in header to return
    const backBtn = screen.getByTestId('gallery-camera-btn');
    fireEvent.click(backBtn);

    expect(screen.queryByTestId('gallery-view')).not.toBeInTheDocument();
  });

  it('returns to landing cabinet when clicking back button (← CAMERAS)', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('back-to-world-btn')).toBeInTheDocument();
    });

    // Click back button
    fireEvent.click(screen.getByTestId('back-to-world-btn'));

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();
  });

  it('returns to landing cabinet when pressing Escape in camera view', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();
  });
});
