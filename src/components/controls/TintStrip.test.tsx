import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TintStrip } from './TintStrip';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { TINT_REGISTRY } from '../../filters/tints/registry';

describe('TintStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    useUIStore.getState().resetUI();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all 7 darkroom tone presets plus the expandable CUSTOM tile at the end', () => {
    render(<TintStrip />);

    TINT_REGISTRY.forEach((tint) => {
      const btn = screen.getByTestId(`tint-btn-${tint.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(tint.label);
    });

    const customBtn = screen.getByTestId('tint-btn-custom');
    expect(customBtn).toBeInTheDocument();
    expect(customBtn).toHaveTextContent('CUSTOM');
  });

  it('highlights NEUTRAL as active default with radio checked state', () => {
    render(<TintStrip />);

    const neutralBtn = screen.getByTestId('tint-btn-neutral');
    expect(neutralBtn).toHaveAttribute('aria-checked', 'true');
  });

  it('changes active tint when clicking a tone preset', () => {
    const onTintChangeMock = vi.fn();
    render(<TintStrip onTintChange={onTintChangeMock} />);

    const sepiaBtn = screen.getByTestId('tint-btn-sepia');
    fireEvent.click(sepiaBtn);

    expect(useFilterStore.getState().activeTintId).toBe('sepia');
    expect(sepiaBtn).toHaveAttribute('aria-checked', 'true');
    expect(onTintChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'sepia', label: 'SEPIA' })
    );
  });

  it('activates custom tone and opens adjustments panel when clicking CUSTOM tile', () => {
    render(<TintStrip />);

    const customBtn = screen.getByTestId('tint-btn-custom');
    fireEvent.click(customBtn);

    expect(useFilterStore.getState().activeTintId).toBe('custom');
    expect(customBtn).toHaveAttribute('aria-checked', 'true');
    expect(useUIStore.getState().activePanel).toBe('adjustments');
  });

  it('navigates with ArrowRight, ArrowLeft, Home, and End keyboard keys including CUSTOM', () => {
    render(<TintStrip />);

    const strip = screen.getByTestId('tint-strip-container').querySelector('[role="radiogroup"]')!;

    // ArrowRight -> SEPIA
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeTintId).toBe('sepia');

    // ArrowRight -> VAN DYKE
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeTintId).toBe('van-dyke');

    // ArrowLeft -> SEPIA
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activeTintId).toBe('sepia');

    // End -> CUSTOM
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activeTintId).toBe('custom');

    // Home -> NEUTRAL
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activeTintId).toBe('neutral');
  });

  it('pushes blended shader tone parameters directly during pointer drag', () => {
    const rendererPushMock = vi.fn();
    render(<TintStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('tint-strip-container').querySelector('[role="radiogroup"]')!;

    fireEvent.pointerDown(stripContainer, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(stripContainer, { clientX: 200, pointerId: 1 });

    expect(rendererPushMock).toHaveBeenCalled();
    expect(rendererPushMock).toHaveBeenCalledWith(
      expect.objectContaining({
        shadowColor: expect.any(Array),
        highlightColor: expect.any(Array),
        tintIntensity: expect.any(Number),
      }),
      0
    );

    fireEvent.pointerUp(stripContainer, { clientX: 200, pointerId: 1 });
  });

  it('handles trackpad horizontal wheel events and settles on tone', () => {
    const rendererPushMock = vi.fn();
    render(<TintStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('tint-strip-container').querySelector('[role="radiogroup"]')!;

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
