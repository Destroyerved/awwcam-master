import {
  useRef,
  useEffect,
  useCallback,
  type FC,
  type PointerEvent as ReactPointerEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { PHOTO_MODE_REGISTRY, PhotoModeDefinition } from '../../photoModes';
import { CRT_PHOSPHOR_OPTIONS } from '../../photoModes/crt';
import { DEPTH_RAMP_OPTIONS } from '../../photoModes/depthMap';
import { BLOB_TARGET_LIMITS } from '../../photoModes/blobTracker';
import {
  NIGHT_VISION_PHOSPHOR_OPTIONS,
  NIGHT_VISION_MASK_OPTIONS,
} from '../../photoModes/nightVision';
import { useFilterStore } from '../../stores/filterStore';

export interface ModeStripProps {
  className?: string;
  onModeChange?: (mode: PhotoModeDefinition) => void;
}

export const ModeStrip: FC<ModeStripProps> = ({
  className = '',
  onModeChange,
}) => {
  const {
    activePhotoModeId,
    setActivePhotoMode,
    crtPhosphor,
    setCrtPhosphor,
    depthRamp,
    setDepthRamp,
    nightVisionPhosphor,
    setNightVisionPhosphor,
    nightVisionMask,
    setNightVisionMask,
    blobSensitivity,
    setBlobSensitivity,
    blobMaxTargets,
    setBlobMaxTargets,
    datamoshIntensity,
    setDatamoshIntensity,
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

  const activeIndex = Math.max(
    0,
    PHOTO_MODE_REGISTRY.findIndex((m) => m.id === activePhotoModeId)
  );

  // ── 1. Optical Depth Falloff (Scale & Opacity) ───────────────────────────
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

      const scale = 1.08 - 0.22 * (normDist * normDist);
      const opacity = 1.0 - 0.62 * normDist;

      el.style.transform = `scale(${scale.toFixed(3)})`;
      el.style.opacity = `${opacity.toFixed(3)}`;
    });
  }, []);

  // ── 2. Momentum Glide & Snapping ─────────────────────────────────────────
  const cancelMomentum = useCallback(() => {
    if (momentumRafIdRef.current !== null) {
      cancelAnimationFrame(momentumRafIdRef.current);
      momentumRafIdRef.current = null;
    }
  }, []);

  const selectMode = useCallback(
    (mode: PhotoModeDefinition) => {
      setActivePhotoMode(mode.id);
      onModeChange?.(mode);
    },
    [setActivePhotoMode, onModeChange]
  );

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
        onComplete?.();
        return;
      }

      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / durationMs, 1.0);

        const easeProgress = 1.0 - Math.pow(1.0 - progress, 3.0);
        const currentScroll = startScroll + distance * easeProgress;

        container.scrollLeft = currentScroll;
        updateVisuals(currentScroll);

        if (progress < 1.0) {
          momentumRafIdRef.current = requestAnimationFrame(step);
        } else {
          momentumRafIdRef.current = null;
          container.scrollLeft = targetScrollLeft;
          updateVisuals(targetScrollLeft);
          onComplete?.();
        }
      };

      momentumRafIdRef.current = requestAnimationFrame(step);
    },
    [cancelMomentum, updateVisuals]
  );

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

  useEffect(() => {
    if (!isDraggingRef.current && momentumRafIdRef.current === null) {
      centerItem(activeIndex, true);
    }
  }, [activeIndex, centerItem]);

  useEffect(() => {
    return () => {
      cancelMomentum();
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }
    };
  }, [cancelMomentum]);

  // ── 3. Gesture & Pointer Handlers ────────────────────────────────────────
  const handlePointerDown = (e: ReactPointerEvent) => {
    const container = containerRef.current;
    if (!container) return;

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
      // Non-critical fallback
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

    const now = performance.now();
    pointerSamplesRef.current.push({ x: e.clientX, time: now });

    const cutoff = now - 100;
    while (
      pointerSamplesRef.current.length > 2 &&
      pointerSamplesRef.current[0].time < cutoff
    ) {
      pointerSamplesRef.current.shift();
    }

    updateVisuals(currentScroll);
  };

  const handlePointerUp = (e: ReactPointerEvent) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Non-critical fallback
    }

    const container = containerRef.current;
    if (!container) return;

    if (!hasMovedRef.current) {
      return;
    }

    const samples = pointerSamplesRef.current;
    let velocity = 0;

    if (samples.length >= 2) {
      const first = samples[0];
      const last = samples[samples.length - 1];
      const dt = last.time - first.time;
      if (dt > 8) {
        const dx = last.x - first.x;
        velocity = -dx / dt;
      }
    }

    const coastTime = 220;
    const coastDelta = velocity * coastTime;
    const projectedCenter =
      container.scrollLeft + coastDelta + container.clientWidth / 2;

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
        selectMode(PHOTO_MODE_REGISTRY[closestIndex]);
      });
    }
  };

  const handleWheel = (e: ReactWheelEvent) => {
    const container = containerRef.current;
    if (!container) return;

    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 0.5 && Math.abs(e.deltaX) > 1) {
      cancelMomentum();

      container.scrollLeft += e.deltaX;
      updateVisuals(container.scrollLeft);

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
            selectMode(PHOTO_MODE_REGISTRY[closestIndex]);
          });
        }
      }, 120);
    }
  };

  // ── 4. Accessible Keyboard Navigation ────────────────────────────────────
  const handleKeyDown = (e: ReactKeyboardEvent) => {
    let nextIndex = activeIndex;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextIndex = Math.min(activeIndex + 1, PHOTO_MODE_REGISTRY.length - 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nextIndex = Math.max(activeIndex - 1, 0);
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = PHOTO_MODE_REGISTRY.length - 1;
    } else {
      return;
    }

    const targetMode = PHOTO_MODE_REGISTRY[nextIndex];
    selectMode(targetMode);
    centerItem(nextIndex, true);
  };

  const activeMode = PHOTO_MODE_REGISTRY[activeIndex];

  return (
    <nav
      aria-label="Photo Modes"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="mode-strip"
      className={`w-full max-w-xl mx-auto select-none outline-none focus-visible:ring-1 focus-visible:ring-gray-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background ${className}`}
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
        {PHOTO_MODE_REGISTRY.map((mode, index) => {
          const isActive = mode.id === activePhotoModeId;

          return (
            <button
              key={mode.id}
              ref={(el) => {
                itemsRef.current[index] = el;
              }}
              type="button"
              onClick={() => {
                if (!hasMovedRef.current) {
                  selectMode(mode);
                  centerItem(index, true);
                }
              }}
              data-testid={`mode-item-${mode.id}`}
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
              <span className="hud-label text-sm tracking-hud uppercase whitespace-nowrap">
                {mode.label}
              </span>

              {/* Minimal HUD active underline */}
              {isActive && (
                <span
                  data-testid="mode-active-indicator"
                  className="absolute bottom-0 left-2 right-2 h-[2px] bg-gray-100 shadow-scrim"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Mode Description Subtitle */}
      {activeMode && activeMode.description && (
        <div
          data-testid="mode-description"
          className="text-center text-[10px] font-mono tracking-widest text-gray-500 uppercase mt-0.5 truncate px-4"
        >
          {activeMode.description}
        </div>
      )}

      {/* CRT Phosphor Swatch Toggle (White / Green / Amber) */}
      {activePhotoModeId === 'crt' && (
        <div
          data-testid="crt-phosphor-picker"
          className="flex items-center justify-center space-x-2 mt-1.5 pointer-events-auto"
        >
          <div className="flex items-center bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
            {CRT_PHOSPHOR_OPTIONS.map((opt) => {
              const isSelected = crtPhosphor === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCrtPhosphor(opt.id);
                  }}
                  data-testid={`crt-phosphor-${opt.id}`}
                  aria-pressed={isSelected}
                  className={`flex items-center space-x-1.5 px-2.5 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isSelected
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0 shadow-sm"
                    style={{ backgroundColor: opt.dotColor }}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Night Vision Controls (Phosphor Swatches & Goggle Mask Mode) */}
      {(activePhotoModeId === 'night-vision' || activePhotoModeId === 'night_vision') && (
        <div
          data-testid="night-vision-controls"
          className="flex items-center justify-center flex-wrap gap-2 mt-1.5 pointer-events-auto"
        >
          {/* Phosphor Swatches (P43 Green, WP White, Amber) */}
          <div className="flex items-center bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
            {NIGHT_VISION_PHOSPHOR_OPTIONS.map((opt) => {
              const isSelected = nightVisionPhosphor === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setNightVisionPhosphor(opt.id);
                  }}
                  data-testid={`nv-phosphor-${opt.id}`}
                  aria-pressed={isSelected}
                  className={`flex items-center space-x-1.5 px-2.5 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isSelected
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0 shadow-sm"
                    style={{ backgroundColor: opt.dotColor }}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Goggle Mask Mode (Circle / Dual / Full) */}
          <div className="flex items-center bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
            <span className="text-[9px] font-hud tracking-hud uppercase text-gray-400 px-1.5">
              MASK
            </span>
            {NIGHT_VISION_MASK_OPTIONS.map((opt) => {
              const isSelected = nightVisionMask === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setNightVisionMask(opt.id);
                  }}
                  data-testid={`nv-mask-${opt.id}`}
                  aria-pressed={isSelected}
                  className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isSelected
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Depth Map Color Ramp Swatch Toggle (Turbo / Viridis / Grayscale) */}
      {activePhotoModeId === 'depth-map' && (
        <div
          data-testid="depth-ramp-picker"
          className="flex items-center justify-center space-x-2 mt-1.5 pointer-events-auto"
        >
          <div className="flex items-center bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
            {DEPTH_RAMP_OPTIONS.map((opt) => {
              const isSelected = depthRamp === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDepthRamp(opt.id);
                  }}
                  data-testid={`depth-ramp-${opt.id}`}
                  aria-pressed={isSelected}
                  className={`flex items-center space-x-1.5 px-2.5 py-1 text-[10px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isSelected
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0 shadow-sm"
                    style={{ backgroundColor: opt.dotColor }}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Blob Tracker Controls (Sensitivity Slider & Target Count Stepper) */}
      {(activePhotoModeId === 'blob-tracking' || activePhotoModeId === 'blob_tracking') && (
        <div
          data-testid="blob-tracker-controls"
          className="flex items-center justify-center space-x-3 mt-1.5 pointer-events-auto"
        >
          {/* Sensitivity Slider */}
          <div className="flex items-center space-x-2 bg-gray-950/85 backdrop-blur-md px-2.5 py-1 border border-gray-800 shadow-scrim">
            <span className="text-[9px] font-hud tracking-hud uppercase text-gray-400">
              SENS
            </span>
            <input
              type="range"
              min={10}
              max={60}
              step={1}
              value={blobSensitivity}
              onChange={(e) => setBlobSensitivity(Number(e.target.value))}
              data-testid="blob-sensitivity-slider"
              className="w-16 h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-[#E8492A]"
              aria-label="Motion Sensitivity"
            />
            <span className="text-[9px] font-mono text-gray-300 w-4 text-right">
              {blobSensitivity}
            </span>
          </div>

          {/* Max Targets Stepper */}
          <div className="flex items-center bg-gray-950/85 backdrop-blur-md p-0.5 border border-gray-800 shadow-scrim">
            <span className="text-[9px] font-hud tracking-hud uppercase text-gray-400 px-1.5">
              TGTS
            </span>
            {BLOB_TARGET_LIMITS.map((limit) => {
              const isSelected = blobMaxTargets === limit;
              return (
                <button
                  key={limit}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBlobMaxTargets(limit);
                  }}
                  data-testid={`blob-targets-${limit}`}
                  aria-pressed={isSelected}
                  className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isSelected
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {limit}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Datamosh Controls (Glitch Intensity Slider) */}
      {activePhotoModeId === 'datamosh' && (
        <div
          data-testid="datamosh-controls"
          className="flex items-center justify-center space-x-3 mt-1.5 pointer-events-auto"
        >
          <div className="flex items-center space-x-2 bg-gray-950/85 backdrop-blur-md px-2.5 py-1 border border-gray-800 shadow-scrim">
            <span className="text-[9px] font-hud tracking-hud uppercase text-gray-400">
              GLITCH
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(datamoshIntensity * 100)}
              onChange={(e) => setDatamoshIntensity(Number(e.target.value) / 100)}
              data-testid="datamosh-intensity-slider"
              className="w-20 h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-[#E8492A]"
              aria-label="Glitch Intensity"
            />
            <span className="text-[9px] font-mono text-gray-300 w-7 text-right">
              {Math.round(datamoshIntensity * 100)}%
            </span>
          </div>
        </div>
      )}
    </nav>
  );
};
