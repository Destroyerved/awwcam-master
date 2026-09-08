import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimerControl } from './TimerControl';
import { useCaptureStore } from '../../stores/captureStore';

describe('TimerControl Component', () => {
  beforeEach(() => {
    useCaptureStore.setState({ timerMode: 0 });
  });

  it('renders all timer options (OFF, 3S, 5S, 10S)', () => {
    render(<TimerControl />);

    expect(screen.getByTestId('timer-btn-0')).toHaveTextContent('OFF');
    expect(screen.getByTestId('timer-btn-3')).toHaveTextContent('3S');
    expect(screen.getByTestId('timer-btn-5')).toHaveTextContent('5S');
    expect(screen.getByTestId('timer-btn-10')).toHaveTextContent('10S');
  });

  it('marks default 0 as active', () => {
    render(<TimerControl />);

    const offBtn = screen.getByTestId('timer-btn-0');
    expect(offBtn).toHaveAttribute('aria-checked', 'true');
    expect(offBtn).toHaveClass('font-bold');
  });

  it('updates captureStore when selecting a timer option', () => {
    const onClose = vi.fn();
    render(<TimerControl onClose={onClose} />);

    const btn5 = screen.getByTestId('timer-btn-5');
    fireEvent.click(btn5);

    expect(useCaptureStore.getState().timerMode).toBe(5);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('navigates with keyboard arrows and escapes with Escape key', () => {
    const onClose = vi.fn();
    render(<TimerControl onClose={onClose} />);

    const container = screen.getByTestId('timer-control');

    // ArrowRight -> 3
    fireEvent.keyDown(container, { key: 'ArrowRight' });
    expect(useCaptureStore.getState().timerMode).toBe(3);

    // ArrowRight -> 5
    fireEvent.keyDown(container, { key: 'ArrowRight' });
    expect(useCaptureStore.getState().timerMode).toBe(5);

    // ArrowLeft -> 3
    fireEvent.keyDown(container, { key: 'ArrowLeft' });
    expect(useCaptureStore.getState().timerMode).toBe(3);

    // Escape closes
    fireEvent.keyDown(container, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
