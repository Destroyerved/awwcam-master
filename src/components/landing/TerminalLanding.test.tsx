import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TerminalLanding } from './TerminalLanding';

describe('TerminalLanding Component', () => {
  beforeEach(() => {
    vi.useFakeTimers();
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

  it('renders initial terminal container, ctOS badge, and theme controls', () => {
    render(<TerminalLanding onEnterCamera={vi.fn()} />);

    expect(screen.getByTestId('terminal-landing')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-theme-toggle-btn')).toHaveTextContent('THEME: ORANGE');
    expect(screen.getByTestId('terminal-skip-btn')).toBeInTheDocument();
    expect(screen.getByTestId('terminal-dont-show-again-checkbox')).toBeInTheDocument();
  });

  it('progresses typewriter sequence across boot lines', () => {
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

  it('switches themes between orange and cyan when clicking theme button', () => {
    const onThemeChangeMock = vi.fn();
    render(<TerminalLanding onEnterCamera={vi.fn()} onThemeChange={onThemeChangeMock} />);

    const themeBtn = screen.getByTestId('terminal-theme-toggle-btn');
    expect(themeBtn).toHaveTextContent('THEME: ORANGE');

    // Switch to Cyan
    fireEvent.click(themeBtn);
    expect(themeBtn).toHaveTextContent('THEME: CYAN');
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-theme', 'cyan');
    expect(onThemeChangeMock).toHaveBeenCalledWith('cyan');

    // Switch back to Orange
    fireEvent.click(themeBtn);
    expect(themeBtn).toHaveTextContent('THEME: ORANGE');
    expect(screen.getByTestId('terminal-landing')).toHaveAttribute('data-theme', 'orange');
    expect(onThemeChangeMock).toHaveBeenCalledWith('orange');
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

    // Press 'T' to toggle theme
    fireEvent.keyDown(terminal, { key: 't' });
    expect(onThemeChangeMock).toHaveBeenCalledWith('cyan');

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
