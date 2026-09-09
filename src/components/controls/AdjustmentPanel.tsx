import { useRef, useEffect, useCallback, type FC } from 'react';
import { Slider } from '../common/Slider';
import { useFilterStore } from '../../stores/filterStore';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { getFilterById } from '../../filters/registry';
import { applyAdjustments } from '../../filters/applyAdjustments';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface AdjustmentPanelProps {
  values?: AdjustmentValues;
  onChange?: (key: keyof AdjustmentValues, value: number) => void;
  onReset?: () => void;
  onClose?: () => void;
  onConfirm?: () => void;
  onCancel?: () => void;
  title?: string;
  isApplying?: boolean;
  className?: string;
  /**
   * Optional direct renderer push function. When provided, slider drags push tone
   * parameters directly into the shader, bypassing React state. The Zustand store
   * is only updated on drag end (pointerup).
   */
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const AdjustmentPanel: FC<AdjustmentPanelProps> = ({
  values: propValues,
  onChange: propOnChange,
  onReset: propOnReset,
  onClose,
  onConfirm,
  onCancel,
  title = 'TONAL ADJUSTMENTS',
  isApplying = false,
  className = '',
  rendererPush,
}) => {
  const {
    adjustmentOverrides: storeValues,
    activeFilterId,
    setAdjustmentOverride,
    resetAdjustments,
  } = useFilterStore();

  const currentValues: AdjustmentValues = {
    ...DEFAULT_ADJUSTMENT_VALUES,
    ...(propValues ?? storeValues),
  };

  // Live adjustment buffer for direct-push mode: tracks values during drag
  // without triggering React re-renders
  const liveValuesRef = useRef<AdjustmentValues>({ ...currentValues });
  const isDraggingRef = useRef(false);

  // Keep ref synced with latest props/store values when not dragging
  useEffect(() => {
    if (!isDraggingRef.current) {
      liveValuesRef.current = { ...currentValues };
    }
  }, [currentValues]);

  // Push current live values directly to the renderer (bypasses React)
  const pushToRenderer = useCallback(() => {
    if (!rendererPush) return;
    const activeFilter = getFilterById(activeFilterId);
    const toneParams = applyAdjustments(activeFilter, liveValuesRef.current);
    rendererPush(toneParams, 0);
  }, [rendererPush, activeFilterId]);

  // Throttled update via requestAnimationFrame
  const pendingUpdatesRef = useRef<Partial<AdjustmentValues>>({});
  const rafIdRef = useRef<number | null>(null);

  const triggerUpdate = useCallback((key: keyof AdjustmentValues, value: number) => {
    if (propOnChange) {
      propOnChange(key, value);
    } else {
      setAdjustmentOverride(key, value);
    }
  }, [propOnChange, setAdjustmentOverride]);

  const scheduleUpdate = useCallback((key: keyof AdjustmentValues, value: number) => {
    // Always update the live buffer immediately
    liveValuesRef.current = { ...liveValuesRef.current, [key]: value };

    if (rendererPush && isDraggingRef.current) {
      // Direct push mode: update shader immediately, skip React during drag
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          pushToRenderer();
          rafIdRef.current = null;
        });
      }
      return;
    }

    // Standard mode: batch and commit to Zustand via rAF
    pendingUpdatesRef.current[key] = value;

    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        Object.entries(pendingUpdatesRef.current).forEach(([k, v]) => {
          if (v !== undefined) {
            triggerUpdate(k as keyof AdjustmentValues, v);
          }
        });
        pendingUpdatesRef.current = {};
        rafIdRef.current = null;
      });
    }
  }, [rendererPush, pushToRenderer, triggerUpdate]);

  // Called when a slider drag begins
  const handleDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  // Called when a slider drag ends — commit final values to Zustand
  const handleDragEnd = useCallback(() => {
    isDraggingRef.current = false;

    if (rendererPush) {
      // Commit all buffered values to store at once
      const live = liveValuesRef.current;
      if (propOnChange) {
        Object.entries(live).forEach(([k, v]) => {
          if (v !== undefined) {
            propOnChange(k as keyof AdjustmentValues, v);
          }
        });
      } else {
        Object.entries(live).forEach(([k, v]) => {
          if (v !== undefined) {
            setAdjustmentOverride(k as keyof AdjustmentValues, v);
          }
        });
      }
    }

    // Flush any remaining pending updates
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    Object.entries(pendingUpdatesRef.current).forEach(([k, v]) => {
      if (v !== undefined) {
        triggerUpdate(k as keyof AdjustmentValues, v);
      }
    });
    pendingUpdatesRef.current = {};
  }, [rendererPush, propOnChange, setAdjustmentOverride, triggerUpdate]);

  const handleReset = () => {
    if (propOnReset) {
      propOnReset();
    } else {
      resetAdjustments();
    }
  };

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  return (
    <section
      aria-label={title}
      data-testid="adjustment-panel"
      className={`bg-gray-950/95 border border-gray-800 p-3.5 sm:p-4 backdrop-blur-md max-w-[calc(100vw-2rem)] sm:max-w-sm w-full flex flex-col space-y-3.5 sm:space-y-4 shadow-scrim-lg text-foreground ${className}`}
    >
      {/* Header with Title and Reset Action */}
      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <h3 className="hud-label text-xs tracking-hud-wide text-gray-100 font-bold uppercase">
          {title}
        </h3>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleReset}
            data-testid="reset-adjustments-btn"
            title="Reset to filter defaults"
            disabled={isApplying}
            className="hud-label text-[10px] sm:text-xs tracking-hud uppercase text-gray-400 hover:text-gray-100 px-2.5 py-1.5 bg-gray-900 border border-gray-800 hover:border-gray-700 active:bg-gray-800 transition-fade-120 cursor-pointer disabled:opacity-50"
          >
            RESET
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              data-testid="close-adjustments-btn"
              aria-label="Close adjustment panel"
              disabled={isApplying}
              className="hud-label text-sm text-gray-400 hover:text-gray-100 px-2 py-1 hover:bg-gray-800 transition-fade-120 cursor-pointer disabled:opacity-50"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Sliders Container */}
      <div
        className="flex flex-col space-y-3.5 max-h-[42dvh] sm:max-h-[58vh] overflow-y-auto pr-1 no-scrollbar touch-pan-y"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {/* Intensity Mix */}
        <Slider
          id="adj-intensity"
          label="FILTER INTENSITY"
          value={currentValues.intensity}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('intensity', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Exposure */}
        <Slider
          id="adj-exposure"
          label="EXPOSURE"
          value={currentValues.exposure}
          min={-1.0}
          max={1.0}
          step={0.05}
          unit=" EV"
          displayValue={
            currentValues.exposure > 0
              ? `+${currentValues.exposure.toFixed(2)} EV`
              : `${currentValues.exposure.toFixed(2)} EV`
          }
          onChange={(val) => scheduleUpdate('exposure', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Contrast */}
        <Slider
          id="adj-contrast"
          label="CONTRAST"
          value={currentValues.contrast}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('contrast', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Highlights */}
        <Slider
          id="adj-highlights"
          label="HIGHLIGHTS"
          value={currentValues.highlights}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('highlights', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Shadows */}
        <Slider
          id="adj-shadows"
          label="SHADOWS"
          value={currentValues.shadows}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('shadows', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Blacks */}
        <Slider
          id="adj-blacks"
          label="BLACKS TRIM"
          value={currentValues.blacks}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('blacks', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Whites */}
        <Slider
          id="adj-whites"
          label="WHITES TRIM"
          value={currentValues.whites}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('whites', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Grain */}
        <Slider
          id="adj-grain"
          label="GRAIN AMOUNT"
          value={currentValues.grain}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('grain', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Vignette */}
        <Slider
          id="adj-vignette"
          label="VIGNETTE"
          value={currentValues.vignette}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('vignette', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />

        {/* Sharpness */}
        <Slider
          id="adj-sharpness"
          label="SHARPNESS"
          value={currentValues.sharpness}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('sharpness', val)}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        />
      </div>

      {/* Optional Confirm / Cancel Action Buttons */}
      {(onConfirm || onCancel) && (
        <div className="flex items-center justify-end space-x-2 pt-2 border-t border-gray-800">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              data-testid="cancel-adjustments-btn"
              disabled={isApplying}
              className="hud-label text-xs tracking-hud uppercase text-gray-300 hover:text-white px-3 py-1.5 bg-gray-900 border border-gray-800 hover:border-gray-700 active:bg-gray-800 transition-fade-120 cursor-pointer disabled:opacity-50"
            >
              CANCEL
            </button>
          )}
          {onConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              data-testid="confirm-adjustments-btn"
              disabled={isApplying}
              className="hud-label text-xs tracking-hud uppercase font-bold text-gray-950 bg-gray-100 hover:bg-white px-3.5 py-1.5 border border-gray-100 transition-fade-120 cursor-pointer disabled:opacity-50"
            >
              {isApplying ? 'APPLYING…' : 'CONFIRM'}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
