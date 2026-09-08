import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CountdownOverlay } from './CountdownOverlay';
import { useCaptureStore } from '../../stores/captureStore';

describe('CountdownOverlay Component', () => {
  beforeEach(() => {
    useCaptureStore.setState({
      flowState: 'idle',
      countdownRemaining: 0,
    });
  });

  it('renders nothing when flowState is idle', () => {
    const { container } = render(<CountdownOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when countdownRemaining is 0', () => {
    useCaptureStore.setState({
      flowState: 'counting_down',
      countdownRemaining: 0,
    });

    const { container } = render(<CountdownOverlay />);
    expect(container.firstChild).toBeNull();
  });

  it('renders large tabular numeral during countdown (>1s) in near-white', () => {
    useCaptureStore.setState({
      flowState: 'counting_down',
      countdownRemaining: 3,
    });

    render(<CountdownOverlay />);

    const numeral = screen.getByTestId('countdown-numeral');
    expect(numeral).toBeInTheDocument();
    expect(numeral).toHaveTextContent('3');
    expect(numeral).toHaveClass('font-tabular');
    expect(numeral).toHaveClass('text-gray-50');
    expect(numeral).toHaveClass('motion-reduce:animate-none');
    expect(screen.getByText('TAP SHUTTER TO CANCEL')).toBeInTheDocument();
  });

  it('switches numeral and subtext to accent color (#E8492A) on final second (1s)', () => {
    useCaptureStore.setState({
      flowState: 'counting_down',
      countdownRemaining: 1,
    });

    render(<CountdownOverlay />);

    const numeral = screen.getByTestId('countdown-numeral');
    expect(numeral).toHaveTextContent('1');
    expect(numeral).toHaveClass('text-accent');
    expect(screen.getByText('HOLD STEADY')).toBeInTheDocument();
  });
});
