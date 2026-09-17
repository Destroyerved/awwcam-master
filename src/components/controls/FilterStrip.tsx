import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { FILTER_REGISTRY, FilterDefinition } from '../../filters/registry';
import { useFilterStore } from '../../stores/filterStore';
import { applyAdjustments, blendToneParameters } from '../../filters/applyAdjustments';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';
import { PaletteStrip } from './PaletteStrip';

export interface FilterStripProps {
  className?: string;
  onFilterChange?: (filter: FilterDefinition) => void;
  /**
   * Direct renderer push function for real-time shader crossfade interpolation
   * during active carousel dragging, momentum coasting, and trackpad scrolling.
   */
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const FilterStrip: FC<FilterStripProps> = ({
  className = '',
  onFilterChange,
  rendererPush,
}) => {
  const { activeFilterId, setActiveFilterId, adjustmentOverrides } = useFilterStore();
  const [lookSubTab, setLookSubTab] = useState<'presets' | 'palettes'>('presets');
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);

  // Drag / swipe physics state
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const hasMovedRef = useRef(false);
  const pointerSamplesRef = useRef<{ x: number; time: number }[]>([]);
  const momentumRafIdRef = useRef<number | null>(null);
  const wheelTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const activeIndex = Math.max(
    0,
    FILTER_REGISTRY.findIndex((f) => f.id === activeFilterId)
  );

  // ── 1. Continuous Fractional Index & Shader Crossfade ─────────────────────

  /**
   * Calculates the continuous fractional filter index [0, N - 1] corresponding
   * to the current scroll position relative to the container center.
   */
  const computeFractionalIndex = useCallback((scrollLeft: number): number => {
    const container = containerRef.current;
    if (!container || itemsRef.current.length === 0) return activeIndex;

    const containerCenter = scrollLeft + container.clientWidth / 2;
    const items = itemsRef.current;
    const numItems = FILTER_REGISTRY.length;

    // Build centers
    const centers: number[] = [];
    for (let i = 0; i < numItems; i++) {
      const el = items[i];
      if (el) {
        centers.push(el.offsetLeft + el.offsetWidth / 2);
      } else {
        centers.push(0);
      }
    }

    if (centers.length === 0) return 0;
    if (containerCenter <= centers[0]) return 0;
    if (containerCenter >= centers[numItems - 1]) return numItems - 1;

    for (let i = 0; i < numItems - 1; i++) {
      const cA = centers[i];
      const cB = centers[i + 1];
      if (containerCenter >= cA && containerCenter <= cB) {
        const span = cB - cA;
        const progress = span > 0 ? (containerCenter - cA) / span : 0;
        return i + progress;
      }
    }

    return numItems - 1;
  }, [activeIndex]);

  /**
   * Interpolates tone parameters between adjacent filters and pushes directly
   * to the WebGL preview shader for zero-latency 60fps preview updates.
   */
  const updateShaderCrossfade = useCallback(
    (scrollLeft: number) => {
      if (!rendererPush) return;

      const fracIndex = computeFractionalIndex(scrollLeft);
      const numItems = FILTER_REGISTRY.length;

      const indexA = Math.floor(fracIndex);
      const indexB = Math.min(indexA + 1, numItems - 1);
      const alpha = fracIndex - indexA;

      const filterA = FILTER_REGISTRY[indexA];
      const filterB = FILTER_REGISTRY[indexB];

      const paramsA = applyAdjustments(filterA, adjustmentOverrides);
      const paramsB = applyAdjustments(filterB, adjustmentOverrides);

      const blended = blendToneParameters(paramsA, paramsB, alpha);
      rendererPush(blended, 0);
    },
    [rendererPush, computeFractionalIndex, adjustmentOverrides]
  );

  // ── 2. Optical Depth Falloff (Scale & Opacity) ───────────────────────────

  /**
   * Dynamically updates the scale and opacity of all filter label buttons
   * based on their distance from the viewport center. Runs directly on element refs
   * for smooth 60fps animation without React re-rendering.
   */
  const updateVisuals = useCallback((scrollLeft: number) => {
    const container = containerRef.current;
    if (!container) return;

    const containerCenter = scrollLeft + container.clientWidth / 2;
    const maxDistance = Math.max(container.clientWidth * 0.4, 160);

    itemsRef.current.forEach((el) => {
      if (!el) return;

      const itemCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(containerCenter - itemCenter);
      const normDist = Math.min(dist / maxDistance, 1.0);

      // Depth curve: active item 1.08 scale, falling off to 0.86 at edges
      const scale = 1.08 - 0.22 * (normDist * normDist);
      // Opacity curve: 1.0 at center, falling off to 0.38 at edges
      const opacity = 1.0 - 0.62 * normDist;

      el.style.transform = `scale(${scale.toFixed(3)})`;
      el.style.opacity = `${opacity.toFixed(3)}`;
    });
  }, []);

  // ── 3. Momentum Glide & Snapping ─────────────────────────────────────────

  const cancelMomentum = useCallback(() => {
    if (momentumRafIdRef.current !== null) {
      cancelAnimationFrame(momentumRafIdRef.current);
      momentumRafIdRef.current = null;
    }
  }, []);

