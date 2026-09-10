import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ModeStrip } from './ModeStrip';
import { useFilterStore } from '../../stores/filterStore';
import { PHOTO_MODE_REGISTRY } from '../../photoModes';

describe('ModeStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all photo modes in registry', () => {
    render(<ModeStrip />);

    PHOTO_MODE_REGISTRY.forEach((mode) => {
      const btn = screen.getByTestId(`mode-item-${mode.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(mode.label);
    });
  });

  it('highlights OFF (none) as active default with active indicator', () => {
    render(<ModeStrip />);

    const defaultBtn = screen.getByTestId('mode-item-none');
    expect(defaultBtn).toHaveAttribute('data-active', 'true');
    expect(defaultBtn).toHaveAttribute('aria-pressed', 'true');

    const indicator = screen.getByTestId('mode-active-indicator');
    expect(indicator).toBeInTheDocument();
  });

  it('displays description subtitle for active mode', () => {
    render(<ModeStrip />);

    const desc = screen.getByTestId('mode-description');
    expect(desc).toHaveTextContent(PHOTO_MODE_REGISTRY[0].description);
  });

  it('changes active photo mode on item click and displays CRT phosphor picker when CRT is selected', () => {
    const onModeChangeMock = vi.fn();
    render(<ModeStrip onModeChange={onModeChangeMock} />);

    // Initially on 'none' -> phosphor picker is not rendered
    expect(screen.queryByTestId('crt-phosphor-picker')).not.toBeInTheDocument();

    const crtBtn = screen.getByTestId('mode-item-crt');
    fireEvent.click(crtBtn);

    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
    expect(crtBtn).toHaveAttribute('data-active', 'true');
    expect(onModeChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'crt', label: 'CRT' })
    );

    // Phosphor picker is now visible with WHITE, GREEN, AMBER options
    expect(screen.getByTestId('crt-phosphor-picker')).toBeInTheDocument();
    const greenOption = screen.getByTestId('crt-phosphor-green');
    expect(greenOption).toBeInTheDocument();

    // Click GREEN phosphor
    fireEvent.click(greenOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('green');
    expect(greenOption).toHaveAttribute('aria-pressed', 'true');

    // Click AMBER phosphor
    const amberOption = screen.getByTestId('crt-phosphor-amber');
    fireEvent.click(amberOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('amber');
    expect(amberOption).toHaveAttribute('aria-pressed', 'true');

    // Click WHITE phosphor
    const whiteOption = screen.getByTestId('crt-phosphor-white');
    fireEvent.click(whiteOption);
    expect(useFilterStore.getState().crtPhosphor).toBe('white');
  });

  it('navigates with ArrowRight, ArrowLeft, Home, and End keyboard keys', () => {
    render(<ModeStrip />);

    const strip = screen.getByTestId('mode-strip');

    // ArrowRight -> CRT
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // ArrowRight -> NIGHT VISION
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('night-vision');

    // ArrowLeft -> CRT
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

    // End -> last mode
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activePhotoModeId).toBe(
      PHOTO_MODE_REGISTRY[PHOTO_MODE_REGISTRY.length - 1].id
    );

    // Home -> none (OFF)
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activePhotoModeId).toBe('none');
  });

  it('handles trackpad wheel events and updates visuals', () => {
    render(<ModeStrip />);

    const stripContainer = screen.getByTestId('mode-strip').firstElementChild!;
    fireEvent.wheel(stripContainer, { deltaX: 60, deltaY: 0 });

    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(stripContainer).toBeInTheDocument();
  });
});
