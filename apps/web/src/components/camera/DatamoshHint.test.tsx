import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DatamoshHint } from './DatamoshHint';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';

describe('DatamoshHint Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUIStore.getState().setHasSeenDatamoshHint(false);
    useFilterStore.getState().setActivePhotoMode('datamosh');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders datamosh guidance hint when active and hasSeenDatamoshHint is false', () => {
    render(<DatamoshHint />);

    const hint = screen.getByTestId('datamosh-hint');
    expect(hint).toBeInTheDocument();
    expect(hint).toHaveTextContent('TIP: MOVE TO GENERATE CORRUPTION');
  });

  it('does not render when hasSeenDatamoshHint is true', () => {
    useUIStore.getState().setHasSeenDatamoshHint(true);
    const { container } = render(<DatamoshHint />);
    expect(container).toBeEmptyDOMElement();
  });

  it('does not render when active mode is not datamosh', () => {
    useFilterStore.getState().setActivePhotoMode('crt');
    const { container } = render(<DatamoshHint />);
    expect(container).toBeEmptyDOMElement();
  });

  it('dismisses when close button is clicked and calls onDismiss', () => {
    const onDismiss = vi.fn();
    render(<DatamoshHint onDismiss={onDismiss} />);

    const dismissBtn = screen.getByTestId('dismiss-datamosh-hint-btn');
    fireEvent.click(dismissBtn);

    expect(useUIStore.getState().hasSeenDatamoshHint).toBe(true);
    expect(onDismiss).toHaveBeenCalled();
  });

  it('auto-dismisses after 6.5 seconds', () => {
    render(<DatamoshHint />);

    expect(screen.getByTestId('datamosh-hint')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6500);
    });

    expect(useUIStore.getState().hasSeenDatamoshHint).toBe(true);
  });
});
