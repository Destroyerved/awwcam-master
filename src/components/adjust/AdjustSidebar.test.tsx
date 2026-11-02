import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AdjustSidebar } from './AdjustSidebar';
import { CameraNavigationRail } from '../controls/CameraNavigationRail';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { CUSTOM_PALETTE_ID } from '../../filters/tints';

describe('PHASE 06 — DEDICATED ADJUSTMENT PANEL', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useFilterStore.getState().resetFilter();
    useDigicamStore.getState().resetDigicamSettings();
    useUIStore.setState({ isAdjustOpen: false, isPhotoModeSidebarOpen: false });
    useDigicamStore.setState({ isDigicamSidebarOpen: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Trigger: Navigation rail contains ADJUST and triggers adjustment panel', () => {
    const onToggleSidebar = vi.fn();
    render(<CameraNavigationRail activeSidebar="none" onToggleSidebar={onToggleSidebar} />);

    const railAdjustBtn = screen.getByTestId('adjustment-trigger-btn');
    expect(railAdjustBtn).toBeInTheDocument();
    expect(railAdjustBtn).toHaveTextContent('ADJUST');

    fireEvent.click(railAdjustBtn);
    expect(onToggleSidebar).toHaveBeenCalledWith('adjust');
  });

  it('2. Internal navigation: Contains exactly LOOK, PALETTE, and TONE sections', () => {
    useUIStore.setState({ isAdjustOpen: true });
    render(<AdjustSidebar />);

    expect(screen.getByTestId('adjust-sidebar')).toBeInTheDocument();
    expect(screen.getByText('ADJUST')).toBeInTheDocument();

    const lookTab = screen.getByTestId('adjust-tab-look');
    const paletteTab = screen.getByTestId('adjust-tab-palette');
    const toneTab = screen.getByTestId('adjust-tab-tone');

    expect(lookTab).toBeInTheDocument();
    expect(paletteTab).toBeInTheDocument();
    expect(toneTab).toBeInTheDocument();

    // Default active tab is LOOK
    expect(screen.getByTestId('adjust-look-section')).toBeInTheDocument();
    expect(screen.queryByTestId('adjust-palette-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('adjust-tone-section')).not.toBeInTheDocument();

    // Switch to PALETTE
    fireEvent.click(paletteTab);
    expect(screen.queryByTestId('adjust-look-section')).not.toBeInTheDocument();
    expect(screen.getByTestId('adjust-palette-section')).toBeInTheDocument();
    expect(screen.queryByTestId('adjust-tone-section')).not.toBeInTheDocument();

    // Switch to TONE
    fireEvent.click(toneTab);
    expect(screen.queryByTestId('adjust-look-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('adjust-palette-section')).not.toBeInTheDocument();
    expect(screen.getByTestId('adjust-tone-section')).toBeInTheDocument();
  });

  it('3. LOOK: Displays all photographic presets and selecting changes only activeLook', () => {
    useUIStore.setState({ isAdjustOpen: true });
    // Pre-populate independent states
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-01');
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setActivePaletteId('golden-hour');
      useFilterStore.getState().setActiveFilterId('classic');
    });

    render(<AdjustSidebar />);

    // Expected photographic presets
    const expectedPresetIds = [
      'classic',
      'soft-mono',
      'noir',
      'silver',
      'high-contrast',
      'faded',
      'deep-black',
    ];

    expectedPresetIds.forEach((id) => {
      expect(screen.getByTestId(`look-preset-${id}`)).toBeInTheDocument();
    });

    // Select Noir preset
    const noirBtn = screen.getByTestId('look-preset-noir');
    fireEvent.click(noirBtn);

    // Only activeFilterId changed
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(screen.getByTestId('look-active-noir')).toBeInTheDocument();

    // Other systems remained untouched
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('golden-hour');
  });

  it('4. PALETTE: Displays 3-zone grading presets & custom palette and selecting changes only activePalette', () => {
    useUIStore.setState({ isAdjustOpen: true });
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-02');
      useFilterStore.getState().setActivePhotoModeId('1-bit');
      useFilterStore.getState().setActiveFilterId('silver');
    });

    render(<AdjustSidebar />);

    // Switch to PALETTE tab
    fireEvent.click(screen.getByTestId('adjust-tab-palette'));

    // Check presets are rendered
    expect(screen.getByTestId('palette-preset-teal-and-orange')).toBeInTheDocument();
    expect(screen.getByTestId('palette-preset-golden-hour')).toBeInTheDocument();
    expect(screen.getByTestId('palette-preset-sunset')).toBeInTheDocument();
    expect(screen.getByTestId('palette-preset-cyberpunk')).toBeInTheDocument();

    // Select Sunset palette
    fireEvent.click(screen.getByTestId('palette-preset-sunset'));
    expect(useFilterStore.getState().activePaletteId).toBe('sunset');
    expect(screen.getByTestId('palette-active-sunset')).toBeInTheDocument();

    // Strength slider works
    const strengthSlider = screen.getByTestId('palette-strength-slider');
    fireEvent.change(strengthSlider, { target: { value: '80' } });
    expect(useFilterStore.getState().paletteStrength).toBe(0.8);

    // Custom palette exists and can be selected
    const customPaletteBtn = screen.getByTestId('palette-preset-custom-palette');
    fireEvent.click(customPaletteBtn);
    expect(useFilterStore.getState().activePaletteId).toBe(CUSTOM_PALETTE_ID);
    expect(screen.getByTestId('custom-palette-shadow')).toBeInTheDocument();
    expect(screen.getByTestId('custom-palette-midtone')).toBeInTheDocument();
    expect(screen.getByTestId('custom-palette-highlight')).toBeInTheDocument();

    // Other systems remained untouched
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    expect(useFilterStore.getState().activePhotoModeId).toBe('1-bit');
    expect(useFilterStore.getState().activeFilterId).toBe('silver');
  });

  it('5. TONE: Exposes Exposure, Contrast, Gamma, Shadows, Highlights, Black Point, White Point, Sharpness; Grain is hidden', () => {
    useUIStore.setState({ isAdjustOpen: true });
    render(<AdjustSidebar />);

    // Switch to TONE tab
    fireEvent.click(screen.getByTestId('adjust-tab-tone'));

    // 8 required tone controls are present
    expect(screen.getByTestId('tone-slider-exposure')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-contrast')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-gamma')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-shadows')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-highlights')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-blacks')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-whites')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-sharpness')).toBeInTheDocument();

    // Labels are present
    expect(screen.getByText('EXPOSURE')).toBeInTheDocument();
    expect(screen.getByText('CONTRAST')).toBeInTheDocument();
    expect(screen.getByText('GAMMA')).toBeInTheDocument();
    expect(screen.getByText('SHADOWS')).toBeInTheDocument();
    expect(screen.getByText('HIGHLIGHTS')).toBeInTheDocument();
    expect(screen.getByText('BLACK POINT')).toBeInTheDocument();
    expect(screen.getByText('WHITE POINT')).toBeInTheDocument();
    expect(screen.getByText('SHARPNESS')).toBeInTheDocument();

    // Grain adjustment is NOT in live adjust panel
    expect(screen.queryByTestId('tone-slider-grain')).not.toBeInTheDocument();
    expect(screen.queryByText('FILM GRAIN')).not.toBeInTheDocument();

    // Changing sliders updates adjustmentOverrides
    fireEvent.change(screen.getByTestId('tone-slider-exposure'), { target: { value: '0.35' } });
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.35);

    fireEvent.change(screen.getByTestId('tone-slider-gamma'), { target: { value: '1.15' } });
    expect(useFilterStore.getState().adjustmentOverrides.gamma).toBe(1.15);

    fireEvent.change(screen.getByTestId('tone-slider-sharpness'), { target: { value: '40' } });
    expect(useFilterStore.getState().adjustmentOverrides.sharpness).toBe(40);

    // Reset button restores tone defaults
    fireEvent.click(screen.getByTestId('reset-tone-btn'));
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.0);
    expect(useFilterStore.getState().adjustmentOverrides.gamma).toBe(1.0);
    expect(useFilterStore.getState().adjustmentOverrides.sharpness).toBe(0);
  });

  it('6. Closing panel does not reset any selections', () => {
    useUIStore.setState({ isAdjustOpen: true });
    act(() => {
      useFilterStore.getState().setActiveFilterId('faded');
      useFilterStore.getState().setActivePaletteId('cyberpunk');
      useFilterStore.getState().setAdjustment('contrast', 15);
    });

    render(<AdjustSidebar />);

    // Close panel
    fireEvent.click(screen.getByTestId('close-adjust-sidebar-btn'));
    expect(useUIStore.getState().isAdjustOpen).toBe(false);

    // Selections are preserved!
    expect(useFilterStore.getState().activeFilterId).toBe('faded');
    expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
  });

  it('7. State separation: isAdjustOpen, isDigicamSidebarOpen, isPhotoModeSidebarOpen operate independently', () => {
    // Open Digicam
    act(() => {
      useDigicamStore.getState().setDigicamSidebarOpen(true);
      useUIStore.getState().setPhotoModeSidebarOpen(false);
      useUIStore.getState().setAdjustOpen(false);
    });
    expect(useDigicamStore.getState().isDigicamSidebarOpen).toBe(true);
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(false);
    expect(useUIStore.getState().isAdjustOpen).toBe(false);

    // Open Photo Mode
    act(() => {
      useDigicamStore.getState().setDigicamSidebarOpen(false);
      useUIStore.getState().setPhotoModeSidebarOpen(true);
      useUIStore.getState().setAdjustOpen(false);
    });
    expect(useDigicamStore.getState().isDigicamSidebarOpen).toBe(false);
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(true);
    expect(useUIStore.getState().isAdjustOpen).toBe(false);

    // Open Adjust
    act(() => {
      useDigicamStore.getState().setDigicamSidebarOpen(false);
      useUIStore.getState().setPhotoModeSidebarOpen(false);
      useUIStore.getState().setAdjustOpen(true);
    });
    expect(useDigicamStore.getState().isDigicamSidebarOpen).toBe(false);
    expect(useUIStore.getState().isPhotoModeSidebarOpen).toBe(false);
    expect(useUIStore.getState().isAdjustOpen).toBe(true);
  });
});
