import { type FC, type SVGProps } from 'react';

export interface FiltersIconProps extends SVGProps<SVGSVGElement> {
  /**
   * Pixel dimension for width and height. Defaults to 24.
   * Can also be controlled via Tailwind classes (e.g., `w-4.5 h-4.5`, `w-5 h-5`).
   */
  size?: number | string;
  /**
   * Uniform stroke width for all circular vector paths.
   * Defaults to 1.75 to match Awwcam's industrial HUD aesthetic.
   */
  strokeWidth?: number | string;
  /**
   * Active state toggle:
   * - `true`: Active color (`text-foreground`)
   * - `false`: Inactive muted gray (`text-gray-400 hover:text-white`)
   * - `undefined`: Inherits directly from parent element via `currentColor`
   */
  active?: boolean;
  /**
   * Accessible description / tooltip for assistive technologies.
   * Defaults to 'Photographic Filters'.
   */
  title?: string;
}

/**
 * Custom FILTERS navigation icon for Awwcam.
 *
 * Design: Three overlapping circular outlines arranged in an equilateral triangular formation,
 * representing photographic color filters, optical treatment lenses, and visual blending.
 *
 * Characteristics:
 * - 24x24 scalable vector viewBox
 * - Uniform stroke thickness with rounded caps/joins
 * - Geometrically balanced with clean mutual intersections
 * - Pure outline: No fill, no shadow, no glow, no gradient
 * - Recognizable at 18px, 20px, 24px, and 28px
 * - Full currentColor and accessible label support
 */
export const FiltersIcon: FC<FiltersIconProps> = ({
  size = 24,
  strokeWidth = 1.75,
  active,
  title = 'Photographic Filters',
  className = '',
  'aria-hidden': ariaHidden,
  ...props
}) => {
  // If active is explicitly passed, apply the specified color scheme; otherwise inherit currentColor
  const colorClass =
    active === true
      ? 'text-foreground'
      : active === false
      ? 'text-gray-400 hover:text-white'
      : '';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={ariaHidden ? undefined : title}
      aria-hidden={ariaHidden}
      data-testid="filters-icon"
      className={`inline-block shrink-0 transition-colors duration-150 ${colorClass} ${className}`.trim()}
      {...props}
    >
      {title && !ariaHidden && <title>{title}</title>}
      {/* Top optical filter circle */}
      <circle cx="12" cy="9.4" r="5.25" />
      {/* Bottom-left optical filter circle */}
      <circle cx="9" cy="14.6" r="5.25" />
      {/* Bottom-right optical filter circle */}
      <circle cx="15" cy="14.6" r="5.25" />
    </svg>
  );
};
