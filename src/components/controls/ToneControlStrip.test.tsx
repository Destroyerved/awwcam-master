import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ToneControlStrip, TONE_PARAMS } from './ToneControlStrip';
import { useFilterStore } from '../../stores/filterStore';
import { DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';

describe('ToneControlStrip Component', () => {
  beforeEach(() => {
    useFilterStore.setState({
      activeFilterId: 'classic',
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES },
    });
    vi.restoreAllMocks();
  });

  it('renders all parameter selection chips', () => {
    render(<ToneControlStrip />);

    TONE_PARAMS.forEach((param) => {
      const chip = screen.getByTestId(`tone-param-${param.key}`);
      expect(chip).toBeInTheDocument();
      expect(chip).toHaveTextContent(param.shortLabel);
    });
  });

  it('defaults to EXPOSURE parameter and renders precision slider', () => {
    render(<ToneControlStrip />);

    const expChip = screen.getByTestId('tone-param-exposure');
    expect(expChip).toHaveAttribute('data-active', 'true');

    expect(screen.getByTestId('tone-slider-container')).toBeInTheDocument();
    expect(screen.getByTestId('tone-slider-exposure')).toBeInTheDocument();
  });

  it('switches active parameter and displays corresponding slider when chip is clicked', () => {
    render(<ToneControlStrip />);

    const contrastChip = screen.getByTestId('tone-param-contrast');
    fireEvent.click(contrastChip);

    expect(contrastChip).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('tone-slider-contrast')).toBeInTheDocument();
  });

  it('updates adjustmentOverrides in filterStore and pushes shader update on slider interaction', () => {
    const rendererPushMock = vi.fn();
    render(<ToneControlStrip rendererPush={rendererPushMock} />);

    const slider = screen.getByTestId('tone-slider-exposure');
    fireEvent.change(slider, { target: { value: '25' } });
    fireEvent.pointerUp(slider, { target: { value: '25' } });

    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(25);
    expect(rendererPushMock).toHaveBeenCalled();
  });

  it('renders reset button when parameter is modified and resets value to 0 on click', () => {
    useFilterStore.setState({
      adjustmentOverrides: { ...DEFAULT_ADJUSTMENT_VALUES, exposure: 30 },
    });

    const rendererPushMock = vi.fn();
    render(<ToneControlStrip rendererPush={rendererPushMock} />);

    const resetBtn = screen.getByTestId('tone-param-reset-btn');
    expect(resetBtn).toBeInTheDocument();

    fireEvent.click(resetBtn);

    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0);
    expect(screen.queryByTestId('tone-param-reset-btn')).not.toBeInTheDocument();
  });

  it('renders RESET ALL button and resets all adjustments when clicked', () => {
    useFilterStore.setState({
      adjustmentOverrides: {
        ...DEFAULT_ADJUSTMENT_VALUES,
        exposure: 25,
        contrast: 15,
        vignette: 50,
      },
    });

    const rendererPushMock = vi.fn();
    render(<ToneControlStrip rendererPush={rendererPushMock} />);

    const resetAllBtn = screen.getByTestId('tone-reset-all-btn');
    expect(resetAllBtn).toBeInTheDocument();

    fireEvent.click(resetAllBtn);

    expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0);
    expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(0);
    expect(useFilterStore.getState().adjustmentOverrides.vignette).toBe(100);
    expect(rendererPushMock).toHaveBeenCalled();
  });
});