  const selectFilter = useCallback(
    (filter: FilterDefinition) => {
      setActiveFilterId(filter.id);
      onFilterChange?.(filter);
    },
    [setActiveFilterId, onFilterChange]
  );

  /**
   * Smoothly animates the container scroll position from start to target
   * using a physical deceleration cubic-ease curve, updating visuals & shader on each tick.
   */
  const animateScrollTo = useCallback(
    (targetScrollLeft: number, durationMs = 240, onComplete?: () => void) => {
      const container = containerRef.current;
      if (!container) return;

      cancelMomentum();

      const startScroll = container.scrollLeft;
      const distance = targetScrollLeft - startScroll;

      if (Math.abs(distance) < 1) {
        container.scrollLeft = targetScrollLeft;
        updateVisuals(targetScrollLeft);
        updateShaderCrossfade(targetScrollLeft);
        onComplete?.();
        return;
      }

      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / durationMs, 1.0);

        // Cubic deceleration: fast initial coast, gentle settling
        const easeProgress = 1.0 - Math.pow(1.0 - progress, 3.0);
        const currentScroll = startScroll + distance * easeProgress;

        container.scrollLeft = currentScroll;
        updateVisuals(currentScroll);
        updateShaderCrossfade(currentScroll);

        if (progress < 1.0) {
          momentumRafIdRef.current = requestAnimationFrame(step);
        } else {
          momentumRafIdRef.current = null;
          container.scrollLeft = targetScrollLeft;
          updateVisuals(targetScrollLeft);
          updateShaderCrossfade(targetScrollLeft);
          onComplete?.();
        }
      };

