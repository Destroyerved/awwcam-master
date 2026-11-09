import { type FC } from 'react';

export interface GeometricFramePreviewProps {
  /** Numeric aspect ratio (width / height) */
  ratio?: number;
  /** Fixed container width in pixels (default 36) */
  boxWidth?: number;
  /** Fixed container height in pixels (default 24) */
  boxHeight?: number;
  /** Whether this format is currently active/selected */
  isSelected?: boolean;
  className?: string;
}

/**
 * Renders an authentic miniature aspect-ratio frame illustration representing
 * the exact width-to-height proportions of the photographic or cinema format.
 * Never uses identical generic icons for different ratios.
 */
export const GeometricFramePreview: FC<GeometricFramePreviewProps> = ({
  ratio = 1.333,
  boxWidth = 34,
  boxHeight = 22,
  isSelected = false,
  className = '',
}) => {
  // Guard against invalid or zero ratio
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1.333;
  const containerAR = boxWidth / boxHeight;

  let frameW: number;
  let frameH: number;

  if (safeRatio >= containerAR) {
    // Landscape / Widescreen: fit width, compute height
    frameW = boxWidth - 4; // 2px margin inside container
    frameH = Math.max(4, Math.min(boxHeight - 2, Math.round(frameW / safeRatio)));
  } else {
    // Portrait / Tall: fit height, compute width
    frameH = boxHeight - 2;
    frameW = Math.max(4, Math.min(boxWidth - 4, Math.round(frameH * safeRatio)));
  }

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 select-none overflow-hidden rounded-[3px] bg-black/60 border border-white/10 ${className}`}
      style={{
        width: `${boxWidth}px`,
        height: `${boxHeight}px`,
      }}
      aria-hidden="true"
    >
      {/* Exact Proportional Geometric Frame */}
      <div
        className={`relative transition-all duration-150 rounded-[1.5px] ${
          isSelected
            ? 'border-[1.5px] border-amber-400 bg-amber-400/20 shadow-[0_0_6px_rgba(251,191,36,0.35)]'
            : 'border border-gray-400/70 bg-white/5 group-hover:border-gray-200 group-hover:bg-white/10'
        }`}
        style={{
          width: `${frameW}px`,
          height: `${frameH}px`,
        }}
      >
        {/* Subtle center crosshair / framing mark for large enough frames */}
        {frameW >= 18 && frameH >= 12 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
            <span
              className={`w-1 h-[1px] ${isSelected ? 'bg-amber-300' : 'bg-gray-400'}`}
            />
            <span
              className={`h-1 w-[1px] absolute ${isSelected ? 'bg-amber-300' : 'bg-gray-400'}`}
            />
          </div>
        )}
      </div>
    </div>
  );
};
