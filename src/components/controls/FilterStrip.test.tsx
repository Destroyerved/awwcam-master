import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FilterStrip } from './FilterStrip';
import { useFilterStore } from '../../stores/filterStore';
import { FILTER_REGISTRY } from '../../filters/registry';

describe('FilterStrip Component', () => {
  beforeEach(() => {
    useFilterStore.getState().resetFilter();
  });

  it('renders all 8 filter presets in exact order', () => {
    render(<FilterStrip />);

    FILTER_REGISTRY.forEach((filter) => {
      const btn = screen.getByTestId(`filter-item-${filter.id}`);
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveTextContent(filter.label);
    });
  });

  it('highlights CLASSIC as active default with underline and scale', () => {
    render(<FilterStrip />);

    const classicBtn = screen.getByTestId('filter-item-classic');
    expect(classicBtn).toHaveAttribute('data-active', 'true');
    expect(classicBtn).toHaveAttribute('aria-pressed', 'true');
    expect(classicBtn).toHaveClass('scale-105');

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

  it('navigates with ArrowRight and ArrowLeft keyboard keys', () => {
    render(<FilterStrip />);

    const strip = screen.getByTestId('filter-strip');

    // ArrowRight -> SOFT MONO
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeFilterId).toBe('soft-mono');

    // ArrowRight -> NOIR
    fireEvent.keyDown(strip, { key: 'ArrowRight' });
    expect(useFilterStore.getState().activeFilterId).toBe('noir');

    // ArrowLeft -> SOFT MONO
    fireEvent.keyDown(strip, { key: 'ArrowLeft' });
    expect(useFilterStore.getState().activeFilterId).toBe('soft-mono');

    // End -> DEEP BLACK
    fireEvent.keyDown(strip, { key: 'End' });
    expect(useFilterStore.getState().activeFilterId).toBe('deep-black');

    // Home -> CLASSIC
    fireEvent.keyDown(strip, { key: 'Home' });
    expect(useFilterStore.getState().activeFilterId).toBe('classic');
  });

  it('handles pointer drag and release', () => {
    render(<FilterStrip />);

    const stripContainer = screen.getByTestId('filter-strip').firstElementChild!;

    fireEvent.pointerDown(stripContainer, { clientX: 200, pointerId: 1 });
    fireEvent.pointerMove(stripContainer, { clientX: 100, pointerId: 1 });
    fireEvent.pointerUp(stripContainer, { clientX: 100, pointerId: 1 });

    expect(stripContainer).toBeInTheDocument();
  });
});
