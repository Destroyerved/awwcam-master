import { type FC, useMemo } from 'react';
import { useFrameStore } from '../../stores/frameStore';

export interface ViewfinderGuidesOverlayProps {
  className?: string;
  frameBounds?: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
}

export const ViewfinderGuidesOverlay: FC<ViewfinderGuidesOverlayProps> = ({
  className = '',
  frameBounds,
}) => {
  const { settings } = useFrameStore();
  const { activeGuideId, spiralDirection = 'br' } = settings;

  // Use either custom framing bounds or fullscreen
  const bounds = useMemo(() => {
    if (frameBounds && frameBounds.width > 0 && frameBounds.height > 0) {
      return frameBounds;
    }
    const w = typeof window !== 'undefined' ? window.innerWidth : 1920;
    const h = typeof window !== 'undefined' ? window.innerHeight : 1080;
    return { left: 0, top: 0, width: w, height: h };
  }, [frameBounds]);

  if (activeGuideId === 'none') return null;

  const { left, top, width: W, height: H } = bounds;
  const cx = left + W / 2;
  const cy = top + H / 2;

  return (
    <div
      data-testid="viewfinder-guides-overlay"
      data-guide-id={activeGuideId}
      className={`absolute inset-0 pointer-events-none select-none z-15 overflow-hidden transition-opacity duration-200 ${className}`}
      aria-hidden="true"
    >
      <svg
        className="w-full h-full absolute inset-0"
        style={{ pointerEvents: 'none' }}
      >
        {/* ── 1. RULE OF THIRDS ── */}
        {activeGuideId === 'rule_of_thirds' && (
          <g stroke="rgba(255, 255, 255, 0.45)" strokeWidth="1" strokeDasharray="3 3">
            {/* Horizontal lines */}
            <line x1={left} y1={top + H / 3} x2={left + W} y2={top + H / 3} />
            <line x1={left} y1={top + (H * 2) / 3} x2={left + W} y2={top + (H * 2) / 3} />
            {/* Vertical lines */}
            <line x1={left + W / 3} y1={top} x2={left + W / 3} y2={top + H} />
            <line x1={left + (W * 2) / 3} y1={top} x2={left + (W * 2) / 3} y2={top + H} />

            {/* 4 Power Point Intersection Rings */}
            {[
              [left + W / 3, top + H / 3],
              [left + (W * 2) / 3, top + H / 3],
              [left + W / 3, top + (H * 2) / 3],
              [left + (W * 2) / 3, top + (H * 2) / 3],
            ].map(([px, py], i) => (
              <circle
                key={i}
                cx={px}
                cy={py}
                r="4"
                fill="none"
                stroke="rgba(251, 191, 36, 0.8)"
                strokeWidth="1.5"
                strokeDasharray="none"
              />
            ))}
          </g>
        )}

        {/* ── 2. GOLDEN RATIO (PHI GRID) ── */}
        {activeGuideId === 'golden_ratio' && (
          <g stroke="rgba(251, 191, 36, 0.45)" strokeWidth="1" strokeDasharray="4 2">
            {/* Phi lines at 0.382 and 0.618 */}
            <line x1={left} y1={top + H * 0.382} x2={left + W} y2={top + H * 0.382} />
            <line x1={left} y1={top + H * 0.618} x2={left + W} y2={top + H * 0.618} />
            <line x1={left + W * 0.382} y1={top} x2={left + W * 0.382} y2={top + H} />
            <line x1={left + W * 0.618} y1={top} x2={left + W * 0.618} y2={top + H} />
          </g>
        )}

        {/* ── 3. GOLDEN SPIRAL (FIBONACCI) ── */}
        {activeGuideId === 'golden_spiral' && (
          <g stroke="rgba(251, 191, 36, 0.75)" strokeWidth="1.5" fill="none">
            {/* Render logarithmic golden spiral path inside bounding rect */}
            <path
              d={computeGoldenSpiralPath(left, top, W, H, spiralDirection)}
              strokeLinecap="round"
            />
          </g>
        )}

        {/* ── 4. CENTER CROSSHAIR ── */}
        {activeGuideId === 'center_crosshair' && (
          <g stroke="rgba(255, 255, 255, 0.65)" strokeWidth="1">
            <line x1={cx - 30} y1={cy} x2={cx + 30} y2={cy} />
            <line x1={cx} y1={cy - 30} x2={cx} y2={cy + 30} />
            <circle cx={cx} cy={cy} r="12" fill="none" strokeWidth="1" />
            <circle cx={cx} cy={cy} r="2" fill="#F5F5F0" />
            {/* Sub-ticks */}
            <line x1={cx - 18} y1={cy - 4} x2={cx - 18} y2={cy + 4} />
            <line x1={cx + 18} y1={cy - 4} x2={cx + 18} y2={cy + 4} />
            <line x1={cx - 4} y1={cy - 18} x2={cx + 4} y2={cy - 18} />
            <line x1={cx - 4} y1={cy + 18} x2={cx + 4} y2={cy + 18} />
          </g>
        )}

        {/* ── 5. HORIZON LEVEL ── */}
        {activeGuideId === 'horizon_level' && (
          <g stroke="rgba(56, 189, 248, 0.85)" strokeWidth="1.5">
            {/* Artificial Horizon Center Indicator */}
            <line x1={cx - 100} y1={cy} x2={cx - 20} y2={cy} />
            <line x1={cx + 20} y1={cy} x2={cx + 100} y2={cy} />
            <circle cx={cx} cy={cy} r="6" fill="none" />
            <line x1={cx} y1={cy - 10} x2={cx} y2={cy - 4} />
            <line x1={cx} y1={cy + 4} x2={cx} y2={cy + 10} />
            {/* Roll angle pitch notches */}
            <line x1={cx - 60} y1={cy - 6} x2={cx - 60} y2={cy + 6} strokeWidth="1" />
            <line x1={cx + 60} y1={cy - 6} x2={cx + 60} y2={cy + 6} strokeWidth="1" />
          </g>
        )}

        {/* ── 6. PORTRAIT SAFE ZONE ── */}
        {activeGuideId === 'portrait_safe_zone' && (
          <g stroke="rgba(244, 114, 182, 0.6)" strokeWidth="1.5" strokeDasharray="6 4" fill="none">
            {/* Head oval */}
            <ellipse cx={cx} cy={top + H * 0.42} rx={W * 0.22} ry={H * 0.22} />
            {/* Shoulders baseline */}
            <path
              d={`M ${left + W * 0.15} ${top + H * 0.88} C ${cx - W * 0.2} ${top + H * 0.68}, ${cx + W * 0.2} ${top + H * 0.68}, ${left + W * 0.85} ${top + H * 0.88}`}
            />
          </g>
        )}

        {/* ── 7. CINEMA SAFE AREA (SMPTE 90% Action / 80% Title) ── */}
        {activeGuideId === 'cinema_safe_area' && (
          <g fill="none">
            {/* Action Safe (90%) */}
            <rect
              x={left + W * 0.05}
              y={top + H * 0.05}
              width={W * 0.9}
              height={H * 0.9}
              stroke="rgba(255, 255, 255, 0.45)"
              strokeWidth="1"
            />
            {/* Title Safe (80%) */}
            <rect
              x={left + W * 0.1}
              y={top + H * 0.1}
              width={W * 0.8}
              height={H * 0.8}
              stroke="rgba(251, 191, 36, 0.65)"
              strokeWidth="1"
              strokeDasharray="4 3"
            />
            {/* Center target mark */}
            <line x1={cx - 8} y1={cy} x2={cx + 8} y2={cy} stroke="rgba(255, 255, 255, 0.5)" strokeWidth="1" />
            <line x1={cx} y1={cy - 8} x2={cx} y2={cy + 8} stroke="rgba(255, 255, 255, 0.5)" strokeWidth="1" />
          </g>
        )}

        {/* ── 8. FOCUS BRACKETS (Autofocus Target Array) ── */}
        {activeGuideId === 'focus_brackets' && (
          <g stroke="rgba(255, 255, 255, 0.75)" strokeWidth="1.5" fill="none">
            {/* Central AF Box */}
            <path d={`M ${cx - 24} ${cy - 14} L ${cx - 24} ${cy - 24} L ${cx - 14} ${cy - 24}`} />
            <path d={`M ${cx + 14} ${cy - 24} L ${cx + 24} ${cy - 24} L ${cx + 24} ${cy - 14}`} />
            <path d={`M ${cx - 24} ${cy + 14} L ${cx - 24} ${cy + 24} L ${cx - 14} ${cy + 24}`} />
            <path d={`M ${cx + 14} ${cy + 24} L ${cx + 24} ${cy + 24} L ${cx + 24} ${cy + 14}`} />
            <circle cx={cx} cy={cy} r="2.5" fill="rgba(251, 191, 36, 0.9)" />
            {/* Peripheral Acquisition Points */}
            <line x1={cx - W * 0.25} y1={cy} x2={cx - W * 0.25 + 12} y2={cy} />
            <line x1={cx + W * 0.25 - 12} y1={cy} x2={cx + W * 0.25} y2={cy} />
          </g>
        )}

        {/* ── 9. ANAMORPHIC GUIDES (2.39:1 & 2.0:1 Scope Framing Lines) ── */}
        {activeGuideId === 'anamorphic_guides' && (
          <g stroke="rgba(56, 189, 248, 0.65)" strokeWidth="1" strokeDasharray="6 3">
            {/* 2.39:1 Scope Lines */}
            {(() => {
              const scopeH = W / 2.39;
              const scopeTop = top + (H - scopeH) / 2;
              const scopeBottom = scopeTop + scopeH;
              return (
                <>
                  <line x1={left} y1={scopeTop} x2={left + W} y2={scopeTop} />
                  <line x1={left} y1={scopeBottom} x2={left + W} y2={scopeBottom} />
                </>
              );
            })()}
          </g>
        )}
      </svg>
    </div>
  );
};

/**
 * Calculates a smooth cubic bezier SVG path representing the Fibonacci Golden Spiral.
 */
function computeGoldenSpiralPath(
  x: number,
  y: number,
  w: number,
  h: number,
  direction: 'tl' | 'tr' | 'bl' | 'br'
): string {
  // Coordinates of golden spiral approximation inside bounding box
  if (direction === 'br') {
    return `M ${x} ${y + h} C ${x} ${y + h * 0.45}, ${x + w * 0.45} ${y}, ${x + w} ${y} C ${x + w * 0.8} ${y}, ${x + w} ${y + h * 0.6}, ${x + w * 0.72} ${y + h * 0.62} C ${x + w * 0.55} ${y + h * 0.62}, ${x + w * 0.58} ${y + h * 0.42}, ${x + w * 0.62} ${y + h * 0.45}`;
  }
  return `M ${x + w} ${y + h} C ${x + w} ${y + h * 0.45}, ${x + w * 0.55} ${y}, ${x} ${y} C ${x + w * 0.2} ${y}, ${x} ${y + h * 0.6}, ${x + w * 0.28} ${y + h * 0.62}`;
}
