import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AdjustmentPanel } from './AdjustmentPanel';
import { useFilterStore } from '../../stores/filterStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('AdjustmentPanel Component', () => {
  let rafCallback: FrameRequestCallback | null = null;

  beforeEach(() => {
    useFilterStore.getState().resetFilter();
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

  it('renders all 10 adjustment sliders', () => {
    render(<AdjustmentPanel />);

    expect(screen.getByRole('slider', { name: /FILTER INTENSITY/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /EXPOSURE/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /CONTRAST/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /HIGHLIGHTS/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /SHADOWS/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /BLACKS TRIM/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /WHITES TRIM/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /GRAIN AMOUNT/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /VIGNETTE/i })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /SHARPNESS/i })).toBeInTheDocument();
  });

  it('throttles updates to one per rAF when slider changes', () => {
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

  it('resets all adjustments to filter defaults when clicking RESET', () => {
    render(<AdjustmentPanel />);

    act(() => {
      useFilterStore.getState().setAdjustmentOverrides({
        intensity: 50,
        exposure: 0.8,
        contrast: 25,
        grain: 20,
      });
    });

    const resetBtn = screen.getByTestId('reset-adjustments-btn');
    act(() => {
      fireEvent.click(resetBtn);
    });

    expect(useFilterStore.getState().adjustmentOverrides).toEqual(DEFAULT_ADJUSTMENT_VALUES);
  });

  it('calls onClose callback when clicking close button', () => {
    const onCloseMock = vi.fn();
    render(<AdjustmentPanel onClose={onCloseMock} />);

    const closeBtn = screen.getByTestId('close-adjustments-btn');
    fireEvent.click(closeBtn);

    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });
});
