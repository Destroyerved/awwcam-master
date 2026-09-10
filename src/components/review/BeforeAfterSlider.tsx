import {
  useState,
  useRef,
  useCallback,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

export interface BeforeAfterSliderProps {
  rawSrc: string;
  processedSrc: string;
  alt?: string;
  initialSplit?: number; // 0 to 100, default 50
  className?: string;
}

export const BeforeAfterSlider: FC<BeforeAfterSliderProps> = ({
  rawSrc,
  processedSrc,
  alt = 'Photo comparison',
  initialSplit = 50,
  className = '',
}) => {
  const [splitPercent, setSplitPercent] = useState(Math.max(0, Math.min(100, initialSplit)));
  const [isDragging, setIsDragging] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;

    const offsetX = clientX - rect.left;
    const clampedPct = Math.max(0, Math.min(100, (offsetX / rect.width) * 100));
    setSplitPercent(clampedPct);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Only primary pointer button
    if (e.button !== 0) return;

    isDraggingRef.current = true;
    setIsDragging(true);

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Non-critical fallback
    }

    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);

    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Non-critical fallback
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const STEP = 5;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setSplitPercent((prev) => Math.max(0, prev - STEP));
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSplitPercent((prev) => Math.min(100, prev + STEP));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSplitPercent(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSplitPercent(100);
    }
  };

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Before and after image comparison slider"
      data-testid="before-after-slider"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full h-full overflow-hidden select-none touch-none cursor-ew-resize bg-[#0A0A0A] ${className}`}
    >
      {/* Base Layer: Raw (Color / Unprocessed) Frame */}
      <img
        src={rawSrc}
        alt={`${alt} (Raw capture)`}
        data-testid="slider-raw-image"
        className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
        draggable={false}
      />

      {/* Top Layer: Processed (Monochrome) Frame with dynamic clip-path */}
      <img
        src={processedSrc}
        alt={`${alt} (Processed)`}
        data-testid="slider-processed-image"
        className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
        draggable={false}
        style={{
          clipPath: `inset(0 ${(100 - splitPercent).toFixed(2)}% 0 0)`,
        }}
      />

      {/* Vertical Hairline Divider */}
      <div
        data-testid="slider-divider"
        className="absolute top-0 bottom-0 w-[2px] bg-white pointer-events-none shadow-[0_0_10px_rgba(0,0,0,0.85)] z-20"
        style={{
          left: `${splitPercent}%`,
          transform: 'translateX(-50%)',
        }}
      >
        {/* Tactile Handle Center Pill */}
        <div
          role="slider"
          aria-label="Split position"
          aria-valuenow={Math.round(splitPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          data-testid="slider-handle"
          className={`
            absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
            w-9 h-9 rounded-full
            bg-gray-950/95 border-2 border-white
            shadow-scrim backdrop-blur-md
            flex items-center justify-center
            pointer-events-auto cursor-ew-resize
            focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-200
            motion-safe:transition-transform motion-safe:duration-75
            motion-reduce:transition-none
            ${isDragging ? 'scale-110 border-gray-200' : 'scale-100'}
          `}
        >
          <span className="text-[11px] font-bold text-gray-100 tracking-tighter select-none pointer-events-none">
            ◀▶
          </span>
        </div>
      </div>

      {/* HUD Pill Indicators */}
      <div className="absolute top-4 left-4 z-20 pointer-events-none">
        <span
          data-testid="badge-raw"
          className="px-2.5 py-1 bg-gray-950/85 border border-gray-800 hud-label text-[10px] tracking-hud text-gray-300 shadow-scrim backdrop-blur-sm"
        >
          RAW
        </span>
      </div>

      <div className="absolute top-4 right-4 z-20 pointer-events-none">
        <span
          data-testid="badge-processed"
          className="px-2.5 py-1 bg-gray-950/85 border border-gray-800 hud-label text-[10px] tracking-hud text-gray-300 shadow-scrim backdrop-blur-sm"
        >
          PROCESSED
        </span>
      </div>
    </div>
  );
};
