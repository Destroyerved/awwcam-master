import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FiltersSidebar } from './FiltersSidebar';
import { FiltersPanel } from './FiltersPanel';
import { CameraNavigationRail } from '../controls/CameraNavigationRail';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { getFilterById } from '../../filters/registry';
import { applyAdjustments } from '../../filters/applyAdjustments';
import { PREVIEW_THUMBNAIL_WIDTH, PREVIEW_THUMBNAIL_HEIGHT } from './filterPreviewEngine';

describe('DEDICATED FILTERS SIDEBAR', () => {
  beforeEach(() => {
    useUIStore.getState().resetUI();
    useFilterStore.getState().resetFilter();
    useDigicamStore.getState().resetDigicamSettings();
    useUIStore.setState({
      isFiltersSidebarOpen: false,
      isPhotoModeSidebarOpen: false,
      isAdjustOpen: false,
    });
    useDigicamStore.setState({ isDigicamSidebarOpen: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Navigation Rail: contains DIGICAM, FILTERS, PHOTO MODE, ADJUST, and GALLERY in strict order', () => {
    const onToggleSidebar = vi.fn();
    render(<CameraNavigationRail activeSidebar="none" onToggleSidebar={onToggleSidebar} />);

    const buttons = screen.getAllByRole('button');
    const labels = buttons.map((b) => b.textContent?.trim());

    // Verify all 5 primary tools are present in order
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

    // Clicking FILTERS triggers onToggleSidebar('filters')
    const filtersBtn = screen.getByTestId('rail-filters-btn');
    expect(filtersBtn).toBeInTheDocument();
    fireEvent.click(filtersBtn);
    expect(onToggleSidebar).toHaveBeenCalledWith('filters');

    // Clicking GALLERY triggers onToggleSidebar('gallery')
    const galleryBtn = screen.getByTestId('rail-gallery-btn');
    expect(galleryBtn).toBeInTheDocument();
    fireEvent.click(galleryBtn);
    expect(onToggleSidebar).toHaveBeenCalledWith('gallery');
  });

  it('2. Supported Presets: displays only the 7 authentic presets from registry.ts', () => {
    useUIStore.setState({ isFiltersSidebarOpen: true });
    render(<FiltersSidebar />);

    expect(screen.getByTestId('filters-sidebar')).toBeInTheDocument();
    expect(screen.getByText('FILTERS')).toBeInTheDocument();
    expect(screen.getByText('PREDEFINED LOOKS')).toBeInTheDocument();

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
      expect(screen.getByTestId(`filter-item-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`filter-name-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`filter-description-${id}`)).toBeInTheDocument();
      expect(screen.getByTestId(`filter-preview-${id}`)).toBeInTheDocument();
    });

    // Ensure raw 'none' and 'dither-1bit' are excluded
    expect(screen.queryByTestId('filter-item-none')).not.toBeInTheDocument();
    expect(screen.queryByTestId('filter-item-dither-1bit')).not.toBeInTheDocument();
  });

  it('3. Visual Item Structure: small landscape preview, name, description, and selected indicator', () => {
    useUIStore.setState({ isFiltersSidebarOpen: true });
    useFilterStore.setState({ activeFilterId: 'classic' });
    render(<FiltersSidebar />);

    // Classic is selected initially
    expect(screen.getByTestId('filter-selected-classic')).toBeInTheDocument();
    expect(screen.getByTestId('filter-name-classic')).toHaveTextContent('CLASSIC');
    expect(screen.getByTestId('filter-description-classic')).toHaveTextContent(
      'Balanced tonal range & fine grain'
    );
    expect(screen.getByTestId('filter-preview-classic')).toBeInTheDocument();

    // Thumbnail has landscape dimensions
    const previewContainer = screen.getByTestId('filter-preview-classic');
    expect(previewContainer).toHaveClass('w-16');
    expect(previewContainer).toHaveClass('h-11');

    const previewImg = screen.getByTestId('filter-preview-thumbnail-classic');
    expect(previewImg).toBeInTheDocument();
    expect(previewImg).toHaveAttribute('alt', 'CLASSIC preview');

    // Noir is not selected
    expect(screen.queryByTestId('filter-selected-noir')).not.toBeInTheDocument();
    expect(screen.getByTestId('filter-name-noir')).toHaveTextContent('NOIR');
    expect(screen.getByTestId('filter-description-noir')).toHaveTextContent(
      'High contrast cinematic shadows'
    );
  });

  it('4. Selection: updates activeFilterId in store without stopping camera or resetting other systems', () => {
    useUIStore.setState({ isFiltersSidebarOpen: true });

    // Pre-populate independent camera systems
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-01');
      useFilterStore.getState().setActivePhotoModeId('crt');
      useFilterStore.getState().setActivePaletteId('golden-hour');
      useFilterStore.getState().setActiveFilterId('classic');
      useFilterStore.getState().setAdjustment('contrast', 15);
    });

    render(<FiltersSidebar />);

    // Select Noir
    const noirBtn = screen.getByTestId('filter-item-noir');
    fireEvent.click(noirBtn);

    // activeFilterId updated immediately
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(screen.getByTestId('filter-selected-noir')).toBeInTheDocument();

    // Digicam, Photo Mode, Palette, and Tone remained completely intact
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-01');
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(useFilterStore.getState().activePaletteId).toBe('golden-hour');
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
  });

  it('5. State Persistence: active filter remains selected when opening and closing the sidebar', () => {
    // Select Silver while open
    useUIStore.setState({ isFiltersSidebarOpen: true });
    useFilterStore.setState({ activeFilterId: 'silver' });

    const { unmount } = render(<FiltersSidebar />);
    expect(screen.getByTestId('filter-selected-silver')).toBeInTheDocument();

    // Close sidebar
    unmount();
    useUIStore.setState({ isFiltersSidebarOpen: false });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');

    // Reopen sidebar
    useUIStore.setState({ isFiltersSidebarOpen: true });
    render(<FiltersSidebar />);
    expect(screen.getByTestId('filter-selected-silver')).toBeInTheDocument();
  });

  it('6. Close handling: closes on close button click and on Escape key', () => {
    act(() => {
      useUIStore.setState({ isFiltersSidebarOpen: true });
    });
    render(<FiltersSidebar />);

    const closeBtn = screen.getByTestId('close-filters-sidebar-btn');
    act(() => {
      fireEvent.click(closeBtn);
    });
    expect(useUIStore.getState().isFiltersSidebarOpen).toBe(false);

    // Reopen with act so React re-mounts and attaches keydown listener
    act(() => {
      useUIStore.setState({ isFiltersSidebarOpen: true });
    });
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(useUIStore.getState().isFiltersSidebarOpen).toBe(false);
  });

  it('7. Desktop Width: constrained within 300–340px requirement', () => {
    useUIStore.setState({ isFiltersSidebarOpen: true });
    render(<FiltersSidebar />);

    const aside = screen.getByTestId('filters-sidebar');
    // Class assertions for desktop width: max-w-[340px] sm:w-[320px] md:w-[340px]
    expect(aside).toHaveClass('max-w-[340px]');
    expect(aside).toHaveClass('sm:w-[320px]');
    expect(aside).toHaveClass('md:w-[340px]');
  });

  it('8. Visual Previews: small landscape thumbnails with consistent dimensions', () => {
    render(<FiltersPanel />);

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
      const previewContainer = screen.getByTestId(`filter-preview-${id}`);
      expect(previewContainer).toHaveClass('w-16');
      expect(previewContainer).toHaveClass('h-11');

      const img = screen.getByTestId(`filter-preview-thumbnail-${id}`);
      expect(img).toBeInTheDocument();
      expect(img.getAttribute('src')).toBeTruthy();
      expect(img.getAttribute('src')).toMatch(/^data:image\/(jpeg|svg\+xml)/);
    });

    expect(PREVIEW_THUMBNAIL_WIDTH).toBe(72);
    expect(PREVIEW_THUMBNAIL_HEIGHT).toBe(48);
  });

  it('9. Subtle RESET Action: restores default LOOK preset (Classic) without altering other camera systems', () => {
    // Set up active systems
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-03');
      useFilterStore.getState().setActivePhotoModeId('depth-map');
      useFilterStore.getState().setActivePaletteId('cyberpunk');
      useFilterStore.getState().setActiveFilterId('noir', true);
      useFilterStore.getState().setAdjustment('exposure', 0.25);
    });

    render(<FiltersPanel />);

    const resetBtn = screen.getByTestId('filters-reset-btn');
    expect(resetBtn).toBeInTheDocument();
    expect(resetBtn).not.toBeDisabled();

    // Click RESET
    act(() => {
      fireEvent.click(resetBtn);
    });

    // LOOK restored to default ('classic')
    expect(useFilterStore.getState().activeFilterId).toBe('classic');

    // All other camera systems are completely unaltered
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
    expect(useFilterStore.getState().activePhotoModeId).toBe('depth-map');
    expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.25);

    // RESET button is now disabled when already on default
    expect(resetBtn).toBeDisabled();
  });

  it('10. Bi-directional Independence: Digicam, Photo Mode, Palette, and Tone do not reset active filter', () => {
    // Set filter to Silver
    act(() => {
      useFilterStore.getState().setActiveFilterId('silver');
    });

    // 1. Switch Digicam profile
    act(() => {
      useDigicamStore.getState().setActiveDigicamId('ccd-05');
    });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');

    // 2. Select Photo Mode
    act(() => {
      useFilterStore.getState().setActivePhotoModeId('1-bit');
    });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');

    // 3. Change Palette
    act(() => {
      useFilterStore.getState().setActivePaletteId('solar-flare');
    });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');

    // 4. Change Tone
    act(() => {
      useFilterStore.getState().setAdjustment('contrast', 30);
    });
    expect(useFilterStore.getState().activeFilterId).toBe('silver');
  });

  it('11. Keyboard Accessibility: supports ArrowDown, ArrowUp, Home, and End navigation', () => {
    act(() => {
      useFilterStore.getState().setActiveFilterId('classic');
    });

    render(<FiltersPanel />);

    const list = screen.getByTestId('filters-list');

    // Press ArrowDown: moves from classic to soft-mono
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(useFilterStore.getState().activeFilterId).toBe('soft-mono');

    // Press ArrowDown again: moves to noir
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(useFilterStore.getState().activeFilterId).toBe('noir');

    // Press ArrowUp: moves back to soft-mono
    fireEvent.keyDown(list, { key: 'ArrowUp' });
    expect(useFilterStore.getState().activeFilterId).toBe('soft-mono');

    // Press End: jumps to deep-black
    fireEvent.keyDown(list, { key: 'End' });
    expect(useFilterStore.getState().activeFilterId).toBe('deep-black');

    // Press Home: jumps to classic
    fireEvent.keyDown(list, { key: 'Home' });
    expect(useFilterStore.getState().activeFilterId).toBe('classic');
  });

  it('12. Final Captured Image: selected filter is applied in tone parameters for capture pipeline', () => {
    // Select Noir filter
    act(() => {
      useFilterStore.getState().setActiveFilterId('noir');
    });

    const activeFilter = getFilterById(useFilterStore.getState().activeFilterId);
    expect(activeFilter.id).toBe('noir');
    expect(activeFilter.contrast).toBe(1.35);
    expect(activeFilter.gamma).toBe(1.15);
    expect(activeFilter.vignetteStrength).toBe(0.25);
    expect(activeFilter.grainAmount).toBe(0.05);

    // Apply adjustments for capture
    const toneParams = applyAdjustments(activeFilter);
    expect(toneParams.contrast).toBe(1.35);
    expect(toneParams.gamma).toBe(1.15);
    expect(toneParams.vignetteStrength).toBe(0.25);
    expect(toneParams.grainAmount).toBe(0.05);
    expect(toneParams.monochrome).toBe(1.0);

    // Now select High Contrast filter
    act(() => {
      useFilterStore.getState().setActiveFilterId('high-contrast');
    });

    const highContrastFilter = getFilterById(useFilterStore.getState().activeFilterId);
    const highContrastParams = applyAdjustments(highContrastFilter);
    expect(highContrastParams.contrast).toBe(1.6);
    expect(highContrastParams.gamma).toBe(1.0);
    expect(highContrastParams.vignetteStrength).toBe(0.08);
  });

  it('13. Color Treatment: renders inside FILTERS sidebar with Monochrome controls and visual swatches', () => {
    act(() => {
      useUIStore.setState({ isFiltersSidebarOpen: true });
    });

    render(<FiltersSidebar />);

    // Verify COLOR TREATMENT section exists
    expect(screen.getByText('COLOR TREATMENT')).toBeInTheDocument();
    expect(screen.getByTestId('treatment-mode-monochrome')).toBeInTheDocument();
    expect(screen.getByTestId('treatment-mode-duotone')).toBeInTheDocument();

    // Select MONOCHROME
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    // Check all required Monochrome UI elements
    expect(screen.getByText('SELECTED COLOR')).toBeInTheDocument();
    expect(screen.getByTestId('selected-color-swatch-large')).toBeInTheDocument();
    expect(screen.getByText('PALETTE')).toBeInTheDocument();
    expect(screen.getByTestId('monochrome-palette-grid')).toBeInTheDocument();
    expect(screen.getByTestId('monochrome-choose-color-btn')).toBeInTheDocument();
    expect(screen.getByText('STRENGTH')).toBeInTheDocument();
    expect(screen.getByTestId('monochrome-strength-slider')).toBeInTheDocument();
    expect(screen.getByText('CONTRAST')).toBeInTheDocument();
    expect(screen.getByTestId('monochrome-contrast-slider')).toBeInTheDocument();
    expect(screen.getByTestId('monochrome-reset-btn')).toBeInTheDocument();
  });
});
