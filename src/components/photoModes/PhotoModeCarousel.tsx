import {
  useRef,
  useState,
  useEffect,
  useCallback,
  type FC,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { PHOTO_MODE_REGISTRY, PhotoModeDefinition, getPhotoModeById } from '../../photoModes';
import { PhotoModeCard } from './PhotoModeCard';
import { useFilterStore } from '../../stores/filterStore';

export interface PhotoModeCarouselProps {
  className?: string;
  onModeChange?: (mode: PhotoModeDefinition) => void;
  onHoverMode?: (mode: PhotoModeDefinition | null) => void;
}

export const PhotoModeCarousel: FC<PhotoModeCarouselProps> = ({
  className = '',
  onModeChange,
  onHoverMode,
}) => {
  const { activePhotoModeId, setActivePhotoMode } = useFilterStore();
  const [hoveredMode, setHoveredMode] = useState<PhotoModeDefinition | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLDivElement | null)[]>([]);

  // Drag physics state
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const hasMovedRef = useRef(false);
  const pointerSamplesRef = useRef<{ x: number; time: number }[]>([]);
  const momentumRafIdRef = useRef<number | null>(null);
  const wheelTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const activeIndex = Math.max(
    0,
    PHOTO_MODE_REGISTRY.findIndex((m) => m.id === activePhotoModeId)
  );

  const activeMode = getPhotoModeById(activePhotoModeId);
  const displayedMode = hoveredMode || activeMode;

  const handleHover = useCallback(
    (mode: PhotoModeDefinition | null) => {
      setHoveredMode(mode);
      onHoverMode?.(mode);
    },
    [onHoverMode]
  );

  const selectMode = useCallback(
    (mode: PhotoModeDefinition) => {
      setActivePhotoMode(mode.id);
      onModeChange?.(mode);
    },
    [setActivePhotoMode, onModeChange]
  );

  const centerItem = useCallback((index: number, smooth = true) => {
    const container = containerRef.current;
    const item = itemsRef.current[index];
    if (!container || !item) return;

    const containerCenter = container.clientWidth / 2;
    const itemCenter = item.offsetLeft + item.offsetWidth / 2;
    const targetScrollLeft = itemCenter - containerCenter;

    if (typeof container.scrollTo === 'function') {
      container.scrollTo({
        left: Math.max(0, targetScrollLeft),
        behavior: smooth ? 'smooth' : 'auto',
      });
    } else {
      container.scrollLeft = Math.max(0, targetScrollLeft);
    }
  }, []);

  // Auto-scroll active item into view on mount or when active mode changes
  useEffect(() => {
    if (!isDraggingRef.current) {
      centerItem(activeIndex, true);
    }
  }, [activeIndex, centerItem]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (momentumRafIdRef.current !== null) {
      cancelAnimationFrame(momentumRafIdRef.current);
      momentumRafIdRef.current = null;
    }
    const container = containerRef.current;
    if (!container) return;

    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    scrollLeftStartRef.current = container.scrollLeft;
    hasMovedRef.current = false;
    pointerSamplesRef.current = [{ x: e.clientX, time: performance.now() }];
    try {
      container.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture fails
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !containerRef.current) return;

    const deltaX = e.clientX - startXRef.current;
    if (Math.abs(deltaX) > 4) {
      hasMovedRef.current = true;
    }

    containerRef.current.scrollLeft = scrollLeftStartRef.current - deltaX;

    const now = performance.now();
    pointerSamplesRef.current.push({ x: e.clientX, time: now });
    if (pointerSamplesRef.current.length > 5) {
      pointerSamplesRef.current.shift();
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    containerRef.current.scrollLeft += delta;

    if (wheelTimeoutRef.current) {
      clearTimeout(wheelTimeoutRef.current);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    let nextIndex = activeIndex;

    switch (e.key) {
      case 'ArrowLeft':
        nextIndex = Math.max(0, activeIndex - 1);
        break;
      case 'ArrowRight':
        nextIndex = Math.min(PHOTO_MODE_REGISTRY.length - 1, activeIndex + 1);
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = PHOTO_MODE_REGISTRY.length - 1;
        break;
      default:
        return;
    }

    e.preventDefault();
    selectMode(PHOTO_MODE_REGISTRY[nextIndex]);
    centerItem(nextIndex, true);
  };

  return (
    <nav
      aria-label="Photo Modes Carousel"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="photo-mode-carousel"
      className={`relative w-full max-w-2xl mx-auto flex flex-col items-center select-none outline-none focus-visible:ring-1 focus-visible:ring-gray-400 ${className}`}
    >
      {/* Horizontal Draggable/Scrollable Modes Strip */}
      <div
        ref={containerRef}
        role="radiogroup"
        aria-label="Photo Mode Cards"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="w-full flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar space-x-1.5 px-2 py-1 cursor-grab active:cursor-grabbing touch-pan-x"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {PHOTO_MODE_REGISTRY.map((mode, index) => {
          const isActive = mode.id === activePhotoModeId;

          return (
            <div
              key={mode.id}
              ref={(el) => {
                itemsRef.current[index] = el;
              }}
              className="flex-shrink-0"
            >
              <PhotoModeCard
                mode={mode}
                isActive={isActive}
                onSelect={(selected) => {
                  if (!hasMovedRef.current) {
                    selectMode(selected);
                    centerItem(index, true);
                  }
                }}
                onHover={handleHover}
                onFocus={(focused) => handleHover(focused)}
                onBlur={() => handleHover(null)}
              />
            </div>
          );
        })}
      </div>

      {/* Secondary Micro-Label / Tooltip Readout */}
      {(hoveredMode !== null || activePhotoModeId !== 'none') && (
        <div
          data-testid="photo-mode-description-readout"
          className="mt-1 px-2 text-[9px] font-mono text-gray-400 tracking-wider text-center truncate max-w-md animate-fade-in flex items-center justify-center space-x-1"
        >
          <span className="text-gray-200 font-bold uppercase">{displayedMode.shortLabel || displayedMode.name || displayedMode.label}</span>
          {displayedMode.microDescription && (
            <span className="text-accent font-semibold lowercase">
              &ldquo;{displayedMode.microDescription}&rdquo;
            </span>
          )}
          <span className="text-gray-600">//</span>
          <span className="text-gray-400 truncate">{displayedMode.description}</span>
        </div>
      )}
    </nav>
  );
};
