import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TerminalLanding } from './TerminalLanding';
import { useUIStore } from '../../stores/uiStore';

describe('TerminalLanding Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useUIStore.getState().resetUI();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const stepTimers = (count: number, ms = 20) => {
    for (let i = 0; i < count; i++) {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
    }
  };

  it('renders strict B&W terminal with 4 accent swatches, ctOS badge, and controls', () => {
    render(<TerminalLanding onEnterCamera={vi.fn()} />);

    const landing = screen.getByTestId('terminal-landing');
    expect(landing).toBeInTheDocument();
    expect(landing).toHaveStyle({ backgroundColor: '#000000' });

    // Check accent swatches
    expect(screen.getByTestId('terminal-accent-swatches')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-accent-cyan')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-accent-amber')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-accent-red')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-accent-green')).toBeInTheDocument();

    expect(screen.getByTestId('terminal-theme-toggle-btn')).toHaveTextContent('THEME: CYAN');
    expect(screen.getByTestId('terminal-skip-btn')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-dont-show-again-checkbox')).toBeInTheDocument();
  });

  it('progresses typewriter sequence across boot lines in crisp light gray text', () => {
    render(<TerminalLanding onEnterCamera={vi.fn()} />);

    // Advance 5 steps so first line receives initial chars
    stepTimers(5, 20);

    const firstLine = screen.getByTestId('terminal-log-line-0');
    expect(firstLine).toBeInTheDocument();
    expect(firstLine.textContent).toContain('>>');

    // Advance enough steps to complete entire boot sequence
    stepTimers(500, 50);

    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-boot-complete', 'true');
    expect(screen.getByTestId('terminal-access-prompt')).toHaveTextContent('ACCESS OPTICAL FEED');
  });

  it('immediately skips boot sequence when clicking skip button', () => {
    render(<TerminalLanding onEnterCamera={vi.fn()} />);

    const skipBtn = screen.getByTestId('terminal-skip-btn');
    fireEvent.click(skipBtn);

    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-boot-complete', 'true');
    expect(screen.getByTestId('terminal-access-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('terminal-skip-btn')).not.toBeInTheDocument();
  });

  it('switches accent colors when clicking accent swatches', () => {
    const onAccentChangeMock = vi.fn();
    render(<TerminalLanding onEnterCamera={vi.fn()} onAccentChange={onAccentChangeMock} />);

    // Click Amber swatch
    const amberBtn = screen.getByTestId('terminal-accent-amber');
    fireEvent.click(amberBtn);
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-accent', 'amber');
    expect(onAccentChangeMock).toHaveBeenCalledWith('amber');

    // Click Red swatch
    const redBtn = screen.getByTestId('terminal-accent-red');
    fireEvent.click(redBtn);
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-accent', 'red');
    expect(onAccentChangeMock).toHaveBeenCalledWith('red');

    // Click Green swatch
    const greenBtn = screen.getByTestId('terminal-accent-green');
    fireEvent.click(greenBtn);
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-accent', 'green');
    expect(onAccentChangeMock).toHaveBeenCalledWith('green');
  });

  it('clicks anywhere on screen while typing to instantly fill text and proceed straight to camera', () => {
    const onEnterCameraMock = vi.fn();
    render(<TerminalLanding onEnterCamera={onEnterCameraMock} />);

    // Click on container while typing is in progress
    const terminal = screen.getByTestId('terminal-landing');
    fireEvent.click(terminal);

    // Boot lines should immediately be populated and complete
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-boot-complete', 'true');
    expect(terminal.className).toContain('terminal-glitch-exit');

    // Advance 350ms for transition
    act(() => {
      vi.advanceTimersByTime(350);
    });

    expect(onEnterCameraMock).toHaveBeenCalledWith({ dontShowAgain: false });
  });

  it('skips boot sequence immediately when re-entering terminal in the same session', () => {
    useUIStore.getState().setHasBooted(true);

    render(<TerminalLanding onEnterCamera={vi.fn()} />);

    // Should immediately mount in completed state
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-boot-complete', 'true');
    expect(screen.getByTestId('terminal-access-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('terminal-skip-btn')).not.toBeInTheDocument();
  });

  it('toggles "Don\'t show again" checkbox without triggering proceed', () => {
    const onEnterCameraMock = vi.fn();
    render(<TerminalLanding onEnterCamera={onEnterCameraMock} />);

    const checkbox = screen.getByTestId('terminal-dont-show-again-checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(onEnterCameraMock).not.toHaveBeenCalled();
  });

  it('triggers glitch transition and invokes onEnterCamera with dontShowAgain flag on Enter key', () => {
    const onEnterCameraMock = vi.fn();
    render(<TerminalLanding onEnterCamera={onEnterCameraMock} />);

    // Fast forward to complete boot
    stepTimers(500, 50);

    // Check "Don't show again"
    const checkbox = screen.getByTestId('terminal-dont-show-again-checkbox');
    fireEvent.click(checkbox);

    // Press Enter on terminal
    const terminal = screen.getByTestId('terminal-landing');
    fireEvent.keyDown(terminal, { key: 'Enter' });

    // Glitch animation starts
    expect(terminal.className).toContain('terminal-glitch-exit');

    // Fast forward glitch timer (350ms)
    act(() => {
      vi.advanceTimersByTime(350);
    });

    expect(onEnterCameraMock).toHaveBeenCalledWith({ dontShowAgain: true });
  });

  it('allows keyboard navigation: Space to proceed, T to toggle theme, Escape to skip/proceed', () => {
    const onEnterCameraMock = vi.fn();
    const onThemeChangeMock = vi.fn();
    render(
      <TerminalLanding
        onEnterCamera={onEnterCameraMock}
        onThemeChange={onThemeChangeMock}
      />
    );

    const terminal = screen.getByTestId('terminal-landing');

    // Press 'T' to cycle theme/accent
    fireEvent.keyDown(terminal, { key: 't' });
    expect(onThemeChangeMock).toHaveBeenCalled();

    // Press 'Escape' to skip boot sequence
    fireEvent.keyDown(terminal, { key: 'Escape' });
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-boot-complete', 'true');

    // Press ' ' (Space) to proceed
    fireEvent.keyDown(terminal, { key: ' ' });
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(onEnterCameraMock).toHaveBeenCalled();
  });
});
