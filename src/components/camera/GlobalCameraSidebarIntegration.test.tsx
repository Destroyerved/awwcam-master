import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CameraExperienceShell } from './CameraExperienceShell';
import { CameraNavigationRail } from '../controls/CameraNavigationRail';
import { CameraBottomDock } from '../controls/CameraBottomDock';
import { CameraSidebarContainer } from '../controls/CameraSidebarContainer';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useCameraStore } from '../../stores/cameraStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import type { CameraViewHandle } from './CameraView';

describe('AWWCAM GLOBAL CAMERA SIDEBAR INTEGRATION', () => {
  let mockStream: MediaStream;

  beforeEach(() => {
    useUIStore.getState().resetUI();
    useFilterStore.getState().resetFilter();
    useDigicamStore.getState().resetDigicamSettings();
    useCaptureStore.getState().resetFlow();
    useCameraStore.getState().reset();

    mockStream = {
      getTracks: () => [
        {
          id: 'test-track',
          kind: 'video',
          stop: vi.fn(),
          getSettings: () => ({ width: 1920, height: 1080 }),
        } as unknown as MediaStreamTrack,
      ],
      getVideoTracks: () => [
        {
          id: 'test-track',
          kind: 'video',
          stop: vi.fn(),
          getSettings: () => ({ width: 1920, height: 1080 }),
        } as unknown as MediaStreamTrack,
      ],
    } as unknown as MediaStream;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Navigation Rail: contains the 5 independent navigation destinations in strict order', () => {
    const onToggleSidebar = vi.fn();
    render(<CameraNavigationRail activeSidebar="none" onToggleSidebar={onToggleSidebar} />);

    const buttons = screen.getAllByRole('button');
    const labels = buttons.map((b) => b.textContent?.trim());

    expect(labels.some((l) => l?.includes('DIGICAM'))).toBe(true);
    expect(labels.some((l) => l?.includes('FILTERS'))).toBe(true);
    expect(labels.some((l) => l?.includes('PHOTO MODE'))).toBe(true);
    expect(labels.some((l) => l?.includes('ADJUST'))).toBe(true);
    expect(labels.some((l) => l?.includes('GALLERY'))).toBe(true);

    const digicamIdx = labels.findIndex((l) => l?.includes('DIGICAM'));
    const filtersIdx = labels.findIndex((l) => l?.includes('FILTERS'));
    const photoModeIdx = labels.findIndex((l) => l?.includes('PHOTO MODE'));
    const adjustIdx = labels.findIndex((l) => l?.includes('ADJUST'));
    const galleryIdx = labels.findIndex((l) => l?.includes('GALLERY'));

    expect(digicamIdx).toBeLessThan(filtersIdx);
    expect(filtersIdx).toBeLessThan(photoModeIdx);
    expect(photoModeIdx).toBeLessThan(adjustIdx);
    expect(adjustIdx).toBeLessThan(galleryIdx);
  });

  it('2. Contextual Drawer: opens each panel individually and does not combine contents', () => {
    const onClose = vi.fn();

    // 1. DIGICAM panel
    const { rerender } = render(
      <CameraSidebarContainer activeSidebar="digicam" onClose={onClose} />
    );
    expect(screen.getByTestId('digicam-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-digicam-view')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-filters-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-photo-mode-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-adjust-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-gallery-view')).not.toBeInTheDocument();

    // 2. FILTERS panel
    rerender(<CameraSidebarContainer activeSidebar="filters" onClose={onClose} />);
    expect(screen.getByTestId('filters-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-filters-view')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-digicam-view')).not.toBeInTheDocument();

    // 3. PHOTO MODE panel
    rerender(<CameraSidebarContainer activeSidebar="photo-mode" onClose={onClose} />);
    expect(screen.getByTestId('photo-mode-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-photo-mode-view')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-filters-view')).not.toBeInTheDocument();

    // 4. ADJUST panel
    rerender(<CameraSidebarContainer activeSidebar="adjust" onClose={onClose} />);
    expect(screen.getByTestId('adjust-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-adjust-view')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-photo-mode-view')).not.toBeInTheDocument();

    // 5. GALLERY panel
    rerender(<CameraSidebarContainer activeSidebar="gallery" onClose={onClose} />);
    expect(screen.getByTestId('gallery-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-gallery-view')).toBeInTheDocument();
    expect(screen.queryByTestId('sidebar-adjust-view')).not.toBeInTheDocument();

    // 6. none (closed)
    rerender(<CameraSidebarContainer activeSidebar="none" onClose={onClose} />);
    expect(screen.queryByTestId('camera-sidebar-container')).not.toBeInTheDocument();
  });

  it('3. State Architecture & Example Combination Preservation: COOL CCD + NOIR + CRT + NONE + DEFAULT', () => {
    // Set up the exact combination from user specification:
    // DIGICAM = COOL CCD (ccd-01)
    // FILTER = NOIR (noir)
    // PHOTO MODE = CRT (crt)
    // PALETTE = NONE (none)
    // TONE = DEFAULT
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-01');
      useFilterStore.getState().setActiveFilterId('noir', true);
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setActivePaletteId('none');
      useFilterStore.getState().setAdjustmentOverrides({ ...DEFAULT_ADJUSTMENT_VALUES });
    });

    render(<CameraExperienceShell stream={mockStream} />);

    // Verify initial state
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('none');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);

    // 1. Open DIGICAM
    act(() => {
      fireEvent.click(screen.getByTestId('rail-digicam-btn'));
    });
    expect(useUIStore.getState().activeSidebar).toBe('digicam');
    expect(screen.getByTestId('digicam-sidebar')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 2. Open FILTERS
    act(() => {
      fireEvent.click(screen.getByTestId('rail-filters-btn'));
    });
    expect(useUIStore.getState().activeSidebar).toBe('filters');
    expect(screen.getByTestId('filters-sidebar')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 3. Open PHOTO MODE
    act(() => {
      fireEvent.click(screen.getByTestId('photo-mode-trigger'));
    });
    expect(useUIStore.getState().activeSidebar).toBe('photo-mode');
    expect(screen.getByTestId('photo-mode-sidebar')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 4. Open ADJUST
    act(() => {
      fireEvent.click(screen.getByTestId('adjustment-trigger-btn'));
    });
    expect(useUIStore.getState().activeSidebar).toBe('adjust');
    expect(screen.getByTestId('adjust-sidebar')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 5. Open GALLERY
    act(() => {
      fireEvent.click(screen.getByTestId('rail-gallery-btn'));
    });
    expect(useUIStore.getState().activeSidebar).toBe('gallery');
    expect(screen.getByTestId('gallery-sidebar')).toBeInTheDocument();
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // 6. Close the drawer via Escape key
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(useUIStore.getState().activeSidebar).toBe('none');

    // Entire combination remains completely intact
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('none');
    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('4. Drawer Behavior: duration 200–300ms, uninterrupted video rendering, no full-page navigation', () => {
    act(() => {
      useUIStore.getState().setActiveSidebar('digicam');
    });

    render(<CameraExperienceShell stream={mockStream} />);

    const aside = screen.getByTestId('digicam-sidebar');
    // Animation duration between 200ms and 300ms: duration-250 (250ms)
    expect(aside).toHaveClass('duration-250');
    expect(aside).toHaveClass('sm:w-[320px]');
    expect(aside).toHaveClass('md:w-[340px]');

    // Live camera viewport element remains mounted throughout
    const cameraShell = screen.getByTestId('camera-experience-shell');
    expect(cameraShell).toBeInTheDocument();

    // Close sidebar
    const closeBtn = screen.getByTestId('close-digicam-sidebar-btn');
    act(() => {
      fireEvent.click(closeBtn);
    });
    expect(useUIStore.getState().activeSidebar).toBe('none');

    // Camera view still present
    expect(cameraShell).toBeInTheDocument();
  });

  it('5. Bottom Shooting Dock: strictly contains 6 shooting controls and zero preset/filter options', () => {
    const mockRef = { current: {} as unknown as CameraViewHandle };
    render(<CameraBottomDock videoRef={mockRef} />);

    // 1. Gallery shortcut
    expect(screen.getByTestId('dock-thumbnail-btn')).toBeInTheDocument();

    // 2. Timer cycle control
    expect(screen.getByTestId('dock-timer-btn')).toBeInTheDocument();

    // 3. Flash mode control
    expect(screen.getByTestId('dock-flash-btn')).toBeInTheDocument();

    // 4. Large central shutter button
    expect(screen.getByTestId('shutter-button')).toBeInTheDocument();

    // 5. Aspect ratio selector
    expect(screen.getByTestId('toggle-ratio-btn')).toBeInTheDocument();

    // 6. Camera switching lens flip
    expect(screen.getByTestId('dock-lens-flip-btn')).toBeInTheDocument();

    // Negative constraints: Must NOT contain Digicam logos, Filter presets or Photo Mode options
    const dock = screen.getByTestId('camera-bottom-dock');
    expect(dock.querySelector('[data-testid^="digicam-card-"]')).toBeNull();
    expect(dock.querySelector('[data-testid^="filter-item-"]')).toBeNull();
    expect(dock.querySelector('[data-testid^="photo-mode-card-"]')).toBeNull();
    expect(dock.textContent).not.toContain('COOL CCD');
    expect(dock.textContent).not.toContain('NOIR');
    expect(dock.textContent).not.toContain('CRT');
  });

  it('6. Bottom Dock Controls: Timer and Flash cycle correctly and update store states', () => {
    const mockRef = { current: {} as unknown as CameraViewHandle };
    render(<CameraBottomDock videoRef={mockRef} />);

    // Timer: cycles 0 -> 3 -> 10 -> 0
    const timerBtn = screen.getByTestId('dock-timer-btn');
    expect(useCaptureStore.getState().timerMode).toBe(0);

    fireEvent.click(timerBtn);
    expect(useCaptureStore.getState().timerMode).toBe(3);

    fireEvent.click(timerBtn);
    expect(useCaptureStore.getState().timerMode).toBe(10);

    fireEvent.click(timerBtn);
    expect(useCaptureStore.getState().timerMode).toBe(0);

    // Flash: cycles auto -> on -> off -> auto
    const flashBtn = screen.getByTestId('dock-flash-btn');
    expect(useCaptureStore.getState().flashMode).toBe('auto');

    fireEvent.click(flashBtn);
    expect(useCaptureStore.getState().flashMode).toBe('on');

    fireEvent.click(flashBtn);
    expect(useCaptureStore.getState().flashMode).toBe('off');

    fireEvent.click(flashBtn);
    expect(useCaptureStore.getState().flashMode).toBe('auto');
  });
});