      momentumRafIdRef.current = requestAnimationFrame(step);
    },
    [cancelMomentum, updateVisuals, updateShaderCrossfade]
  );

  /**
   * Centers a specific filter item by index.
   */
  const centerItem = useCallback(
    (index: number, animate = true) => {
      const container = containerRef.current;
      const item = itemsRef.current[index];
      if (!container || !item) return;

      const containerCenter = container.clientWidth / 2;
      const itemCenter = item.offsetLeft + item.offsetWidth / 2;
      const targetScrollLeft = itemCenter - containerCenter;

      if (animate) {
        animateScrollTo(targetScrollLeft, 220);
      } else {
        cancelMomentum();
        container.scrollLeft = targetScrollLeft;
        updateVisuals(targetScrollLeft);
      }
    },
    [animateScrollTo, cancelMomentum, updateVisuals]
  );

  // Center active filter on mount and activeFilterId change (if not dragging/animating)
  useEffect(() => {
    if (!isDraggingRef.current && momentumRafIdRef.current === null) {
      centerItem(activeIndex, true);
    }
  }, [activeIndex, centerItem]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cancelMomentum();
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }
    };
  }, [cancelMomentum]);

  // ── 4. Gesture & Multi-Input Handlers ────────────────────────────────────

  const handlePointerDown = (e: ReactPointerEvent) => {
    const container = containerRef.current;
    if (!container) return;

    // Interrupt any ongoing momentum animation immediately
    cancelMomentum();

    isDraggingRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = e.clientX;
    scrollLeftStartRef.current = container.scrollLeft;

    const now = performance.now();
    pointerSamplesRef.current = [{ x: e.clientX, time: now }];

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
    if (Math.abs(deltaX) > 3) {
      hasMovedRef.current = true;
    }

    const currentScroll = scrollLeftStartRef.current - deltaX;
    container.scrollLeft = currentScroll;

    // Record sample for velocity calculation
    const now = performance.now();
    pointerSamplesRef.current.push({ x: e.clientX, time: now });

    // Prune samples older than 100ms
    const cutoff = now - 100;
    while (
      pointerSamplesRef.current.length > 2 &&
      pointerSamplesRef.current[0].time < cutoff
    ) {
      pointerSamplesRef.current.shift();
    }

    // Real-time 60fps visuals & shader crossfade updates
    updateVisuals(currentScroll);
    updateShaderCrossfade(currentScroll);
  };

  const handlePointerUp = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Non-critical capture fallback
    }

    const container = containerRef.current;
    if (!container) return;

    if (!hasMovedRef.current) {
      return;
    }

    // Compute release velocity from recent pointer samples
    const samples = pointerSamplesRef.current;
    let velocity = 0; // px/ms

    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = last.time - first.time;
      if (dt > 8) {
        // Pointer moved delta: dragging left gives negative dx, which means positive scroll velocity
        const dx = last.x - first.x;
        velocity = -dx / dt;
      }
    }

    // Velocity momentum: project coasting distance
    const coastTime = 220; // ms
    const coastDelta = velocity * coastTime;
    const projectedCenter =
      container.scrollLeft + coastDelta + container.clientWidth / 2;

    // Find closest filter to projected resting center
    let closestIndex = 0;
    let closestDist = Infinity;

    itemsRef.current.forEach((el, index) => {
      if (!el) return;
      const itemCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(projectedCenter - itemCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closestIndex = index;
      }
    });

    const targetItem = itemsRef.current[closestIndex];
    if (targetItem) {
      const containerCenter = container.clientWidth / 2;
      const targetScroll =
        targetItem.offsetLeft + targetItem.offsetWidth / 2 - containerCenter;

      const animDuration = Math.min(Math.max(Math.abs(velocity) * 200 + 200, 180), 380);

      animateScrollTo(targetScroll, animDuration, () => {
        selectFilter(FILTER_REGISTRY[closestIndex]);
      });
    }
  };

  /**
   * Trackpad horizontal scroll support via wheel events.
   */
  const handleWheel = (e: ReactWheelEvent) => {
    const container = containerRef.current;
    if (!container) return;

    // Only intercept predominantly horizontal gestures
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 && Math.abs(e.deltaX) > 1) {
      cancelMomentum();

      container.scrollLeft += e.deltaX;
      updateVisuals(container.scrollLeft);
      updateShaderCrossfade(container.scrollLeft);

      // Debounce snap-to-nearest when wheel scrolling stops
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }

      wheelTimeoutRef.current = setTimeout(() => {
        const containerCenter = container.scrollLeft + container.clientWidth / 2;
        let closestIndex = 0;
        let closestDist = Infinity;

        itemsRef.current.forEach((el, index) => {
          if (!el) return;
          const itemCenter = el.offsetLeft + el.offsetWidth / 2;
          const dist = Math.abs(containerCenter - itemCenter);
          if (dist < closestDist) {
            closestDist = dist;
            closestIndex = index;
          }
        });

        const targetItem = itemsRef.current[closestIndex];
        if (targetItem) {
          const targetScroll =
            targetItem.offsetLeft + targetItem.offsetWidth / 2 - container.clientWidth / 2;
          animateScrollTo(targetScroll, 180, () => {
            selectFilter(FILTER_REGISTRY[closestIndex]);
          });
        }
      }, 120);
    }
  };

  // ── 5. Accessible Keyboard Navigation ────────────────────────────────────

  const handleKeyDown = (e: ReactKeyboardEvent) => {
    let nextIndex = activeIndex;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextIndex = Math.min(activeIndex + 1, FILTER_REGISTRY.length - 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nextIndex = Math.max(activeIndex - 1, 0);
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = FILTER_REGISTRY.length - 1;
    } else {
      return;
    }

    const targetFilter = FILTER_REGISTRY[nextIndex];
    selectFilter(targetFilter);
    centerItem(nextIndex, true);
  };

  return (
    <div className={`w-full max-w-xl mx-auto flex flex-col items-center select-none ${className}`}>
      {/* Compact Look Sub-Navigation: PRESETS | PALETTES */}
      <div
        data-testid="look-subnav"
        className="flex items-center justify-center space-x-1 mb-1 bg-gray-950/80 backdrop-blur-md p-0.5 border border-gray-800 shadow-sm"
      >
        <button
          type="button"
          onClick={() => setLookSubTab('presets')}
          data-testid="look-subnav-presets"
          aria-pressed={lookSubTab === 'presets'}
          className={`px-3 py-0.5 text-[9px] font-mono tracking-hud uppercase transition-colors cursor-pointer ${
            lookSubTab === 'presets'
              ? 'bg-gray-100 text-gray-950 font-bold shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          LOOKS
        </button>
        <button
          type="button"
          onClick={() => setLookSubTab('palettes')}
          data-testid="look-subnav-palettes"
          aria-pressed={lookSubTab === 'palettes'}
          className={`px-3 py-0.5 text-[9px] font-mono tracking-hud uppercase transition-colors cursor-pointer ${
            lookSubTab === 'palettes'
              ? 'bg-gray-100 text-gray-950 font-bold shadow-sm'
              : 'text-gray-400 hover:text-gray-200'
          }`}
        >
          PALETTES
        </button>
      </div>

      {lookSubTab === 'palettes' ? (
        <div className="w-full animate-fade-in" data-testid="look-palette-wrapper">
          <PaletteStrip rendererPush={rendererPush} />
        </div>
      ) : (
        <nav
          aria-label="Filter Presets"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          data-testid="filter-strip"
          className="w-full select-none outline-none focus-visible:ring-1 focus-visible:ring-gray-400 animate-fade-in"
        >
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="flex items-center overflow-x-auto no-scrollbar py-2 px-[40vw] md:px-48 space-x-6 cursor-grab active:cursor-grabbing touch-pan-x"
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
                      centerItem(index, true);
                    }
                  }}
                  data-testid={`filter-item-${filter.id}`}
                  data-active={isActive ? 'true' : 'false'}
                  aria-pressed={isActive}
                  className={`relative flex-shrink-0 px-2.5 py-1.5 transition-colors duration-150 ease-out focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-300 ${
                    isActive
                      ? 'text-gray-50 font-bold'
                      : 'text-gray-400 hover:text-gray-200 font-medium'
                  }`}
                  style={{
                    willChange: 'transform, opacity',
                  }}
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
      )}
    </div>
  );
};
