import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Slider } from './Slider';

describe('Slider Component', () => {
  const onChangeMock = vi.fn();

  it('renders with accessible ARIA attributes and labels', () => {
    render(
      <Slider
        id="test-slider"
        label="EXPOSURE"
        value={0.5}
        min={-1}
        max={1}
        step={0.1}
        unit=" EV"
        onChange={onChangeMock}
      />
    );

    const slider = screen.getByRole('slider', { name: /EXPOSURE/i });
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveAttribute('aria-valuemin', '-1');
    expect(slider).toHaveAttribute('aria-valuemax', '1');
    expect(slider).toHaveAttribute('aria-valuenow', '0.5');

    expect(screen.getByTestId('slider-value-test-slider')).toHaveTextContent('+0.5 EV');
  });

  it('handles keyboard navigation keys (Home, End, PageUp, PageDown)', () => {
    render(
      <Slider
        id="contrast-slider"
        label="CONTRAST"
        value={0}
        min={-50}
        max={50}
        step={1}
        onChange={onChangeMock}
      />
    );

    const slider = screen.getByRole('slider', { name: /CONTRAST/i });

    // Home -> min (-50)
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(onChangeMock).toHaveBeenCalledWith(-50);

    // End -> max (50)
    fireEvent.keyDown(slider, { key: 'End' });
    expect(onChangeMock).toHaveBeenCalledWith(50);

    // PageUp -> value + (max-min)/5 = 0 + 20 = 20
    fireEvent.keyDown(slider, { key: 'PageUp' });
    expect(onChangeMock).toHaveBeenCalledWith(20);

    // PageDown -> value - (max-min)/5 = 0 - 20 = -20
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(onChangeMock).toHaveBeenCalledWith(-20);
  });

  it('triggers onChange when value changes', () => {
    render(
      <Slider
        id="grain-slider"
        label="GRAIN"
        value={50}
        min={0}
        max={100}
        unit="%"
        onChange={onChangeMock}
      />
    );

    const slider = screen.getByRole('slider', { name: /GRAIN/i });
    fireEvent.change(slider, { target: { value: '75' } });

    expect(onChangeMock).toHaveBeenCalledWith(75);
  });
});
