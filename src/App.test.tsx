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
    useUIStore.setState({ currentScreen: 'landing', skipLanding: false });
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
      expect(screen.getByTestId('dock-thumbnail-btn')).toBeInTheDocument();
    });
  });

  it('shows a simple camera screen: top controls, camera looks, and gallery · shutter · flip', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('dock-thumbnail-btn')).toBeInTheDocument();
    });

    for (const id of ['top-flash-btn', 'top-timer-btn', 'toggle-ratio-btn', 'open-settings-btn']) {
      expect(screen.getByTestId(id)).toBeInTheDocument();
    }
    expect(screen.getByTestId('camera-strip')).toBeInTheDocument();
    expect(screen.getByTestId('shutter-button')).toBeInTheDocument();
    expect(screen.getByTestId('dock-lens-flip-btn')).toBeInTheDocument();
    // Filters, photo modes and adjustments live in the effects sheet, not on the camera screen
    expect(screen.queryByTestId('photo-mode-trigger')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('open-tools-btn'));
    expect(screen.getByTestId('photo-mode-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('adjustment-trigger-btn')).toBeInTheDocument();
  });

  it('opens and closes dedicated Photo Mode sidebar via PhotoModeTrigger', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('open-tools-btn')).toBeInTheDocument();
    });

    // Open the effects sheet, then its PHOTO MODE tab
    fireEvent.click(screen.getByTestId('open-tools-btn'));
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

  it('switches between PALETTE and TONE in primary image controls', async () => {
    useUIStore.setState({ currentScreen: 'camera', isAdjustOpen: true, activeSidebar: 'adjust' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('primary-image-controls')).toBeInTheDocument();
    });

    // PALETTE is active by default in Adjust panel
    expect(screen.getByTestId('palette-section-container')).toBeInTheDocument();

    // Switch to TONE
    fireEvent.click(screen.getByTestId('tab-tone-btn'));
    expect(screen.getByTestId('tone-section-container')).toBeInTheDocument();
  });

  it('opens the gallery from the last-photo thumbnail and returns on CAMERA click', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('dock-thumbnail-btn')).toBeInTheDocument();
    });

    // Tap the thumbnail next to the shutter
    const galleryBtn = screen.getByTestId('dock-thumbnail-btn');
    fireEvent.click(galleryBtn);

    await waitFor(() => {
      expect(screen.getByTestId('gallery-view')).toBeInTheDocument();
    });

    // Click ← CAMERA in header to return
    const backBtn = screen.getByTestId('gallery-camera-btn');
    fireEvent.click(backBtn);

    expect(screen.queryByTestId('gallery-view')).not.toBeInTheDocument();
  });

  it('returns to the camera collection from settings', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('open-settings-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('open-settings-btn'));
    fireEvent.click(screen.getByTestId('settings-collection-btn'));

    expect(screen.getByTestId('landing-view')).toBeInTheDocument();
  });

  it('restarts the camera with the other lens when the flip button is pressed', async () => {
    useUIStore.setState({ currentScreen: 'camera' });
    render(<App />);
    const getUserMedia = navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByTestId('dock-lens-flip-btn'));

    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    const constraints = getUserMedia.mock.calls[1][0] as MediaStreamConstraints;
    expect((constraints.video as MediaTrackConstraints).facingMode).toEqual({ ideal: 'environment' });
  });

  it('starts the demo sensor at full resolution after camera permission is denied', async () => {
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValue(denied);

    const capturedSizes: string[] = [];
    const fakeTrack = { stop: vi.fn(), readyState: 'live', getSettings: () => ({}) };
    const proto = HTMLCanvasElement.prototype as HTMLCanvasElement & { captureStream?: unknown };
    const originalCaptureStream = proto.captureStream;
    proto.captureStream = function (this: HTMLCanvasElement) {
      capturedSizes.push(`${this.width}x${this.height}`);
      return { getTracks: () => [fakeTrack], getVideoTracks: () => [fakeTrack] } as unknown as MediaStream;
    };

    // The demo sensor paints gradients, which the shared 2D context mock lacks
    const ctxProto = (globalThis as unknown as { CanvasRenderingContext2D: { prototype: Record<string, unknown> } })
      .CanvasRenderingContext2D.prototype;
    const gradient = () => ({ addColorStop() {} });
    ctxProto.createLinearGradient = gradient;
    ctxProto.createRadialGradient = gradient;

    try {
      useUIStore.setState({ currentScreen: 'camera' });
      render(<App />);

      await waitFor(() => {
        expect(screen.getByTestId('error-secondary-btn')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId('error-secondary-btn'));

      // The click event must not leak into the width argument
      expect(capturedSizes).toEqual(['1920x1080']);
    } finally {
      proto.captureStream = originalCaptureStream;
      delete ctxProto.createLinearGradient;
      delete ctxProto.createRadialGradient;
    }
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
