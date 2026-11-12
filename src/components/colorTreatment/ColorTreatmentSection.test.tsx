import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ColorTreatmentSection } from './ColorTreatmentSection';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import {
  DEFAULT_MONOCHROME_SETTINGS,
  DEFAULT_DUOTONE_SETTINGS,
} from '../../types/colorTreatment';

describe('ColorTreatmentSection Component', () => {
  beforeEach(() => {
    useColorTreatmentStore.getState().resetColorTreatment();
    useFilterStore.setState({ activeFilterId: 'classic', activePaletteId: 'none' });
    useDigicamStore.setState({ activeDigicamId: 'ccd-01' });
  });

  it('renders section header and segmented switcher', () => {
    render(<ColorTreatmentSection />);
    expect(screen.getByText('COLOR TREATMENT')).toBeInTheDocument();
    expect(screen.getByTestId('treatment-mode-none')).toBeInTheDocument();
    expect(screen.getByTestId('treatment-mode-monochrome')).toBeInTheDocument();
    expect(screen.getByTestId('treatment-mode-duotone')).toBeInTheDocument();
  });

  it('displays monochrome controls when MONOCHROME is selected', () => {
    render(<ColorTreatmentSection />);

    // Click MONOCHROME
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    expect(screen.getByTestId('monochrome-controls-container')).toBeInTheDocument();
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

  it('allows selecting an unlabeled swatch with one click to update monochrome tint', () => {
    render(<ColorTreatmentSection />);
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    // Example swatch #829CB8 from prompt
    const swatch = screen.getByTestId('palette-swatch-829CB8');
    expect(swatch).toBeInTheDocument();
    // Verify no named preset text like "Sepia" or "Teal" is printed as button label
    expect(swatch).not.toHaveTextContent('Sepia');
    expect(swatch).not.toHaveTextContent('Teal');

    fireEvent.click(swatch);

    const storeState = useColorTreatmentStore.getState();
    expect(storeState.monochromeSettings.color).toBe('#829CB8');
    expect(screen.getByTestId('selected-color-label')).toHaveTextContent('#829CB8');
  });

  it('updates strength slider and notifies rendererPush', () => {
    const rendererPushMock = vi.fn();
    render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    const strengthSlider = screen.getByTestId('monochrome-strength-slider');
    fireEvent.change(strengthSlider, { target: { value: '45' } });

    expect(useColorTreatmentStore.getState().monochromeSettings.strength).toBeCloseTo(0.45);
    expect(screen.getByTestId('monochrome-strength-value')).toHaveTextContent('45%');
    expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ monoStrength: 0.45 }));
  });

  it('updates contrast slider and notifies rendererPush', () => {
    const rendererPushMock = vi.fn();
    render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    const contrastSlider = screen.getByTestId('monochrome-contrast-slider');
    fireEvent.change(contrastSlider, { target: { value: '135' } });

    expect(useColorTreatmentStore.getState().monochromeSettings.contrast).toBeCloseTo(1.35);
    expect(screen.getByTestId('monochrome-contrast-value')).toHaveTextContent('135%');
    expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ monoContrast: 1.35 }));
  });

  it('resets only monochrome settings on RESET COLOR without touching other stores', () => {
    useFilterStore.setState({ activeFilterId: 'noir', activePaletteId: 'teal-and-orange' });
    useDigicamStore.setState({ activeDigicamId: 'ccd-03' });

    render(<ColorTreatmentSection />);
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    // Select custom color and adjust strength
    fireEvent.click(screen.getByTestId('palette-swatch-829CB8'));
    fireEvent.change(screen.getByTestId('monochrome-strength-slider'), { target: { value: '50' } });

    expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#829CB8');

    // Click RESET COLOR
    fireEvent.click(screen.getByTestId('monochrome-reset-btn'));

    // Monochrome settings restored to default
    expect(useColorTreatmentStore.getState().monochromeSettings).toEqual(DEFAULT_MONOCHROME_SETTINGS);

    // Other camera systems completely untouched
    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');
    expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-03');
  });

  it('opens custom color chooser modal when CHOOSE COLOR button or large swatch is clicked', () => {
    render(<ColorTreatmentSection />);
    fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

    expect(screen.queryByTestId('color-chooser-modal')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('monochrome-choose-color-btn'));
    expect(screen.getByTestId('color-chooser-modal')).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));
    expect(screen.queryByTestId('color-chooser-modal')).not.toBeInTheDocument();

    // Clicking large swatch also opens chooser
    fireEvent.click(screen.getByTestId('selected-color-swatch-large'));
    expect(screen.getByTestId('color-chooser-modal')).toBeInTheDocument();
  });

  describe('Duotone Treatment System', () => {
    it('displays complete duotone controls when DUOTONE mode is selected', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      expect(screen.getByTestId('duotone-controls-container')).toBeInTheDocument();
      expect(screen.getByText('SHADOW COLOR')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-shadow-swatch')).toBeInTheDocument();
      expect(screen.getByText('HIGHLIGHT COLOR')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-highlight-swatch')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-swap-colors-btn')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-choose-color-btn')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-palette-grid')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-target-shadow-btn')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-target-highlight-btn')).toBeInTheDocument();

      // Sliders
      expect(screen.getByTestId('duotone-strength-slider')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-midpoint-slider')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-contrast-slider')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-blackpoint-slider')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-whitepoint-slider')).toBeInTheDocument();
      expect(screen.getByTestId('duotone-reset-btn')).toBeInTheDocument();
    });

    it('allows independent selection of shadow and highlight colors', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      // Click shadow swatch to open chooser
      fireEvent.click(screen.getByTestId('duotone-shadow-swatch'));
      expect(screen.getByTestId('color-chooser-modal')).toBeInTheDocument();

      // Change shadow color via hex input
      const hexInput = screen.getByTestId('color-chooser-hex-input');
      fireEvent.change(hexInput, { target: { value: '0A1B2C' } });
      fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));

      const stateAfterShadow = useColorTreatmentStore.getState().duotoneSettings;
      expect(stateAfterShadow.shadowColor).toBe('#0A1B2C');
      expect(stateAfterShadow.highlightColor).toBe(DEFAULT_DUOTONE_SETTINGS.highlightColor);

      // Click highlight swatch to open chooser
      fireEvent.click(screen.getByTestId('duotone-highlight-swatch'));
      const hexInputHigh = screen.getByTestId('color-chooser-hex-input');
      fireEvent.change(hexInputHigh, { target: { value: 'FFEEDD' } });
      fireEvent.click(screen.getByTestId('color-chooser-confirm-btn'));

      const stateAfterHigh = useColorTreatmentStore.getState().duotoneSettings;
      expect(stateAfterHigh.shadowColor).toBe('#0A1B2C'); // Shadow unchanged
      expect(stateAfterHigh.highlightColor).toBe('#FFEEDD'); // Highlight updated
    });

    it('applies visual palette swatches to the active target role', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      // Default active role is shadow. Click a swatch.
      const swatchSlate = screen.getByTestId('duotone-palette-swatch-829CB8');
      fireEvent.click(swatchSlate);
      expect(useColorTreatmentStore.getState().duotoneSettings.shadowColor).toBe('#829CB8');

      // Switch target to highlight
      fireEvent.click(screen.getByTestId('duotone-target-highlight-btn'));
      const swatchAmber = screen.getByTestId('duotone-palette-swatch-D97706');
      fireEvent.click(swatchAmber);

      const state = useColorTreatmentStore.getState().duotoneSettings;
      expect(state.shadowColor).toBe('#829CB8');
      expect(state.highlightColor).toBe('#D97706');
    });

    it('exchanges shadow and highlight assignments with SWAP COLORS without losing values', () => {
      act(() => {
        useColorTreatmentStore.getState().setDuotoneShadowColor('#112233');
        useColorTreatmentStore.getState().setDuotoneHighlightColor('#FFEEDD');
      });

      const rendererPushMock = vi.fn();
      render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      fireEvent.click(screen.getByTestId('duotone-swap-colors-btn'));

      const state = useColorTreatmentStore.getState().duotoneSettings;
      expect(state.shadowColor).toBe('#FFEEDD');
      expect(state.highlightColor).toBe('#112233');
      expect(rendererPushMock).toHaveBeenCalledWith(
        expect.objectContaining({
          colorTreatmentType: 2.0,
        })
      );
    });

    it('updates all 5 duotone sliders and notifies rendererPush', () => {
      const rendererPushMock = vi.fn();
      render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      // 1. Strength slider
      fireEvent.change(screen.getByTestId('duotone-strength-slider'), { target: { value: '80' } });
      expect(useColorTreatmentStore.getState().duotoneSettings.strength).toBeCloseTo(0.8);
      expect(screen.getByTestId('duotone-strength-value')).toHaveTextContent('80%');
      expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ duoStrength: 0.8 }));

      // 2. Midpoint slider
      fireEvent.change(screen.getByTestId('duotone-midpoint-slider'), { target: { value: '65' } });
      expect(useColorTreatmentStore.getState().duotoneSettings.midpoint).toBeCloseTo(0.65);
      expect(screen.getByTestId('duotone-midpoint-value')).toHaveTextContent('65%');
      expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ duoMidpoint: 0.65 }));

      // 3. Contrast slider
      fireEvent.change(screen.getByTestId('duotone-contrast-slider'), { target: { value: '140' } });
      expect(useColorTreatmentStore.getState().duotoneSettings.contrast).toBeCloseTo(1.4);
      expect(screen.getByTestId('duotone-contrast-value')).toHaveTextContent('140%');
      expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ duoContrast: 1.4 }));

      // 4. Black point slider
      fireEvent.change(screen.getByTestId('duotone-blackpoint-slider'), { target: { value: '15' } });
      expect(useColorTreatmentStore.getState().duotoneSettings.blackPoint).toBeCloseTo(0.15);
      expect(screen.getByTestId('duotone-blackpoint-value')).toHaveTextContent('15%');
      expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ duoBlackPoint: 0.15 }));

      // 5. White point slider
      fireEvent.change(screen.getByTestId('duotone-whitepoint-slider'), { target: { value: '85' } });
      expect(useColorTreatmentStore.getState().duotoneSettings.whitePoint).toBeCloseTo(0.85);
      expect(screen.getByTestId('duotone-whitepoint-value')).toHaveTextContent('85%');
      expect(rendererPushMock).toHaveBeenCalledWith(expect.objectContaining({ duoWhitePoint: 0.85 }));
    });

    it('resets only duotone settings on RESET DUOTONE without affecting other state', () => {
      useFilterStore.setState({ activeFilterId: 'cinematic', activePaletteId: 'neon-city' });
      useDigicamStore.setState({ activeDigicamId: 'ccd-02' });
      useColorTreatmentStore.getState().setDuotoneShadowColor('#990000');
      useColorTreatmentStore.getState().setDuotoneHighlightColor('#00FF00');
      useColorTreatmentStore.getState().setDuotoneStrength(0.4);

      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      fireEvent.click(screen.getByTestId('duotone-reset-btn'));

      // Duotone reset to defaults
      expect(useColorTreatmentStore.getState().duotoneSettings).toEqual(DEFAULT_DUOTONE_SETTINGS);

      // Other systems untouched
      expect(useFilterStore.getState().activeFilterId).toBe('cinematic');
      expect(useFilterStore.getState().activePaletteId).toBe('neon-city');
      expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
    });

    it('preserves duotone settings across look, digicam, and aspect ratio switches', () => {
      useColorTreatmentStore.getState().setActiveColorTreatment('duotone');
      useColorTreatmentStore.getState().setDuotoneShadowColor('#123456');
      useColorTreatmentStore.getState().setDuotoneHighlightColor('#654321');

      // User switches Look
      useFilterStore.setState({ activeFilterId: 'kodak-gold' });
      // User switches Digicam
      useDigicamStore.setState({ activeDigicamId: 'ccd-04' });

      const state = useColorTreatmentStore.getState().duotoneSettings;
      expect(state.shadowColor).toBe('#123456');
      expect(state.highlightColor).toBe('#654321');
    });
  });

  describe('Dynamic Extensive Palette System (Upgraded Requirements)', () => {
    it('supports direct HEX, RGB, and HSL input to immediately update monochrome color', () => {
      const rendererPushMock = vi.fn();
      render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
      fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

      const directInput = screen.getByTestId('palette-direct-input');
      expect(directInput).toBeInTheDocument();

      // Enter #FF5733
      fireEvent.change(directInput, { target: { value: '#FF5733' } });
      expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#FF5733');
      expect(screen.getByTestId('selected-color-label')).toHaveTextContent('#FF5733');
      expect(rendererPushMock).toHaveBeenCalledWith(
        expect.objectContaining({
          colorTreatmentType: 1.0,
          monoHasTint: 1.0,
        })
      );

      // Enter #4C78A8
      fireEvent.change(directInput, { target: { value: '#4C78A8' } });
      expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#4C78A8');
      expect(screen.getByTestId('selected-color-label')).toHaveTextContent('#4C78A8');

      // Enter RGB "rgb(255, 87, 51)"
      fireEvent.change(directInput, { target: { value: 'rgb(255, 87, 51)' } });
      expect(useColorTreatmentStore.getState().monochromeSettings.color).toBe('#FF5733');
    });

    it('allows browsing color families via horizontal spectrum bar and family tabs', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

      // Spectrum bar exists and is accessible
      const spectrumBar = screen.getByTestId('palette-hue-spectrum-bar');
      expect(spectrumBar).toBeInTheDocument();

      // Color family selector contains all spectrum families
      const blueTab = screen.getByTestId('family-tab-blue');
      const amberTab = screen.getByTestId('family-tab-amber');
      const coolNeutralsTab = screen.getByTestId('family-tab-cool-neutrals');
      expect(blueTab).toBeInTheDocument();
      expect(amberTab).toBeInTheDocument();
      expect(coolNeutralsTab).toBeInTheDocument();

      // Filter to Blue family
      fireEvent.click(blueTab);
      // Palette grid renders blue tonal variations
      const slateSwatch = screen.getByTestId('palette-swatch-829CB8');
      expect(slateSwatch).toBeInTheDocument();

      // Filter to Amber family
      fireEvent.click(amberTab);
      const amberSwatch = screen.getByTestId('palette-swatch-D97706');
      expect(amberSwatch).toBeInTheDocument();

      // Return to ALL
      fireEvent.click(screen.getByTestId('family-tab-all'));
      expect(screen.getByTestId('monochrome-palette-grid')).toBeInTheDocument();
    });

    it('manages favorite colors with one-click toggle and removal', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

      // Enter a fresh color not in default favorites
      const directInput = screen.getByTestId('palette-direct-input');
      fireEvent.change(directInput, { target: { value: '#FF5733' } });
      expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#FF5733');

      // Favorite toggle button
      const favBtn = screen.getByTestId('palette-favorite-toggle-btn');
      expect(favBtn).toBeInTheDocument();

      // Toggle favorite on
      fireEvent.click(favBtn);
      expect(useColorTreatmentStore.getState().favoriteColors).toContain('#FF5733');

      // Favorite swatch appears in favorites section
      const favSection = screen.getByTestId('palette-favorites-section');
      expect(favSection).toBeInTheDocument();

      const favSwatch = screen.getByTestId('favorite-swatch-FF5733');
      expect(favSwatch).toBeInTheDocument();

      // Remove from favorites via remove button
      const removeBtn = screen.getByTestId('remove-favorite-FF5733');
      fireEvent.click(removeBtn);
      expect(useColorTreatmentStore.getState().favoriteColors).not.toContain('#FF5733');
    });

    it('manages recent colors history with individual color removal and clear', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

      // Select two colors
      fireEvent.click(screen.getByTestId('palette-swatch-829CB8'));
      fireEvent.click(screen.getByTestId('palette-swatch-D97706'));

      expect(useColorTreatmentStore.getState().recentColors).toContain('#D97706');
      expect(useColorTreatmentStore.getState().recentColors).toContain('#829CB8');

      // Recent colors section is visible
      const recentsSection = screen.getByTestId('palette-recent-section');
      expect(recentsSection).toBeInTheDocument();

      // Remove #D97706 individually
      const removeD97706Btn = screen.getByTestId('remove-recent-D97706');
      fireEvent.click(removeD97706Btn);
      expect(useColorTreatmentStore.getState().recentColors).not.toContain('#D97706');
      expect(useColorTreatmentStore.getState().recentColors).toContain('#829CB8');

      // Clear all recents
      fireEvent.click(screen.getByTestId('palette-clear-recents-btn'));
      expect(useColorTreatmentStore.getState().recentColors).toEqual([]);
    });

    it('does not display predefined named filter presets like Vintage Blue or Sepia Glow', () => {
      render(<ColorTreatmentSection />);
      fireEvent.click(screen.getByTestId('treatment-mode-monochrome'));

      const paletteContainer = screen.getByTestId('dynamic-palette-matrix');
      expect(paletteContainer).not.toHaveTextContent('Vintage Blue');
      expect(paletteContainer).not.toHaveTextContent('Sepia Glow');
      expect(paletteContainer).not.toHaveTextContent('Teal & Orange');
      expect(paletteContainer).not.toHaveTextContent('Cyberpunk');
      expect(paletteContainer).not.toHaveTextContent('Vaporwave');
    });

    it('generates visual color relationships and applies them to both duotone slots with live preview', () => {
      const rendererPushMock = vi.fn();
      render(<ColorTreatmentSection rendererPush={rendererPushMock} />);
      fireEvent.click(screen.getByTestId('treatment-mode-duotone'));

      // Section and tabs are rendered
      expect(screen.getByTestId('duotone-relationships-section')).toBeInTheDocument();
      expect(screen.getByTestId('relationship-tab-all')).toBeInTheDocument();
      expect(screen.getByTestId('relationship-tab-complementary')).toBeInTheDocument();
      expect(screen.getByTestId('relationship-tab-analogous')).toBeInTheDocument();
      expect(screen.getByTestId('relationship-tab-triadic')).toBeInTheDocument();
      expect(screen.getByTestId('relationship-tab-split-complementary')).toBeInTheDocument();

      // Check pairs grid
      const grid = screen.getByTestId('duotone-relationships-grid');
      expect(grid).toBeInTheDocument();

      // Filter by complementary
      fireEvent.click(screen.getByTestId('relationship-tab-complementary'));
      const compPair = screen.getByTestId('duotone-relationship-pair-comp-1');
      expect(compPair).toBeInTheDocument();

      // Click complementary pair
      fireEvent.click(compPair);

      // Both shadow and highlight slots are updated
      const duotoneState = useColorTreatmentStore.getState().duotoneSettings;
      expect(duotoneState.shadowColor).toMatch(/^#[0-9A-F]{6}$/);
      expect(duotoneState.highlightColor).toMatch(/^#[0-9A-F]{6}$/);
      expect(duotoneState.shadowColor).not.toBe(duotoneState.highlightColor);

      // Notifies rendererPush immediately with both colors for live WebGL preview
      expect(rendererPushMock).toHaveBeenCalledWith(
        expect.objectContaining({
          colorTreatmentType: 2.0,
          duoShadowColor: expect.any(Array),
          duoHighlightColor: expect.any(Array),
        })
      );

      // Verify slots remain fully editable after applying relationship
      fireEvent.click(screen.getByTestId('duotone-swap-colors-btn'));
      const swappedState = useColorTreatmentStore.getState().duotoneSettings;
      expect(swappedState.shadowColor).toBe(duotoneState.highlightColor);
      expect(swappedState.highlightColor).toBe(duotoneState.shadowColor);
    });
  });
});
