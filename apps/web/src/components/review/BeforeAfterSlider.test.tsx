import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BeforeAfterSlider } from './BeforeAfterSlider';

describe('BeforeAfterSlider Component', () => {
  const defaultProps = {
    rawSrc: 'blob:http://localhost/raw-photo',
    processedSrc: 'blob:http://localhost/processed-photo',
    alt: 'Portrait mono',
  };

  it('renders raw and processed images with correct src and clip-path', () => {
    render(<BeforeAfterSlider {...defaultProps} initialSplit={50} />);

    const rawImg = screen.getByTestId('slider-raw-image');
    expect(rawImg).toBeInTheDocument();
    expect(rawImg).toHaveAttribute('src', defaultProps.rawSrc);

    const procImg = screen.getByTestId('slider-processed-image');
    expect(procImg).toBeInTheDocument();
    expect(procImg).toHaveAttribute('src', defaultProps.processedSrc);
    expect(procImg.style.clipPath).toBe('inset(0 50.00% 0 0)');

    expect(screen.getByTestId('badge-raw')).toHaveTextContent('RAW');
    expect(screen.getByTestId('badge-processed')).toHaveTextContent('PROCESSED');
  });

  it('renders divider and handle at initial split position', () => {
    render(<BeforeAfterSlider {...defaultProps} initialSplit={40} />);

    const divider = screen.getByTestId('slider-divider');
    expect(divider.style.left).toBe('40%');

    const handle = screen.getByTestId('slider-handle');
    expect(handle).toHaveAttribute('aria-valuenow', '40');
    expect(handle).toHaveClass('motion-reduce:transition-none');
  });

  it('updates split position on pointer drag', () => {
    render(<BeforeAfterSlider {...defaultProps} initialSplit={50} />);

    const container = screen.getByTestId('before-after-slider');

    // Mock bounding client rect for container (width 1000px, left 0)
    container.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 600,
      width: 1000,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    // Pointer down at 300px (30%)
    fireEvent.pointerDown(container, { clientX: 300, button: 0, pointerId: 1 });

    const divider = screen.getByTestId('slider-divider');
    const procImg = screen.getByTestId('slider-processed-image');

    expect(divider.style.left).toBe('30%');
    expect(procImg.style.clipPath).toBe('inset(0 70.00% 0 0)');

    // Pointer move to 750px (75%)
    fireEvent.pointerMove(container, { clientX: 750, pointerId: 1 });
    expect(divider.style.left).toBe('75%');
    expect(procImg.style.clipPath).toBe('inset(0 25.00% 0 0)');

    // Pointer up
    fireEvent.pointerUp(container, { pointerId: 1 });

    // Pointer move after up does not update
    fireEvent.pointerMove(container, { clientX: 200, pointerId: 1 });
    expect(divider.style.left).toBe('75%');
  });

  it('clamps split position between 0% and 100%', () => {
    render(<BeforeAfterSlider {...defaultProps} initialSplit={50} />);

    const container = screen.getByTestId('before-after-slider');
    container.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 600,
      width: 1000,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    });

    const divider = screen.getByTestId('slider-divider');

    // Drag beyond left (< 0)
    fireEvent.pointerDown(container, { clientX: -100, button: 0, pointerId: 1 });
    expect(divider.style.left).toBe('0%');

    // Drag beyond right (> 1000)
    fireEvent.pointerMove(container, { clientX: 1200, pointerId: 1 });
    expect(divider.style.left).toBe('100%');
  });

  it('navigates with keyboard arrow keys, Home, and End', () => {
    render(<BeforeAfterSlider {...defaultProps} initialSplit={50} />);

    const handle = screen.getByTestId('slider-handle');

    // ArrowLeft -> 45%
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(handle).toHaveAttribute('aria-valuenow', '45');

    // ArrowRight -> 50%
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '50');

    // Home -> 0%
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(handle).toHaveAttribute('aria-valuenow', '0');

    // End -> 100%
    fireEvent.keyDown(handle, { key: 'End' });
    expect(handle).toHaveAttribute('aria-valuenow', '100');
  });
});
