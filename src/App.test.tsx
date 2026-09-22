import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

  it('renders minimal top HUD controls, photo mode trigger, and primary image controls in camera screen', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    expect(screen.getByTestId('toggle-ratio-btn')).toBeInTheDocument();
    expect(screen.getByTestId('top-timer-btn')).toBeInTheDocument();
    expect(screen.getByTestId('back-to-world-btn')).toBeInTheDocument();
    expect(screen.getByTestId('photo-mode-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('primary-image-controls')).toBeInTheDocument();
    expect(screen.getByTestId('camera-state-summary')).toBeInTheDocument();
  });

  it('opens and closes dedicated Photo Mode sidebar via PhotoModeTrigger', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('photo-mode-trigger')).toBeInTheDocument();
    });

    // Click PHOTO MODE trigger
    fireEvent.click(screen.getByTestId('photo-mode-trigger'));

    expect(screen.getByTestId('photo-mode-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('photo-mode-list')).toBeInTheDocument();

    // Select CRT mode
    const crtCard = screen.getByTestId('photo-mode-card-crt');
    fireEvent.click(crtCard);

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();

    // Close sidebar
    const closeBtn = screen.getByTestId('close-photo-mode-sidebar-btn');
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('photo-mode-sidebar')).not.toBeInTheDocument();
  });

  it('switches between LOOK, PALETTE, and TONE in primary image controls', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('primary-image-controls')).toBeInTheDocument();
    });

    // LOOK is active by default
    expect(screen.getByTestId('look-section-container')).toBeInTheDocument();

    // Switch to PALETTE
    fireEvent.click(screen.getByTestId('tab-palette-btn'));
    expect(screen.getByTestId('palette-section-container')).toBeInTheDocument();

    // Switch to TONE
    fireEvent.click(screen.getByTestId('tab-tone-btn'));
    expect(screen.getByTestId('tone-section-container')).toBeInTheDocument();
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
