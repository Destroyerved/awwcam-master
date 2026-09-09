import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useRef, type FC } from 'react';
import { useFocusTrap } from './useFocusTrap';

const TestModal: FC<{ onEscape?: () => void }> = ({ onEscape }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(containerRef, { isActive: true, onEscape });

  return (
    <div ref={containerRef} data-testid="modal-container" tabIndex={-1}>
      <button data-testid="btn-1">Button 1</button>
      <button data-testid="btn-2">Button 2</button>
      <button data-testid="btn-3">Button 3</button>
    </div>
  );
};

describe('useFocusTrap Hook', () => {
  it('focuses first element on mount', () => {
    render(<TestModal />);
    expect(screen.getByTestId('btn-1')).toHaveFocus();
  });

  it('traps Tab focus to cycle from last element to first element', () => {
    render(<TestModal />);
    const btn1 = screen.getByTestId('btn-1');
    const btn3 = screen.getByTestId('btn-3');

    btn3.focus();
    expect(btn3).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: false });
    expect(btn1).toHaveFocus();
  });

  it('traps Shift+Tab focus to cycle from first element to last element', () => {
    render(<TestModal />);
    const btn1 = screen.getByTestId('btn-1');
    const btn3 = screen.getByTestId('btn-3');

    btn1.focus();
    expect(btn1).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(btn3).toHaveFocus();
  });

  it('calls onEscape when Escape key is pressed', () => {
    const handleEscape = vi.fn();
    render(<TestModal onEscape={handleEscape} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleEscape).toHaveBeenCalledTimes(1);
  });
});
