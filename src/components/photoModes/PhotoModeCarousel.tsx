import {
  useRef,
  useCallback,
  type FC,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { PHOTO_MODE_REGISTRY, PhotoModeDefinition } from '../../photoModes';
import { PhotoModeCard } from './PhotoModeCard';
import { useFilterStore } from '../../stores/filterStore';

export interface PhotoModeCarouselProps {
  className?: string;
  onModeChange?: (mode: PhotoModeDefinition) => void;
}

export const PhotoModeCarousel: FC<PhotoModeCarouselProps> = ({
  className = '',
  onModeChange,
}) => {
  const { activePhotoModeId, setActivePhotoMode } = useFilterStore();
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
    container.setPointerCapture(e.pointerId);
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

  const snapToNearest = useCallback(() => {
    const container = containerRef.current;
    if (!container || itemsRef.current.length === 0) return;

    const containerCenter = container.scrollLeft + container.clientWidth / 2;
    let closestIndex = 0;
    let minDistance = Infinity;

    itemsRef.current.forEach((el, index) => {
      if (!el) return;
      const itemCenter = el.offsetLeft + el.offsetWidth / 2;
      const distance = Math.abs(containerCenter - itemCenter);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = index;
      }
    });

    selectMode(PHOTO_MODE_REGISTRY[closestIndex]);
    centerItem(closestIndex, true);
  }, [selectMode, centerItem]);

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      containerRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released
    }

    if (hasMovedRef.current) {
      snapToNearest();
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    containerRef.current.scrollLeft += delta;

    if (wheelTimeoutRef.current) {
      clearTimeout(wheelTimeoutRef.current);
    }
    wheelTimeoutRef.current = setTimeout(() => {
      snapToNearest();
    }, 120);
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
      className={`relative w-full max-w-2xl mx-auto select-none outline-none focus-visible:ring-1 focus-visible:ring-gray-400 ${className}`}
    >
      {/* Horizontal Carousel */}
      <div
        ref={containerRef}
        role="radiogroup"
        aria-label="Photo Mode Cards"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="flex items-center space-x-3 px-[40vw] sm:px-44 py-1 overflow-x-auto no-scrollbar cursor-grab active:cursor-grabbing touch-pan-x"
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
                  selectMode(selected);
                  centerItem(index, true);
                }}
              />
            </div>
          );
        })}
      </div>
    </nav>
  );
};
