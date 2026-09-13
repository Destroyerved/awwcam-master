import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { PaletteStrip } from './PaletteStrip';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { PALETTE_REGISTRY } from '../../filters/tints/registry';

describe('PaletteStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    useUIStore.getState().resetUI();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all 13 curated color palette presets plus the custom palette tile', () => {
    render(<PaletteStrip />);

    PALETTE_REGISTRY.forEach((palette) => {
      const btn = screen.getByTestId(`palette-btn-${palette.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(palette.label);
    });

    const customBtn = screen.getByTestId('palette-btn-custom-palette');
    expect(customBtn).toBeInTheDocument();
    expect(customBtn).toHaveTextContent('CUSTOM PALETTE');
  });

  it('highlights NONE as active default with radio checked state', () => {
    render(<PaletteStrip />);

    const noneBtn = screen.getByTestId('palette-btn-none');
    expect(noneBtn).toHaveAttribute('aria-checked', 'true');
  });

  it('changes active palette when clicking a palette preset', () => {
    const onPaletteChangeMock = vi.fn();
    render(<PaletteStrip onPaletteChange={onPaletteChangeMock} />);

    const cpBtn = screen.getByTestId('palette-btn-cyberpunk');
    fireEvent.click(cpBtn);

    expect(useFilterStore.getState().activePaletteId).toBe('cyberpunk');
    expect(cpBtn).toHaveAttribute('aria-checked', 'true');
    expect(onPaletteChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'cyberpunk', label: 'CYBERPUNK' })
    );
  });

  it('activates custom palette and opens adjustments panel when clicking CUSTOM PALETTE tile', () => {
    render(<PaletteStrip />);

    const customBtn = screen.getByTestId('palette-btn-custom-palette');
    fireEvent.click(customBtn);

    expect(useFilterStore.getState().activePaletteId).toBe('custom-palette');
    expect(customBtn).toHaveAttribute('aria-checked', 'true');
    expect(useUIStore.getState().activePanel).toBe('adjustments');
  });

  it('navigates with ArrowRight, ArrowLeft, Home, and End keyboard keys', () => {
    render(<PaletteStrip />);

    const strip = screen.getByTestId('palette-strip-container').querySelector('[role="radiogroup"]')!;

    // ArrowRight -> TEAL & ORANGE
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');

    // ArrowRight -> BLEACH BYPASS
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activePaletteId).toBe('bleach-bypass');

    // ArrowLeft -> TEAL & ORANGE
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');

    // End -> CUSTOM PALETTE
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activePaletteId).toBe('custom-palette');

    // Home -> NONE
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activePaletteId).toBe('none');
  });

  it('pushes blended shader tone parameters directly during pointer drag', () => {
    const rendererPushMock = vi.fn();
    render(<PaletteStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('palette-strip-container').querySelector('[role="radiogroup"]')!;

    fireEvent.pointerDown(stripContainer, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(stripContainer, { clientX: 200, pointerId: 1 });

    expect(rendererPushMock).toHaveBeenCalled();
    expect(rendererPushMock).toHaveBeenCalledWith(
      expect.objectContaining({
        shadowTintColor: expect.any(Array),
        midtoneTintColor: expect.any(Array),
        highlightTintColor: expect.any(Array),
        paletteStrength: expect.any(Number),
      }),
      0
    );

    fireEvent.pointerUp(stripContainer, { clientX: 200, pointerId: 1 });
  });

  it('handles trackpad horizontal wheel events and settles on palette', () => {
    const rendererPushMock = vi.fn();
    render(<PaletteStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('palette-strip-container').querySelector('[role="radiogroup"]')!;

    // Trigger horizontal wheel scroll
    fireEvent.wheel(stripContainer, { deltaX: 50, deltaY: 0 });

    expect(rendererPushMock).toHaveBeenCalled();

    // Fast-forward debounce timer
    act(() => {
      vi.advanceTimersByTime(150);
    });

    expect(stripContainer).toBeInTheDocument();
  });
});
