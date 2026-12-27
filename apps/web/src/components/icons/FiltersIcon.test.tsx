import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FiltersIcon } from './FiltersIcon';

describe('FiltersIcon Component', () => {
  it('1. Renders SVG with 24x24 viewBox, fill="none", and stroke="currentColor"', () => {
    const { container } = render(<FiltersIcon />);
    const svg = container.querySelector('svg');

    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('fill', 'none');
    expect(svg).toHaveAttribute('stroke', 'currentColor');
    expect(svg).toHaveAttribute('stroke-linecap', 'round');
    expect(svg).toHaveAttribute('stroke-linejoin', 'round');
    expect(svg).toHaveAttribute('stroke-width', '1.75');
  });

  it('2. Renders three overlapping circular outlines arranged in an equilateral triangular formation', () => {
    const { container } = render(<FiltersIcon />);
    const circles = container.querySelectorAll('circle');

    expect(circles).toHaveLength(3);

    // Circle 1: Top apex circle
    expect(circles[0]).toHaveAttribute('cx', '12');
    expect(circles[0]).toHaveAttribute('cy', '9.4');
    expect(circles[0]).toHaveAttribute('r', '5.25');

    // Circle 2: Bottom-left base circle
    expect(circles[1]).toHaveAttribute('cx', '9');
    expect(circles[1]).toHaveAttribute('cy', '14.6');
    expect(circles[1]).toHaveAttribute('r', '5.25');

    // Circle 3: Bottom-right base circle
    expect(circles[2]).toHaveAttribute('cx', '15');
    expect(circles[2]).toHaveAttribute('cy', '14.6');
    expect(circles[2]).toHaveAttribute('r', '5.25');

    // Verify geometric balance:
    // Distance BL to BR = 15 - 9 = 6.0
    // Distance Top to BL = sqrt((12-9)^2 + (14.6-9.4)^2) = sqrt(9 + 27.04) = 6.003
    // Distance Top to BR = sqrt((15-12)^2 + (14.6-9.4)^2) = sqrt(9 + 27.04) = 6.003
    // Overlap: radius 5.25 > 6 / sqrt(3) (3.464), creating clean mutual 3-way Venn overlap
    const topCy = parseFloat(circles[0].getAttribute('cy')!);
    const botCy = parseFloat(circles[1].getAttribute('cy')!);
    const leftCx = parseFloat(circles[1].getAttribute('cx')!);
    const rightCx = parseFloat(circles[2].getAttribute('cx')!);
    const r = parseFloat(circles[0].getAttribute('r')!);

    const dBase = rightCx - leftCx;
    const dSideLeft = Math.hypot(12 - leftCx, botCy - topCy);
    const dSideRight = Math.hypot(rightCx - 12, botCy - topCy);

    expect(Math.abs(dBase - 6.0)).toBeLessThan(0.01);
    expect(Math.abs(dSideLeft - 6.0)).toBeLessThan(0.05);
    expect(Math.abs(dSideRight - 6.0)).toBeLessThan(0.05);
    expect(r * 2).toBeGreaterThan(dBase); // Overlaps
  });

  it('3. Guarantees pure outlines: No fill, no shadow, no glow, no gradient', () => {
    const { container } = render(<FiltersIcon />);
    const svg = container.querySelector('svg')!;

    expect(svg.getAttribute('fill')).toBe('none');
    expect(container.querySelector('defs')).toBeNull();
    expect(container.querySelector('filter')).toBeNull();
    expect(container.querySelector('linearGradient')).toBeNull();
    expect(container.querySelector('radialGradient')).toBeNull();

    const circles = container.querySelectorAll('circle');
    circles.forEach((c) => {
      expect(c.getAttribute('fill')).toBeFalsy();
    });
  });

  it('4. Supports Active state color (#F5F5F0)', () => {
    render(<FiltersIcon active={true} />);
    const icon = screen.getByTestId('filters-icon');
    expect(icon).toHaveClass('text-foreground');
  });

  it('5. Supports Inactive state colors (muted gray with brighter hover)', () => {
    render(<FiltersIcon active={false} />);
    const icon = screen.getByTestId('filters-icon');
    expect(icon).toHaveClass('text-gray-400');
    expect(icon).toHaveClass('hover:text-white');
  });

  it('6. Inherits parent currentColor when active prop is omitted', () => {
    const { container } = render(
      <div style={{ color: '#E8492A' }}>
        <FiltersIcon />
      </div>
    );
    const icon = container.querySelector('svg')!;
    expect(icon.getAttribute('stroke')).toBe('currentColor');
    expect(icon).not.toHaveClass('text-foreground');
    expect(icon).not.toHaveClass('text-gray-400');
  });

  it('7. Scales recognizably at standard camera sizes (18px, 20px, 24px, 28px)', () => {
    const targetSizes = [18, 20, 24, 28];
    targetSizes.forEach((sz) => {
      const { unmount } = render(<FiltersIcon size={sz} data-testid={`filters-${sz}`} />);
      const icon = screen.getByTestId(`filters-${sz}`);
      expect(icon).toHaveAttribute('width', String(sz));
      expect(icon).toHaveAttribute('height', String(sz));
      expect(icon).toHaveAttribute('viewBox', '0 0 24 24');
      unmount();
    });
  });

  it('8. Supports custom strokeWidth and custom classes', () => {
    render(<FiltersIcon strokeWidth={2} className="custom-class" />);
    const icon = screen.getByTestId('filters-icon');
    expect(icon).toHaveAttribute('stroke-width', '2');
    expect(icon).toHaveClass('custom-class');
  });

  it('9. Provides accessible title and role for assistive technologies', () => {
    render(<FiltersIcon title="Image Treatments & Filters" />);
    const icon = screen.getByRole('img', { name: 'Image Treatments & Filters' });
    expect(icon).toBeInTheDocument();
    expect(icon.querySelector('title')).toHaveTextContent('Image Treatments & Filters');
  });

  it('10. Hides accessibility tree when aria-hidden is true', () => {
    const { container } = render(<FiltersIcon aria-hidden="true" />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.getAttribute('aria-label')).toBeNull();
    expect(svg.querySelector('title')).toBeNull();
  });
});
