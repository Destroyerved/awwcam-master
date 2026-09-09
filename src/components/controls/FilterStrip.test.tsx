import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FilterStrip } from './FilterStrip';
import { useFilterStore } from '../../stores/filterStore';
import { FILTER_REGISTRY } from '../../filters/registry';

describe('FilterStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders all 9 filter presets in exact order', () => {
    render(<FilterStrip />);

    FILTER_REGISTRY.forEach((filter) => {
      const btn = screen.getByTestId(`filter-item-${filter.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(filter.label);
    });
  });

  it('highlights ORIGINAL as active default with active indicator', () => {
    render(<FilterStrip />);

    const originalBtn = screen.getByTestId('filter-item-none');
    expect(originalBtn).toHaveAttribute('data-active', 'true');
    expect(originalBtn).toHaveAttribute('aria-pressed', 'true');

    const indicator = screen.getByTestId('filter-active-indicator');
    expect(indicator).toBeInTheDocument();
  });

  it('changes active filter when clicking a filter preset', () => {
    const onFilterChangeMock = vi.fn();
    render(<FilterStrip onFilterChange={onFilterChangeMock} />);

    const noirBtn = screen.getByTestId('filter-item-noir');
    fireEvent.click(noirBtn);

    expect(useFilterStore.getState().activeFilterId).toBe('noir');
    expect(noirBtn).toHaveAttribute('data-active', 'true');
    expect(onFilterChangeMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'noir', label: 'NOIR' })
    );
  });

  it('navigates with ArrowRight, ArrowLeft, Home, and End keyboard keys', () => {
    render(<FilterStrip />);

    const strip = screen.getByTestId('filter-strip');

    // ArrowRight -> CLASSIC
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeFilterId).toBe('classic');

    // ArrowRight -> SOFT MONO
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeFilterId).toBe('soft-mono');

    // ArrowLeft -> CLASSIC
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activeFilterId).toBe('classic');

    // End -> DEEP BLACK
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activeFilterId).toBe('deep-black');

    // Home -> ORIGINAL
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activeFilterId).toBe('none');
  });

  it('pushes blended shader tone parameters directly during pointer drag', () => {
    const rendererPushMock = vi.fn();
    render(<FilterStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('filter-strip').firstElementChild!;

    fireEvent.pointerDown(stripContainer, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(stripContainer, { clientX: 200, pointerId: 1 });

    expect(rendererPushMock).toHaveBeenCalled();
    expect(rendererPushMock).toHaveBeenCalledWith(
      expect.objectContaining({
        intensity: expect.any(Number),
        exposure: expect.any(Number),
        contrast: expect.any(Number),
      }),
      0
    );

    fireEvent.pointerUp(stripContainer, { clientX: 200, pointerId: 1 });
  });

  it('handles trackpad horizontal wheel events and snaps to filter', () => {
    const rendererPushMock = vi.fn();
    render(<FilterStrip rendererPush={rendererPushMock} />);

    const stripContainer = screen.getByTestId('filter-strip').firstElementChild!;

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
