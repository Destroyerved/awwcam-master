import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FirstTimeHint } from './FirstTimeHint';
import { useUIStore } from '../../stores/uiStore';

describe('FirstTimeHint Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUIStore.getState().resetUI();
    useUIStore.getState().setHasSeenFirstTimeHint(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders hint banner when hasSeenFirstTimeHint is false', () => {
    render(<FirstTimeHint />);
    expect(screen.getByTestId('first-time-hint')).toBeInTheDocument();
    expect(
      screen.getByText(/TIP: SWIPE OR TAP BELOW TO SWITCH FILM LOOKS & DARKROOM TONES/i)
    ).toBeInTheDocument();
  });

  it('does not render when hasSeenFirstTimeHint is true', () => {
    useUIStore.getState().setHasSeenFirstTimeHint(true);
    const { container } = render(<FirstTimeHint />);
    expect(container.firstChild).toBeNull();
  });

  it('dismisses when clicking close button and updates store', () => {
    const onDismiss = vi.fn();
    render(<FirstTimeHint onDismiss={onDismiss} />);

    const closeBtn = screen.getByTestId('dismiss-first-time-hint-btn');
    fireEvent.click(closeBtn);

    expect(useUIStore.getState().hasSeenFirstTimeHint).toBe(true);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('first-time-hint')).not.toBeInTheDocument();
  });

  it('auto-dismisses after 6.5s timeout', () => {
    render(<FirstTimeHint />);
    expect(screen.getByTestId('first-time-hint')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6600);
    });

    expect(useUIStore.getState().hasSeenFirstTimeHint).toBe(true);
    expect(screen.queryByTestId('first-time-hint')).not.toBeInTheDocument();
  });
});
