import {
  useRef,
  useEffect,
  useCallback,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { FILTER_REGISTRY, FilterDefinition } from '../../filters/registry';
import { useFilterStore } from '../../stores/filterStore';

interface FilterStripProps {
  className?: string;
  onFilterChange?: (filter: FilterDefinition) => void;
}

export const FilterStrip: FC<FilterStripProps> = ({
  className = '',
  onFilterChange,
}) => {
  const { activeFilterId, setActiveFilterId } = useFilterStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);

  // Drag / swipe state
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const hasMovedRef = useRef(false);

  const activeIndex = Math.max(
    0,
    FILTER_REGISTRY.findIndex((f) => f.id === activeFilterId)
  );

  // Scroll active item smoothly into center
  const centerItem = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
    const container = containerRef.current;
    const item = itemsRef.current[index];
    if (!container || !item) return;

    const containerCenter = container.clientWidth / 2;
    const itemCenter = item.offsetLeft + item.offsetWidth / 2;
    const targetScrollLeft = itemCenter - containerCenter;

    if (typeof container.scrollTo === 'function') {
      try {
        container.scrollTo({
          left: targetScrollLeft,
          behavior,
        });
      } catch {
        container.scrollLeft = targetScrollLeft;
      }
    } else {
      container.scrollLeft = targetScrollLeft;
    }
  }, []);

  // Center active filter on mount and activeFilterId change
  useEffect(() => {
    centerItem(activeIndex, 'smooth');
  }, [activeIndex, centerItem]);

  const selectFilter = useCallback(
    (filter: FilterDefinition) => {
      setActiveFilterId(filter.id);
      onFilterChange?.(filter);
    },
    [setActiveFilterId, onFilterChange]
  );

  // Keyboard navigation
  const handleKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = Math.min(activeIndex + 1, FILTER_REGISTRY.length - 1);
      selectFilter(FILTER_REGISTRY[nextIndex]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = Math.max(activeIndex - 1, 0);
      selectFilter(FILTER_REGISTRY[prevIndex]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectFilter(FILTER_REGISTRY[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectFilter(FILTER_REGISTRY[FILTER_REGISTRY.length - 1]);
    }
  };

  // Find nearest filter to the center of container and snap to it
  const snapToNearestFilter = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const containerCenter = container.scrollLeft + container.clientWidth / 2;
    let closestIndex = 0;
    let closestDistance = Infinity;

    itemsRef.current.forEach((item, index) => {
      if (!item) return;
      const itemCenter = item.offsetLeft + item.offsetWidth / 2;
      const dist = Math.abs(containerCenter - itemCenter);
      if (dist < closestDistance) {
        closestDistance = dist;
        closestIndex = index;
      }
    });

    selectFilter(FILTER_REGISTRY[closestIndex]);
  }, [selectFilter]);

  // Pointer drag & touch swipe handling
  const handlePointerDown = (e: ReactPointerEvent) => {
    const container = containerRef.current;
    if (!container) return;

    isDraggingRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = e.clientX;
    scrollLeftStartRef.current = container.scrollLeft;

    try {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // Non-critical capture fallback
    }
  };

  const handlePointerMove = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const deltaX = e.clientX - startXRef.current;
    if (Math.abs(deltaX) > 4) {
      hasMovedRef.current = true;
    }

    container.scrollLeft = scrollLeftStartRef.current - deltaX;
  };

  const handlePointerUp = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Non-critical capture fallback
    }

    if (hasMovedRef.current) {
      snapToNearestFilter();
    }
  };

  return (
    <nav
      aria-label="Filter Presets"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="filter-strip"
      className={`w-full max-w-xl mx-auto select-none outline-none focus-visible:ring-1 focus-visible:ring-gray-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background ${className}`}
    >
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex items-center overflow-x-auto no-scrollbar scroll-smooth py-2 px-[40vw] md:px-48 space-x-6 cursor-grab active:cursor-grabbing touch-pan-x"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {FILTER_REGISTRY.map((filter, index) => {
          const isActive = filter.id === activeFilterId;

          return (
            <button
              key={filter.id}
              ref={(el) => {
                itemsRef.current[index] = el;
              }}
              type="button"
              onClick={() => {
                if (!hasMovedRef.current) {
                  selectFilter(filter);
                }
              }}
              data-testid={`filter-item-${filter.id}`}
              data-active={isActive ? 'true' : 'false'}
              aria-pressed={isActive}
              className={`relative flex-shrink-0 px-2.5 py-1.5 transition-all duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                isActive
                  ? 'text-gray-50 font-bold scale-105'
                  : 'text-gray-400 hover:text-gray-200 font-medium scale-100'
              }`}
            >
              <span className="hud-label text-sm tracking-hud uppercase">
                {filter.label}
              </span>

              {/* Minimal HUD active underline */}
              {isActive && (
                <span
                  data-testid="filter-active-indicator"
                  className="absolute bottom-0 left-2 right-2 h-[2px] bg-gray-100 shadow-scrim"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
