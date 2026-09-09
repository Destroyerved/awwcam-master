import {
  useRef,
  useEffect,
  useCallback,
  useMemo,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  TINT_REGISTRY,
  TintDefinition,
  createCustomTintDefinition,
} from '../../filters/tints/registry';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { getFilterById } from '../../filters/registry';
import { applyAdjustments, blendToneParameters } from '../../filters/applyAdjustments';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface TintStripProps {
  className?: string;
  onTintChange?: (tint: TintDefinition) => void;
  /**
   * Direct renderer push function for real-time shader crossfade interpolation
   * during active carousel dragging, momentum coasting, and trackpad scrolling.
   */
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const TintStrip: FC<TintStripProps> = ({
  className = '',
  onTintChange,
  rendererPush,
}) => {
  const {
    activeFilterId,
    activeTintId,
    setActiveTintId,
    tintIntensity,
    customTint,
    adjustmentOverrides,
  } = useFilterStore();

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

  // Generate dynamic custom tint definition and full list of tiles
  const customTintDefinition = useMemo(
    () => createCustomTintDefinition(customTint),
    [customTint]
  );

  const allTints = useMemo(
    () => [...TINT_REGISTRY, customTintDefinition],
    [customTintDefinition]
  );

  const activeIndex = Math.max(
    0,
    allTints.findIndex((t) => t.id === activeTintId)
  );

  // ── 1. Continuous Fractional Index & Shader Crossfade ─────────────────────

  /**
   * Calculates the continuous fractional tint index [0, N - 1] corresponding
   * to the current scroll position relative to the container center.
   */
  const computeFractionalIndex = useCallback(
    (scrollLeft: number): number => {
      const container = containerRef.current;
      if (!container || itemsRef.current.length === 0) return activeIndex;

      const containerCenter = scrollLeft + container.clientWidth / 2;
      const items = itemsRef.current;
      const numItems = allTints.length;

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
    },
    [activeIndex, allTints.length]
  );

  /**
   * Interpolates tone parameters between adjacent tints and pushes directly
   * to the WebGL preview shader for zero-latency 60fps preview updates.
   */
  const updateShaderCrossfade = useCallback(
    (scrollLeft: number) => {
      if (!rendererPush) return;

      const fracIndex = computeFractionalIndex(scrollLeft);
      const numItems = allTints.length;

      const indexA = Math.floor(fracIndex);
      const indexB = Math.min(indexA + 1, numItems - 1);
      const alpha = fracIndex - indexA;

      const activeFilter = getFilterById(activeFilterId);
      const tintA = allTints[indexA];
      const tintB = allTints[indexB];

      const paramsA = applyAdjustments(
        activeFilter,
        adjustmentOverrides,
        tintA,
        tintIntensity
      );
      const paramsB = applyAdjustments(
        activeFilter,
        adjustmentOverrides,
        tintB,
        tintIntensity
      );

      const blended = blendToneParameters(paramsA, paramsB, alpha);
      rendererPush(blended, 0);
    },
    [rendererPush, computeFractionalIndex, allTints, activeFilterId, adjustmentOverrides, tintIntensity]
  );

  // ── 2. Optical Depth Falloff (Scale & Opacity) ───────────────────────────

  /**
   * Dynamically updates the scale and opacity of all tint label buttons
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

  const selectTint = useCallback(
    (tint: TintDefinition) => {
      setActiveTintId(tint.id);
      onTintChange?.(tint);

      // Revealing the adjustment panel when custom is selected
      if (tint.id === 'custom') {
        useUIStore.getState().setActivePanel('adjustments');
      }
    },
    [setActiveTintId, onTintChange]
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
   * Centers a specific tint item by index.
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

  // Center active tint on mount and activeTintId change (if not dragging/animating)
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

  /**
   * Snaps to the nearest tint after momentum / gesture ends.
   */
  const snapToNearest = useCallback(
    (velocity = 0) => {
      const container = containerRef.current;
      if (!container) return;

      const fracIndex = computeFractionalIndex(container.scrollLeft);

      // Carry momentum velocity into final target determination
      let targetIndex = Math.round(fracIndex + velocity * 0.18);
      targetIndex = Math.max(0, Math.min(targetIndex, allTints.length - 1));

      selectTint(allTints[targetIndex]);
      centerItem(targetIndex, true);
    },
    [computeFractionalIndex, selectTint, centerItem, allTints]
  );

  // ── 4. Pointer Drag & Touch Physics ──────────────────────────────────────

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Only handle primary button
    if (e.button !== 0) return;

    cancelMomentum();
    const container = containerRef.current;
    if (!container) return;

    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    scrollLeftStartRef.current = container.scrollLeft;
    hasMovedRef.current = false;
    pointerSamplesRef.current = [{ x: e.clientX, time: performance.now() }];

    try {
      container?.setPointerCapture?.(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const deltaX = e.clientX - startXRef.current;
    if (Math.abs(deltaX) > 4) {
      hasMovedRef.current = true;
    }

    const newScroll = scrollLeftStartRef.current - deltaX;
    container.scrollLeft = newScroll;

    updateVisuals(newScroll);
    updateShaderCrossfade(newScroll);

    // Track rolling velocity
    const now = performance.now();
    const samples = pointerSamplesRef.current;
    samples.push({ x: e.clientX, time: now });
    // Keep only recent samples within last 100ms
    while (samples.length > 0 && now - samples[0].time > 100) {
      samples.shift();
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    const container = containerRef.current;
    if (container) {
      try {
        if (container.hasPointerCapture?.(e.pointerId)) {
          container.releasePointerCapture?.(e.pointerId);
        }
      } catch {}
    }

    if (!hasMovedRef.current) {
      // Clean tap/click handled by button onClick
      return;
    }

    // Calculate release velocity in px/ms
    const samples = pointerSamplesRef.current;
    let velocity = 0;
    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = last.time - first.time;
      if (dt > 10) {
        velocity = -(last.x - first.x) / dt; // positive = scrolling right
      }
    }

    snapToNearest(velocity);
  };

  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    const container = containerRef.current;
    if (container) {
      try {
        if (container.hasPointerCapture?.(e.pointerId)) {
          container.releasePointerCapture?.(e.pointerId);
        }
      } catch {}
    }
    snapToNearest(0);
  };

  // ── 5. Trackpad & Wheel Handling ─────────────────────────────────────────

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;

    cancelMomentum();

    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    container.scrollLeft += delta;

    updateVisuals(container.scrollLeft);
    updateShaderCrossfade(container.scrollLeft);

    // Debounce snap after wheel scrolling settles
    if (wheelTimeoutRef.current) {
      clearTimeout(wheelTimeoutRef.current);
    }
    wheelTimeoutRef.current = setTimeout(() => {
      snapToNearest(0);
    }, 140);
  };

  // ── 6. Keyboard Accessibility ────────────────────────────────────────────

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    let nextIndex = activeIndex;

    switch (e.key) {
      case 'ArrowLeft':
        nextIndex = Math.max(0, activeIndex - 1);
        break;
      case 'ArrowRight':
        nextIndex = Math.min(allTints.length - 1, activeIndex + 1);
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = allTints.length - 1;
        break;
      default:
        return;
    }

    e.preventDefault();
    selectTint(allTints[nextIndex]);
    centerItem(nextIndex, true);
  };

  return (
    <nav
      aria-label="Darkroom Tone Selector"
      className={`relative w-full max-w-lg mx-auto select-none ${className}`}
      data-testid="tint-strip-container"
    >
      {/* Edge gradient fade masks */}
      <div className="absolute left-0 top-0 bottom-0 w-10 bg-gradient-to-r from-background via-background/60 to-transparent z-[2] pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-background via-background/60 to-transparent z-[2] pointer-events-none" />

      {/* Center Reticle Indicator */}
      <div
        className="absolute left-1/2 bottom-0.5 -translate-x-1/2 w-1.5 h-1.5 bg-gray-200 z-[3] pointer-events-none"
        aria-hidden="true"
      />

      {/* Horizontal Carousel */}
      <div
        ref={containerRef}
        role="radiogroup"
        aria-label="Darkroom Tones"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onWheel={handleWheel}
        className="flex items-center space-x-6 px-[50vw] sm:px-44 py-3 overflow-x-hidden cursor-grab active:cursor-grabbing touch-pan-x focus:outline-none focus-visible:ring-1 focus-visible:ring-gray-400 no-scrollbar"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {allTints.map((tint, index) => {
          const isSelected = tint.id === activeTintId;
          const isCustom = tint.id === 'custom';

          return (
            <button
              key={tint.id}
              ref={(el) => {
                itemsRef.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected ? 0 : -1}
              data-testid={`tint-btn-${tint.id}`}
              onClick={() => {
                selectTint(tint);
                centerItem(index, true);
              }}
              className={`flex-shrink-0 flex items-center gap-2 py-1.5 px-3 hud-label text-xs tracking-hud uppercase transition-fade-120 transform-gpu cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 border ${
                isSelected
                  ? 'text-gray-100 font-bold border-gray-500 bg-gray-900/80 shadow-scrim'
                  : 'text-gray-400 font-medium border-transparent hover:text-gray-200 hover:border-gray-800'
              }`}
              style={{
                transformOrigin: 'center center',
                willChange: 'transform, opacity',
              }}
            >
              {/* Duotone Swatch Dot */}
              <span
                className={`w-2.5 h-2.5 rounded-full border border-gray-500/50 flex-shrink-0 inline-block ${
                  isCustom ? 'ring-1 ring-accent/60' : ''
                }`}
                style={{
                  background: `linear-gradient(135deg, ${tint.shadowHex} 0%, ${tint.highlightHex} 100%)`,
                }}
                aria-hidden="true"
              />
              <span>{tint.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
