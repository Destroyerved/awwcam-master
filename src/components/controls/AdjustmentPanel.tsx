import { useRef, useEffect, type FC } from 'react';
import { Slider } from '../common/Slider';
import { useFilterStore } from '../../stores/filterStore';
import { AdjustmentValues } from '../../types/filter';

interface AdjustmentPanelProps {
  onClose?: () => void;
  className?: string;
}

export const AdjustmentPanel: FC<AdjustmentPanelProps> = ({
  onClose,
  className = '',
}) => {
  const { adjustmentOverrides, setAdjustmentOverride, resetAdjustments } = useFilterStore();

  // Throttled update via requestAnimationFrame
  const pendingUpdatesRef = useRef<Partial<AdjustmentValues>>({});
  const rafIdRef = useRef<number | null>(null);

  const scheduleUpdate = (key: keyof AdjustmentValues, value: number) => {
    pendingUpdatesRef.current[key] = value;

    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(() => {
        Object.entries(pendingUpdatesRef.current).forEach(([k, v]) => {
          if (v !== undefined) {
            setAdjustmentOverride(k as keyof AdjustmentValues, v);
          }
        });
        pendingUpdatesRef.current = {};
        rafIdRef.current = null;
      });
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
      aria-label="Tone & Filter Adjustments"
      data-testid="adjustment-panel"
      className={`bg-gray-950/92 border border-gray-800 p-4 backdrop-blur-md max-w-sm w-full flex flex-col space-y-4 shadow-scrim-lg text-foreground ${className}`}
    >
      {/* Header with Title and Reset Action */}
      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <h3 className="hud-label text-xs tracking-hud-wide text-gray-100 font-bold uppercase">
          TONAL ADJUSTMENTS
        </h3>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={resetAdjustments}
            data-testid="reset-adjustments-btn"
            title="Reset to filter defaults"
            className="hud-label text-[10px] tracking-hud uppercase text-gray-400 hover:text-gray-100 px-2 py-1 bg-gray-900 border border-gray-800 hover:border-gray-700 active:bg-gray-800 transition-fade-120 cursor-pointer"
          >
            RESET
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              data-testid="close-adjustments-btn"
              aria-label="Close adjustment panel"
              className="hud-label text-xs text-gray-400 hover:text-gray-100 px-1.5 py-0.5 hover:bg-gray-800 transition-fade-120 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Sliders Container */}
      <div
        className="flex flex-col space-y-3.5 max-h-[55vh] overflow-y-auto pr-1 no-scrollbar"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {/* Intensity Mix */}
        <Slider
          id="adj-intensity"
          label="FILTER INTENSITY"
          value={adjustmentOverrides.intensity}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('intensity', val)}
        />

        {/* Exposure */}
        <Slider
          id="adj-exposure"
          label="EXPOSURE"
          value={adjustmentOverrides.exposure}
          min={-1.0}
          max={1.0}
          step={0.05}
          unit=" EV"
          displayValue={
            adjustmentOverrides.exposure > 0
              ? `+${adjustmentOverrides.exposure.toFixed(2)} EV`
              : `${adjustmentOverrides.exposure.toFixed(2)} EV`
          }
          onChange={(val) => scheduleUpdate('exposure', val)}
        />

        {/* Contrast */}
        <Slider
          id="adj-contrast"
          label="CONTRAST"
          value={adjustmentOverrides.contrast}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('contrast', val)}
        />

        {/* Highlights */}
        <Slider
          id="adj-highlights"
          label="HIGHLIGHTS"
          value={adjustmentOverrides.highlights}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('highlights', val)}
        />

        {/* Shadows */}
        <Slider
          id="adj-shadows"
          label="SHADOWS"
          value={adjustmentOverrides.shadows}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('shadows', val)}
        />

        {/* Blacks */}
        <Slider
          id="adj-blacks"
          label="BLACKS TRIM"
          value={adjustmentOverrides.blacks}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('blacks', val)}
        />

        {/* Whites */}
        <Slider
          id="adj-whites"
          label="WHITES TRIM"
          value={adjustmentOverrides.whites}
          min={-50}
          max={50}
          step={1}
          onChange={(val) => scheduleUpdate('whites', val)}
        />

        {/* Grain */}
        <Slider
          id="adj-grain"
          label="GRAIN AMOUNT"
          value={adjustmentOverrides.grain}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('grain', val)}
        />

        {/* Vignette */}
        <Slider
          id="adj-vignette"
          label="VIGNETTE"
          value={adjustmentOverrides.vignette}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('vignette', val)}
        />

        {/* Sharpness */}
        <Slider
          id="adj-sharpness"
          label="SHARPNESS"
          value={adjustmentOverrides.sharpness}
          min={0}
          max={100}
          step={1}
          unit="%"
          onChange={(val) => scheduleUpdate('sharpness', val)}
        />
      </div>
    </section>
  );
};
