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

  it('renders Watch_Dogs TerminalLanding first when currentScreen is landing and transitions to camera', async () => {
    render(<App />);

    expect(screen.getByTestId('terminal-landing')).toBeInTheDocument();

    // Skip boot sequence
    const skipBtn = screen.getByTestId('terminal-skip-btn');
    fireEvent.click(skipBtn);

    // Proceed to camera
    const terminal = screen.getByTestId('terminal-landing');
    fireEvent.keyDown(terminal, { key: 'Enter' });

    // Transitions to camera
    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });
  });

  it('renders top HUD controls and camera view once connected when on camera screen', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    expect(screen.getByTestId('toggle-ratio-btn')).toBeInTheDocument();
    expect(screen.getByTestId('overflow-menu-btn')).toBeInTheDocument();

    // Open overflow menu to access adjust/timer/sound
    fireEvent.click(screen.getByTestId('overflow-menu-btn'));
    expect(screen.getByTestId('toggle-adjustments-btn')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-timer-btn')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-sound-btn')).toBeInTheDocument();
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

    // In gallery view, empty state is displayed with on-device disclosure
    await waitFor(() => {
      expect(screen.getByTestId('gallery-empty-state')).toBeInTheDocument();
    });
    expect(screen.getByTestId('storage-disclosure-badge')).toHaveTextContent(
      'ON-DEVICE STORAGE • ZERO CLOUD SYNC'
    );

    // Click ← CAMERA in header to return
    const backBtn = screen.getByTestId('gallery-camera-btn');
    fireEvent.click(backBtn);

    expect(screen.queryByTestId('gallery-view')).not.toBeInTheDocument();
  });

  it('handles rapid toggle interactions between camera and gallery without getting stuck', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    const galleryBtn = screen.getByTestId('toggle-gallery-btn');

    // Rapid double-click
    fireEvent.click(galleryBtn);
    fireEvent.click(galleryBtn);

    // Should cleanly toggle back to camera without stuck intermediate state
    expect(screen.queryByTestId('gallery-view')).not.toBeInTheDocument();

    // Click again to open
    fireEvent.click(galleryBtn);
    await waitFor(() => {
      expect(screen.getByTestId('gallery-view')).toBeInTheDocument();
    });
  });

  it('switches between LOOK, MODE, and TONE sections with mutual exclusivity', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('mode-look-btn')).toBeInTheDocument();
      expect(screen.getByTestId('mode-modes-btn')).toBeInTheDocument();
      expect(screen.getByTestId('mode-tone-btn')).toBeInTheDocument();
    });

    // Default LOOK is active
    expect(screen.getByTestId('filter-strip')).toBeInTheDocument();

    // Switch to MODE
    const modeBtn = screen.getByTestId('mode-modes-btn');
    fireEvent.click(modeBtn);

    expect(screen.getByTestId('photo-mode-panel')).toBeInTheDocument();
    expect(screen.queryByTestId('filter-strip')).not.toBeInTheDocument();

    // Switch to TONE
    const toneBtn = screen.getByTestId('mode-tone-btn');
    fireEvent.click(toneBtn);

    expect(screen.getByTestId('tone-control-strip')).toBeInTheDocument();
    expect(screen.queryByTestId('photo-mode-panel')).not.toBeInTheDocument();

    // Switch back to LOOK
    const lookBtn = screen.getByTestId('mode-look-btn');
    fireEvent.click(lookBtn);

    expect(screen.getByTestId('filter-strip')).toBeInTheDocument();
    expect(screen.queryByTestId('tone-control-strip')).not.toBeInTheDocument();
  });

  it('switches between LOOK, PALETTE, TONE, and MODE sections and preserves state non-destructively', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('mode-modes-btn')).toBeInTheDocument();
    });
    expect(screen.getByTestId('mode-modes-btn')).toHaveTextContent('MODE');

    // Set active filter and tint
    act(() => {
      useFilterStore.getState().setActiveFilterId('noir');
      useFilterStore.getState().setActiveTintId('sepia');
    });

    // Switch to MODE
    const modesBtn = screen.getByTestId('mode-modes-btn');
    act(() => {
      fireEvent.click(modesBtn);
    });

    expect(screen.getByTestId('photo-mode-panel')).toBeInTheDocument();
    expect(screen.getByTestId('photo-mode-carousel')).toBeInTheDocument();

    // Select CRT Photo Mode
    const crtCard = screen.getByTestId('photo-mode-card-crt');
    act(() => {
      fireEvent.click(crtCard);
    });

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(screen.getByTestId('photo-mode-controls')).toBeInTheDocument();
    expect(screen.getByTestId('crt-controls')).toBeInTheDocument();

    // Ensure underlying filter and tint state is NOT deleted
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');

    // Switch to LOOK tab -> shows filter strip while retaining CRT photo mode
    const lookBtn = screen.getByTestId('mode-look-btn');
    act(() => {
      fireEvent.click(lookBtn);
    });
    expect(screen.getByTestId('filter-strip')).toBeInTheDocument();

    // Switch back to MODE and select OFF (none)
    act(() => {
      fireEvent.click(modesBtn);
    });
    const noneCard = screen.getByTestId('photo-mode-card-none');
    act(() => {
      fireEvent.click(noneCard);
    });
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(screen.queryByTestId('photo-mode-controls')).not.toBeInTheDocument();
  });

  it('returns to terminal landing screen when clicking back-to-terminal button (>_)', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('back-to-terminal-btn')).toBeInTheDocument();
    });

    // Click back to terminal button
    fireEvent.click(screen.getByTestId('back-to-terminal-btn'));

    expect(screen.getByTestId('terminal-landing')).toBeInTheDocument();
  });

  it('returns to terminal landing screen when pressing Escape in camera view', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('camera-view-container')).toBeInTheDocument();
    });

    // Press Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByTestId('terminal-landing')).toBeInTheDocument();
  });

  it('displays MODE OPTS button when a photo mode is active and opens photo mode options panel', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('toggle-gallery-btn')).toBeInTheDocument();
    });

    // When mode is none, MODE OPTS button is not visible
    expect(screen.queryByTestId('toggle-mode-options-btn')).not.toBeInTheDocument();

    // Activate Night Vision photo mode
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('night-vision');
    });

    // MODE OPTS button should appear
    const modeOptsBtn = screen.getByTestId('toggle-mode-options-btn');
    expect(modeOptsBtn).toBeInTheDocument();
    expect(modeOptsBtn).toHaveTextContent('MODE OPTS');

    // Click MODE OPTS button to open panel
    fireEvent.click(modeOptsBtn);

    expect(screen.getByTestId('mode-options-container')).toBeInTheDocument();
    expect(screen.getByTestId('photo-mode-options-panel')).toBeInTheDocument();
    expect(screen.getByText('NIGHT VISION OPTIONS')).toBeInTheDocument();

    // Close panel
    const closeBtn = screen.getByTestId('close-photo-mode-options-btn');
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('mode-options-container')).not.toBeInTheDocument();
  });

  it('renders MODE · <NAME> HUD indicator pill when active and clicking it opens Photo Mode drawer', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('mode-look-btn')).toBeInTheDocument();
    });

    // When mode is none, indicator is not visible
    expect(screen.queryByTestId('active-mode-indicator')).not.toBeInTheDocument();

    // Set active mode to CRT
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('crt');
    });

    const indicator = screen.getByTestId('active-mode-indicator');
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveTextContent('MODE · CRT');

    // Click indicator pill -> opens MODE drawer
    fireEvent.click(indicator);
    expect(useUIStore.getState().activeCameraSection).toBe('mode');
    expect(screen.getByTestId('photo-mode-panel')).toBeInTheDocument();

    // Close drawer via close button -> switches back to look
    const closeDrawerBtn = screen.getByTestId('close-photo-mode-drawer-btn');
    fireEvent.click(closeDrawerBtn);
    expect(useUIStore.getState().activeCameraSection).toBe('look');
  });
});

