import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DynamicPaletteMatrix } from './DynamicPaletteMatrix';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

describe('DynamicPaletteMatrix Advanced Browsing & Discovery', () => {
  beforeEach(() => {
    useColorTreatmentStore.getState().resetColorTreatment();
    useColorTreatmentStore.setState({
      recentColors: [],
      favoriteColors: ['#829CB8', '#D97706'],
      savedSwatches: [
        { id: 'custom-1', hex: '#123456', label: 'Dark Navy', createdAt: 100 },
      ],
      savedDuotonePairs: [],
      duotoneSettings: {
        shadowColor: '#1A1829',
        highlightColor: '#F4E8D0',
        strength: 1.0,
        midpoint: 0.5,
        contrast: 1.0,
        blackPoint: 0.0,
        whitePoint: 1.0,
      },
    });
  });

  // ── 1. TABS: ALL COLORS, RECENT, FAVORITES, CUSTOM ──────────────────────
  it('renders all 4 tabs: ALL COLORS, RECENT, FAVORITES, CUSTOM', () => {
    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={vi.fn()}
      />
    );

    expect(screen.getByTestId('palette-tab-all')).toBeInTheDocument();
    expect(screen.getByTestId('palette-tab-recent')).toBeInTheDocument();
    expect(screen.getByTestId('palette-tab-favorites')).toBeInTheDocument();
    expect(screen.getByTestId('palette-tab-custom')).toBeInTheDocument();
  });

  it('switches between tabs on click', () => {
    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={vi.fn()}
      />
    );

    // Initial tab is ALL COLORS
    expect(screen.getByTestId('monochrome-palette-grid')).toBeInTheDocument();

    // Switch to RECENT tab
    fireEvent.click(screen.getByTestId('palette-tab-recent'));
    expect(screen.getByText(/RECENT SELECTIONS/i)).toBeInTheDocument();

    // Switch to FAVORITES tab
    fireEvent.click(screen.getByTestId('palette-tab-favorites'));
    expect(screen.getByText(/SAVED FAVORITES/i)).toBeInTheDocument();

    // Switch to CUSTOM tab
    fireEvent.click(screen.getByTestId('palette-tab-custom'));
    expect(screen.getByText(/SAVE CURRENT COLOR/i)).toBeInTheDocument();
    expect(screen.getByTestId('palette-save-custom-color-btn')).toBeInTheDocument();

    // Return to ALL COLORS tab
    fireEvent.click(screen.getByTestId('palette-tab-all'));
    expect(screen.getByTestId('monochrome-palette-grid')).toBeInTheDocument();
  });

  // ── 2. ALL COLORS: Visual Filters for Lightness and Saturation ───────────
  it('provides visual filters for Lightness and Saturation without named presets', () => {
    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={vi.fn()}
      />
    );

    // Visual Lightness filter chips exist
    expect(screen.getByTestId('filter-lightness-all')).toBeInTheDocument();
    expect(screen.getByTestId('filter-lightness-very-light')).toBeInTheDocument();
    expect(screen.getByTestId('filter-lightness-medium')).toBeInTheDocument();
    expect(screen.getByTestId('filter-lightness-deep')).toBeInTheDocument();

    // Visual Saturation filter chips exist
    expect(screen.getByTestId('filter-saturation-all')).toBeInTheDocument();
    expect(screen.getByTestId('filter-saturation-muted')).toBeInTheDocument();
    expect(screen.getByTestId('filter-saturation-medium')).toBeInTheDocument();
    expect(screen.getByTestId('filter-saturation-vibrant')).toBeInTheDocument();

    // Filter by Lightness: Very Light
    fireEvent.click(screen.getByTestId('filter-lightness-very-light'));
    // Filter by Saturation: Vibrant
    fireEvent.click(screen.getByTestId('filter-saturation-vibrant'));

    // Reset button should appear when filters are active
    const resetBtn = screen.getByTestId('palette-reset-filters-btn');
    expect(resetBtn).toBeInTheDocument();

    // Click Reset
    fireEvent.click(resetBtn);
    expect(screen.queryByTestId('palette-reset-filters-btn')).not.toBeInTheDocument();
  });

  // ── 3. VIEWING DENSITIES ────────────────────────────────────────────────
  it('switches between Compact, Comfortable, and Detailed viewing densities', () => {
    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={vi.fn()}
      />
    );

    const compactBtn = screen.getByTestId('density-compact');
    const comfortableBtn = screen.getByTestId('density-comfortable');
    const detailedBtn = screen.getByTestId('density-detailed');

    const grid = screen.getByTestId('monochrome-palette-grid');

    // Default is comfortable (6-7 cols)
    expect(grid.className).toContain('grid-cols-6');

    // Switch to compact (8 cols)
    fireEvent.click(compactBtn);
    expect(grid.className).toContain('grid-cols-8');

    // Switch to detailed (4 cols)
    fireEvent.click(detailedBtn);
    expect(grid.className).toContain('grid-cols-4');

    // Switch back to comfortable
    fireEvent.click(comfortableBtn);
    expect(grid.className).toContain('grid-cols-6');
  });

  // ── 4. COLOR INFORMATION (HEX, RGB, HSL) ────────────────────────────────
  it('displays HEX, RGB, and HSL information on selection and hover, and toggles display', () => {
    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={vi.fn()}
      />
    );

    // Color info bar is visible by default
    const infoBar = screen.getByTestId('palette-color-info-bar');
    expect(infoBar).toBeInTheDocument();
    expect(infoBar).toHaveTextContent('#829CB8');
    expect(infoBar).toHaveTextContent('RGB: 130, 156, 184');
    expect(infoBar).toHaveTextContent('HSL: 211°, 28%, 62%');

    // Hover over a different swatch (#D97706)
    const amberSwatch = screen.getByTestId('palette-swatch-D97706');
    fireEvent.mouseEnter(amberSwatch);
    expect(infoBar).toHaveTextContent('#D97706');
    expect(infoBar).toHaveTextContent('RGB: 217, 119, 6');

    // Mouse leave restores selected color info
    fireEvent.mouseLeave(amberSwatch);
    expect(infoBar).toHaveTextContent('#829CB8');

    // Copy HEX button exists
    expect(screen.getByTestId('palette-copy-hex-btn')).toBeInTheDocument();

    // Toggle info bar off
    const toggleInfoBtn = screen.getByTestId('palette-info-toggle');
    fireEvent.click(toggleInfoBtn);
    expect(screen.queryByTestId('palette-color-info-bar')).not.toBeInTheDocument();

    // Toggle info bar back on
    fireEvent.click(toggleInfoBtn);
    expect(screen.getByTestId('palette-color-info-bar')).toBeInTheDocument();
  });

  // ── 5. RECENT TAB ACTIONS ────────────────────────────────────────────────
  it('allows selection, individual deletion, and clear in the RECENT tab', () => {
    useColorTreatmentStore.setState({ recentColors: ['#112233', '#445566'] });
    const selectColorMock = vi.fn();

    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={selectColorMock}
      />
    );

    // Navigate to RECENT tab
    fireEvent.click(screen.getByTestId('palette-tab-recent'));

    // Select recent swatch
    const swatch = screen.getByTestId('recent-swatch-112233');
    fireEvent.click(swatch);
    expect(selectColorMock).toHaveBeenCalledWith('#112233');

    // Delete individual swatch #112233
    const removeBtn = screen.getByTestId('remove-recent-112233');
    fireEvent.click(removeBtn);
    expect(useColorTreatmentStore.getState().recentColors).toEqual(['#445566']);

    // Clear all
    const clearBtn = screen.getByTestId('palette-clear-recents-btn');
    fireEvent.click(clearBtn);
    expect(useColorTreatmentStore.getState().recentColors).toEqual([]);
    expect(screen.getByText(/No recent colors yet/i)).toBeInTheDocument();
  });

  // ── 6. FAVORITES TAB ACTIONS ─────────────────────────────────────────────
  it('allows selecting and removing favorites in the FAVORITES tab', () => {
    const selectColorMock = vi.fn();

    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={selectColorMock}
      />
    );

    fireEvent.click(screen.getByTestId('palette-tab-favorites'));

    const favSwatch = screen.getByTestId('favorite-swatch-D97706');
    expect(favSwatch).toBeInTheDocument();

    // Select favorite
    fireEvent.click(favSwatch);
    expect(selectColorMock).toHaveBeenCalledWith('#D97706');

    // Remove favorite
    const removeBtn = screen.getByTestId('remove-favorite-D97706');
    fireEvent.click(removeBtn);
    expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#D97706');
  });

  // ── 7. CUSTOM TAB: Individual Colors & Duotone Pairs ──────────────────────
  it('allows saving custom colors and paired duotone combinations', () => {
    const applyPairMock = vi.fn();

    render(
      <DynamicPaletteMatrix
        mode="duotone"
        selectedHex="#FF5733"
        onSelectColor={vi.fn()}
        onApplyDuotonePair={applyPairMock}
      />
    );

    fireEvent.click(screen.getByTestId('palette-tab-custom'));

    // 1. Save current color #FF5733 as custom swatch
    const saveColorBtn = screen.getByTestId('palette-save-custom-color-btn');
    fireEvent.click(saveColorBtn);

    const savedSwatches = useColorTreatmentStore.getState().savedSwatches;
    expect(savedSwatches.some((s) => s.hex === '#FF5733')).toBe(true);

    const customSwatch = screen.getByTestId('custom-swatch-FF5733');
    expect(customSwatch).toBeInTheDocument();

    // 2. Save paired Duotone combination
    const savePairBtn = screen.getByTestId('palette-save-duotone-pair-btn');
    fireEvent.click(savePairBtn);

    const savedPairs = useColorTreatmentStore.getState().savedDuotonePairs;
    expect(savedPairs.length).toBe(1);
    expect(savedPairs[0].shadowColor).toBe('#1A1829');
    expect(savedPairs[0].highlightColor).toBe('#F4E8D0');

    // 3. Click saved pair to apply both colors
    const pairItem = screen.getByText(/#1A1829/i);
    fireEvent.click(pairItem);
    expect(applyPairMock).toHaveBeenCalledWith('#1A1829', '#F4E8D0');

    // 4. Delete saved duotone pair
    const removePairBtn = screen.getByTestId(`remove-duotone-pair-${savedPairs[0].id}`);
    fireEvent.click(removePairBtn);
    expect(useColorTreatmentStore.getState().savedDuotonePairs.length).toBe(0);
  });

  // ── 8. KEYBOARD NAVIGATION & INTERACTION ─────────────────────────────────
  it('supports arrow-key navigation and Enter to select', () => {
    const selectColorMock = vi.fn();
    const closeMock = vi.fn();

    render(
      <DynamicPaletteMatrix
        mode="monochrome"
        selectedHex="#829CB8"
        onSelectColor={selectColorMock}
        onClose={closeMock}
      />
    );

    const grid = screen.getByTestId('monochrome-palette-grid');

    // Arrow navigation
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: 'Enter' });

    expect(selectColorMock).toHaveBeenCalled();

    // Escape to close
    fireEvent.keyDown(grid, { key: 'Escape' });
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});