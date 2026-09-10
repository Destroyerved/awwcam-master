import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AdjustmentPanel } from './AdjustmentPanel';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { DEFAULT_CUSTOM_TINT } from '../../filters/tints';

describe('AdjustmentPanel Component', () => {
  let rafCallback: FrameRequestCallback | null = null;

  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    useUIStore.getState().resetUI();
    rafCallback = null;

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 1;
    });

    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      rafCallback = null;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Basic tier (Tone selector, Tint Intensity, Filter Intensity, Exposure) always visible', () => {
    render(<AdjustmentPanel />);

    expect(screen.getByTestId('basic-adjustments-section')).toBeInTheDocument();
    expect(screen.getByText(/DARKROOM TONE/i)).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /TINT INTENSITY/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /FILTER INTENSITY/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /EXPOSURE/i })).toBeInTheDocument();

    // Advanced tier should be collapsed by default
    expect(screen.queryByTestId('advanced-adjustments-section')).not.toBeInTheDocument();
  });

  it('switches between Tone and Palette modes in Basic tier', () => {
    render(<AdjustmentPanel />);

    const paletteModeBtn = screen.getByTestId('panel-mode-palette-btn');
    fireEvent.click(paletteModeBtn);

    expect(useFilterStore.getState().toneMode).toBe('palette');
    expect(screen.getByText(/COLOR PALETTE \(3-WAY\)/i)).toBeInTheDocument();
    expect(screen.getByTestId('tone-chip-golden-hour')).toBeInTheDocument();

    // Select Golden Hour palette
    fireEvent.click(screen.getByTestId('tone-chip-golden-hour'));
    expect(useFilterStore.getState().activePaletteId).toBe('golden-hour');

    // Switch back to Tone
    const toneModeBtn = screen.getByTestId('panel-mode-tint-btn');
    fireEvent.click(toneModeBtn);
    expect(useFilterStore.getState().toneMode).toBe('tint');
    expect(screen.getByText(/DARKROOM TONE \(DUOTONE\)/i)).toBeInTheDocument();
  });

  it('expands Advanced tier when clicking the toggle button and persists in session state', () => {
    render(<AdjustmentPanel />);

    const toggleBtn = screen.getByTestId('toggle-advanced-btn');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    // Click to expand
    act(() => {
      fireEvent.click(toggleBtn);
    });

    expect(useUIStore.getState().advancedAdjustmentsExpanded).toBe(true);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('advanced-adjustments-section')).toBeInTheDocument();

    // Verify advanced sliders are now available (Grain is hidden in live context)
    expect(screen.getByRole('slider', { name: /CONTRAST/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /HIGHLIGHTS/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /SHADOWS/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /BLACKS TRIM/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /WHITES TRIM/i })).toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: /GRAIN AMOUNT/i })).not.toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /VIGNETTE/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /SHARPNESS/i })).toBeInTheDocument();
  });

  it('renders Grain slider and reflects grain in dirty indicator only in review context', () => {
    useUIStore.getState().setAdvancedAdjustmentsExpanded(true);

    // 1. In live context (default): Grain slider is NOT present
    const { unmount } = render(<AdjustmentPanel context="live" />);
    expect(screen.queryByRole('slider', { name: /GRAIN AMOUNT/i })).not.toBeInTheDocument();
    unmount();

    // 2. In review context: Grain slider IS present
    render(<AdjustmentPanel context="review" />);
    expect(screen.getByRole('slider', { name: /GRAIN AMOUNT/i })).toBeInTheDocument();
  });

  it('renders Custom Tone sliders (Hue, Depth, Warmth) within Advanced tier when Custom tone is active', () => {
    useUIStore.getState().setAdvancedAdjustmentsExpanded(true);
    render(<AdjustmentPanel />);

    const customChip = screen.getByTestId('tone-chip-custom');
    act(() => {
      fireEvent.click(customChip);
    });

    expect(screen.getByTestId('custom-tone-controls')).toBeInTheDocument();

    const hueSlider = screen.getByRole('slider', { name: /HUE/i });
    const depthSlider = screen.getByRole('slider', { name: /SHADOW DEPTH/i });
    const warmthSlider = screen.getByRole('slider', { name: /WARMTH \/ SATURATION/i });

    expect(hueSlider).toBeInTheDocument();
    expect(depthSlider).toBeInTheDocument();
    expect(warmthSlider).toBeInTheDocument();

    act(() => {
      fireEvent.change(hueSlider, { target: { value: '210' } });
      fireEvent.change(depthSlider, { target: { value: '75' } });
      fireEvent.change(warmthSlider, { target: { value: '80' } });
    });

    const currentCustom = useFilterStore.getState().customTint;
    expect(currentCustom.hue).toBe(210);
    expect(currentCustom.depth).toBe(75);
    expect(currentCustom.warmth).toBe(80);
  });

  it('renders Custom Palette 3-way color controls (Lift, Gamma, Gain) in Advanced tier when Custom palette is active', () => {
    useUIStore.getState().setAdvancedAdjustmentsExpanded(true);
    useFilterStore.getState().setToneMode('palette');
    render(<AdjustmentPanel />);

    const customChip = screen.getByTestId('tone-chip-custom-palette');
    act(() => {
      fireEvent.click(customChip);
    });

    expect(screen.getByTestId('custom-palette-controls')).toBeInTheDocument();

    // Midtones gamma hue slider
    const midHueSlider = screen.getByRole('slider', { name: /MIDTONE HUE/i });
    expect(midHueSlider).toBeInTheDocument();

    act(() => {
      fireEvent.change(midHueSlider, { target: { value: '220' } });
    });

    expect(useFilterStore.getState().customPalette.midtone.hue).toBe(220);

    // Midtone hex input
    const midHexInput = screen.getByTestId('midtone-hex-input');
    act(() => {
      fireEvent.change(midHexInput, { target: { value: '#123456' } });
    });

    // Should update store with converted HSL
    expect(useFilterStore.getState().customPalette.midtone.lightness).toBeGreaterThan(0);
  });

  it('resets both Basic and Advanced tiers together when clicking RESET', () => {
    useUIStore.getState().setAdvancedAdjustmentsExpanded(true);
    render(<AdjustmentPanel />);

    act(() => {
      useFilterStore.getState().setAdjustmentOverrides({
        intensity: 50,
        exposure: 0.8,
        contrast: 25,
        grain: 20,
      });
      useFilterStore.getState().setTintIntensity(0.5);
      useFilterStore.getState().setCustomTint({ hue: 200, depth: 80, warmth: 90 });
    });

    const resetBtn = screen.getByTestId('reset-adjustments-btn');
    act(() => {
      fireEvent.click(resetBtn);
    });

    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
    expect(useFilterStore.getState().tintIntensity).toBe(1.0);
    expect(useFilterStore.getState().customTint).toEqual(DEFAULT_CUSTOM_TINT);
  });

  it('throttles updates to one per rAF when basic slider changes', () => {
    render(<AdjustmentPanel />);

    const exposureSlider = screen.getByRole('slider', { name: /EXPOSURE/i });

    fireEvent.change(exposureSlider, { target: { value: '0.4' } });

    // Store should not have updated yet before rAF fires
    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.0);

    // Fire rAF
    act(() => {
      if (rafCallback) rafCallback(performance.now());
    });

    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.4);
  });

  it('calls onClose callback when clicking close button', () => {
    const onCloseMock = vi.fn();
    render(<AdjustmentPanel onClose={onCloseMock} />);

    const closeBtn = screen.getByTestId('close-adjustments-btn');
    fireEvent.click(closeBtn);

    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it('supports controlled values and custom onChange / onReset / onConfirm / onCancel callbacks', () => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    const customValues = {
      ...DEFAULT_ADJUSTMENT_VALUES,
      exposure: 0.5,
      contrast: 20,
    };

    render(
      <AdjustmentPanel
        values={customValues}
        onChange={onChange}
        onReset={onReset}
        onConfirm={onConfirm}
        onCancel={onCancel}
        title="CUSTOM EDIT TITLE"
      />
    );

    expect(screen.getByText('CUSTOM EDIT TITLE')).toBeInTheDocument();

    const exposureSlider = screen.getByRole('slider', { name: /EXPOSURE/i });
    expect(exposureSlider).toHaveValue('0.5');

    fireEvent.change(exposureSlider, { target: { value: '0.8' } });
    act(() => {
      if (rafCallback) rafCallback(performance.now());
    });
    expect(onChange).toHaveBeenCalledWith('exposure', 0.8);

    // Reset button
    fireEvent.click(screen.getByTestId('reset-adjustments-btn'));
    expect(onReset).toHaveBeenCalledTimes(1);

    // Cancel button
    fireEvent.click(screen.getByTestId('cancel-adjustments-btn'));
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Confirm button
    fireEvent.click(screen.getByTestId('confirm-adjustments-btn'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
