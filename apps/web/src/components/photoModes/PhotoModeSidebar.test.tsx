import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { within, render, screen, fireEvent, act } from '@testing-library/react';
import { PhotoModeSidebar } from './PhotoModeSidebar';
import { CameraNavigationRail } from '../controls/CameraNavigationRail';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { PHOTO_MODE_REGISTRY } from '../../photoModes/registry';

describe('PHASE 05 — PHOTO MODE SIDEBAR', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useFilterStore.getState().resetFilter();
    useDigicamStore.getState().resetDigicamSettings();
    useUIStore.setState({ isPhotoModeSidebarOpen: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Sidebar trigger: Navigation rail contains PHOTO MODE and triggers sidebar', () => {
    const onToggleSidebar = vi.fn();
    render(<CameraNavigationRail activeSidebar="none" onToggleSidebar={onToggleSidebar} />);

    const railBtn = screen.getByTestId('photo-mode-trigger');
    expect(railBtn).toBeInTheDocument();
    expect(railBtn).toHaveTextContent('Effects');

    fireEvent.click(railBtn);
    expect(onToggleSidebar).toHaveBeenCalledWith('photo-mode');
  });

  it('2. Available modes: Read from registry and display all 8 supported modes', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    render(<PhotoModeSidebar />);

    const expectedNames = [
      'No effect',
      'CRT',
      '1-bit',
      'Night vision',
      'Receipt paper',
      'Depth map',
      'Tracking',
      'Glitch',
    ];

    expect(PHOTO_MODE_REGISTRY).toHaveLength(8);
    PHOTO_MODE_REGISTRY.forEach((mode, idx) => {
      expect(mode.name).toBe(expectedNames[idx]);
      expect(screen.getByTestId(`photo-mode-card-${mode.id}`)).toBeInTheDocument();
    });
  });

  it('3. Mode list: Renders thumbnail, mode name, one-line description, and active indicator', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    render(<PhotoModeSidebar />);

    PHOTO_MODE_REGISTRY.forEach((mode) => {
      // Thumbnail
      expect(screen.getByTestId(`photo-mode-preview-${mode.id}`)).toBeInTheDocument();
      // Name
      expect(screen.getByText(mode.name)).toBeInTheDocument();
      // One-line description
      expect(screen.getByText(mode.description)).toBeInTheDocument();
    });

    // Selecting 1-BIT marks it active with indicator
    const oneBitCard = screen.getByTestId('photo-mode-card-1-bit');
    fireEvent.click(oneBitCard);

    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    expect(screen.getByTestId('photo-mode-active-1-bit')).toBeInTheDocument();
  });

  it('4. Contextual controls for CRT: Barrel, Scanlines, Chroma, Bloom, Jitter', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('crt');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('crt-controls')).toBeInTheDocument();
    expect(screen.getByText('Barrel')).toBeInTheDocument();
    expect(screen.getByText('Scanlines')).toBeInTheDocument();
    expect(screen.getByText('Chroma')).toBeInTheDocument();
    expect(screen.getByText('Bloom')).toBeInTheDocument();
    expect(screen.getByText('Jitter')).toBeInTheDocument();
  });

  it('5. Contextual controls for 1-BIT: Threshold, Dither, Contrast, Pattern', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('1-bit');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('onebit-controls')).toBeInTheDocument();
    expect(screen.getByText('Threshold')).toBeInTheDocument();
    expect(screen.getByText('Dither')).toBeInTheDocument();
    expect(screen.getByText('Contrast')).toBeInTheDocument();
    expect(screen.getByText('Pattern')).toBeInTheDocument();
  });

  it('6. Contextual controls for NIGHT VISION: Gain, Bloom, Grain, Mask, HUD', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('night-vision');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('night-vision-controls')).toBeInTheDocument();
    expect(screen.getByText('Gain')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-nv-bloom')).toHaveTextContent('Bloom');
    expect(screen.getByText('Grain')).toBeInTheDocument();
    expect(screen.getByText('Mask')).toBeInTheDocument();
    expect(screen.getByTestId('toggle-nv-hexgrid')).toHaveTextContent('HUD');
  });

  it('7. Contextual controls for RECEIPT PAPER: Paper, Ink, Dither, Tear, Stamp', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('receipt');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('receipt-controls')).toBeInTheDocument();
    expect(screen.getByText('Paper')).toBeInTheDocument();
    expect(screen.getByText('Ink')).toBeInTheDocument();
    expect(screen.getByText('Dither')).toBeInTheDocument();
    expect(screen.getByText('Tear')).toBeInTheDocument();
    expect(screen.getByText(/STAMP/i)).toBeInTheDocument();
  });

  it('8. Contextual controls for DEPTH MAP: Depth, Edge, Ramp, Invert', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('depth-map');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('depth-map-controls')).toBeInTheDocument();
    expect(screen.getByText('Depth')).toBeInTheDocument();
    expect(screen.getByText('Edge')).toBeInTheDocument();
    expect(screen.getByText('Ramp')).toBeInTheDocument();
    expect(screen.getByText(/INVERT/i)).toBeInTheDocument();
  });

  it('9. Contextual controls for BLOB TRACKING: Sensitivity, Tracking, Reticle, Trails', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('blob-tracking');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('blob-tracker-controls')).toBeInTheDocument();
    expect(screen.getByText('Sensitivity')).toBeInTheDocument();
    expect(within(screen.getByTestId('blob-tracker-controls')).getByText('Tracking')).toBeInTheDocument();
    expect(screen.getByText(/RETICLE/i)).toBeInTheDocument();
    expect(screen.getByText(/TRAILS/i)).toBeInTheDocument();
  });

  it('10. Contextual controls for DATA MOSH: Distortion, Motion, Bands, Channels, Persistence', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('datamosh');
    });
    render(<PhotoModeSidebar />);

    expect(screen.getByTestId('datamosh-controls')).toBeInTheDocument();
    expect(screen.getByText('Distortion')).toBeInTheDocument();
    expect(screen.getByText('Motion')).toBeInTheDocument();
    expect(screen.getByText('Bands')).toBeInTheDocument();
    expect(screen.getByText(/CHANNELS/i)).toBeInTheDocument();
    expect(screen.getByText('Persistence')).toBeInTheDocument();
  });

  it('11. Independence: DIGICAM, PHOTO MODE, LOOK, PALETTE, and TONE are simultaneously valid and independent', () => {
    // Set requested combination:
    // DIGICAM = COOL CCD (ccd-01)
    // PHOTO MODE = CRT
    // LOOK = NOIR
    // PALETTE = NONE
    // TONE = DEFAULT
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-01');
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setActiveFilterId('noir');
      useFilterStore.getState().setActivePaletteId('none');
    });

    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useDigicamStore.getState().activeDigicam.name).toBe('COOL CCD');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePaletteId).toBe('none');

    // Switching Digicam to DIRECT FLASH (ccd-02) must not touch PHOTO MODE or LOOK
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-02');
    });
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useDigicamStore.getState().activeDigicam.name).toBe('DIRECT FLASH');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');

    // Switching Photo Mode to 1-BIT must not touch Digicam or Look
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('1-bit');
    });
    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');

    // Switching Look to SILVER must not touch Photo Mode or Digicam
    act(() => {
      useFilterStore.getState().setActiveFilterId('silver');
    });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');
    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
  });

  it('12. Sidebar stays open across mode selections until manually dismissed', () => {
    useUIStore.setState({ isPhotoModeSidebarOpen: true });
    render(<PhotoModeSidebar />);

    // Select CRT
    fireEvent.click(screen.getByTestId('photo-mode-card-crt'));
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(true);

    // Select 1-BIT
    fireEvent.click(screen.getByTestId('photo-mode-card-1-bit'));
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(true);

    // Select NIGHT VISION
    fireEvent.click(screen.getByTestId('photo-mode-card-night-vision'));
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(true);

    // Close button dismisses
    fireEvent.click(screen.getByTestId('close-photo-mode-sidebar-btn'));
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(false);
  });
});
