import { useState, useRef, useCallback, type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES } from '../../types/filter';
import { getFilterById } from '../../filters/registry';
import { getTintById, getPaletteById } from '../../filters/tints';
import { applyAdjustments } from '../../filters/applyAdjustments';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';
import { TintStrip } from './TintStrip';

export type ToneParamKey =
  | 'exposure'
  | 'contrast'
  | 'shadows'
  | 'highlights'
  | 'blacks'
  | 'whites'
  | 'sharpness'
  | 'vignette'
  | 'presets';

export interface ToneParamConfig {
  key: ToneParamKey;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
}

export const TONE_PARAMS: readonly ToneParamConfig[] = [
  { key: 'exposure', label: 'EXPOSURE', shortLabel: 'EXP', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'contrast', label: 'CONTRAST', shortLabel: 'CONTRAST', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'shadows', label: 'SHADOWS', shortLabel: 'SHADOWS', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'highlights', label: 'HIGHLIGHTS', shortLabel: 'HIGH', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'blacks', label: 'BLACK POINT', shortLabel: 'BLACKS', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'whites', label: 'WHITE POINT', shortLabel: 'WHITES', min: -100, max: 100, step: 1, defaultVal: 0 },
  { key: 'sharpness', label: 'SHARPNESS', shortLabel: 'SHARP', min: 0, max: 100, step: 1, defaultVal: 0 },
  { key: 'vignette', label: 'VIGNETTE', shortLabel: 'VIGNETTE', min: 0, max: 100, step: 1, defaultVal: 0 },
  { key: 'presets', label: 'TONE PRESETS', shortLabel: 'PRESETS', min: 0, max: 0, step: 0, defaultVal: 0 },
];

export interface ToneControlStripProps {
  className?: string;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const ToneControlStrip: FC<ToneControlStripProps> = ({
  className = '',
  rendererPush,
}) => {
  const {
    adjustmentOverrides,
    setAdjustmentOverride,
    resetAdjustments,
    activeFilterId,
    toneMode,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
  } = useFilterStore();

  const [activeParam, setActiveParam] = useState<ToneParamKey>('exposure');
  const isDraggingRef = useRef(false);
  const liveValuesRef = useRef<AdjustmentValues>({ ...adjustmentOverrides });

  const paramConfig = TONE_PARAMS.find((p) => p.key === activeParam) ?? TONE_PARAMS[0];
  const isPresetTab = activeParam === 'presets';

  const currentValue =
    !isPresetTab && activeParam in adjustmentOverrides
      ? (adjustmentOverrides[activeParam as keyof AdjustmentValues] ?? paramConfig.defaultVal)
      : paramConfig.defaultVal;

  const isCurrentParamModified = !isPresetTab && currentValue !== paramConfig.defaultVal;

  // Real-time direct WebGL shader push
  const pushShaderUpdate = useCallback(
    (updates: Partial<AdjustmentValues>) => {
      if (!rendererPush) return;
      const combined: AdjustmentValues = {
        ...DEFAULT_ADJUSTMENT_VALUES,
        ...adjustmentOverrides,
        ...updates,
      };
      liveValuesRef.current = combined;

      const baseFilter = getFilterById(activeFilterId);
      const isPalette = toneMode === 'palette';
      const tintDef = isPalette
        ? getPaletteById(activePaletteId, customPalette)
        : getTintById(activeTintId, customTint);

      const params = applyAdjustments(
        baseFilter,
        combined,
        tintDef,
        tintIntensity,
        isPalette ? (tintDef as any) : null,
        paletteStrength
      );

      rendererPush(params, 0);
    },
    [
      rendererPush,
      adjustmentOverrides,
      activeFilterId,
      toneMode,
      activePaletteId,
      customPalette,
      activeTintId,
      customTint,
      tintIntensity,
      paletteStrength,
    ]
  );

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isPresetTab) return;
    const num = Number(e.target.value);
    isDraggingRef.current = true;
    pushShaderUpdate({ [activeParam]: num });
  };

  const handleSliderPointerUp = (e: React.PointerEvent<HTMLInputElement>) => {
    if (isPresetTab) return;
    const num = Number((e.target as HTMLInputElement).value);
    isDraggingRef.current = false;
    setAdjustmentOverride(activeParam as keyof AdjustmentValues, num);
  };

  const handleResetCurrentParam = () => {
    if (isPresetTab) return;
    setAdjustmentOverride(activeParam as keyof AdjustmentValues, paramConfig.defaultVal);
    pushShaderUpdate({ [activeParam]: paramConfig.defaultVal });
  };

  const handleResetAll = () => {
    resetAdjustments();
    if (rendererPush) {
      const baseFilter = getFilterById(activeFilterId);
      const isPalette = toneMode === 'palette';
      const tintDef = isPalette
        ? getPaletteById(activePaletteId, customPalette)
        : getTintById(activeTintId, customTint);
      const params = applyAdjustments(
        baseFilter,
        DEFAULT_ADJUSTMENT_VALUES,
        tintDef,
        tintIntensity,
        isPalette ? (tintDef as any) : null,
        paletteStrength
      );
      rendererPush(params, 0);
    }
  };

  return (
    <div
      data-testid="tone-control-strip"
      className={`w-full flex flex-col items-center select-none ${className}`}
    >
      {/* 1. Horizontal Parameter Selector Chips */}
      <div
        className="w-full max-w-lg flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar space-x-1 px-2 py-1 mb-1"
        data-testid="tone-params-nav"
      >
        {TONE_PARAMS.map((p) => {
          const isSelected = activeParam === p.key;
          const isModified =
            p.key !== 'presets' &&
            adjustmentOverrides[p.key as keyof AdjustmentValues] !== 0 &&
            adjustmentOverrides[p.key as keyof AdjustmentValues] !== undefined;

          return (
            <button
              key={p.key}
              type="button"
              onClick={() => setActiveParam(p.key)}
              data-testid={`tone-param-${p.key}`}
              data-active={isSelected}
              className={`px-2 py-1 min-h-[32px] text-[9px] sm:text-[10px] font-mono tracking-hud uppercase whitespace-nowrap border transition-fade-120 cursor-pointer outline-none ${
                isSelected
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold shadow-sm'
                  : isModified
                  ? 'bg-gray-950/85 text-accent border-gray-700 hover:border-gray-500'
                  : 'bg-gray-950/85 text-gray-400 border-gray-800 hover:text-gray-200 hover:border-gray-700'
              }`}
            >
              {p.shortLabel}
              {isModified && <span className="ml-1 text-[8px] text-accent">•</span>}
            </button>
          );
        })}

        {Object.values(adjustmentOverrides).some((v) => v !== 0 && v !== undefined) && (
          <button
            type="button"
            onClick={handleResetAll}
            data-testid="tone-reset-all-btn"
            title="Reset all tonal adjustments"
            className="px-2 py-1 min-h-[32px] text-[9px] sm:text-[10px] font-mono tracking-hud uppercase whitespace-nowrap border bg-gray-900 text-gray-400 hover:text-white border-gray-800 hover:border-gray-600 transition-fade-120 cursor-pointer outline-none"
          >
            RESET ALL
          </button>
        )}
      </div>

      {/* 2. Active Parameter Control Zone */}
      {isPresetTab ? (
        <div className="w-full" data-testid="tone-presets-wrapper">
          <TintStrip rendererPush={rendererPush} />
        </div>
      ) : (
        <div
          className="w-full max-w-md flex flex-col items-center bg-gray-950/85 backdrop-blur-md border border-gray-800 p-2 sm:p-2.5 shadow-scrim"
          data-testid="tone-slider-container"
        >
          {/* Header readout & reset */}
          <div className="w-full flex items-center justify-between text-[10px] font-mono tracking-hud mb-1.5 px-1">
            <span className="text-gray-300 font-bold uppercase">{paramConfig.label}</span>
            <div className="flex items-center space-x-2">
              <span
                className={`font-bold tabular-nums ${
                  currentValue !== 0 ? 'text-accent' : 'text-gray-400'
                }`}
                data-testid="tone-value-readout"
              >
                {currentValue > 0 ? `+${currentValue}` : currentValue}
              </span>
              {isCurrentParamModified && (
                <button
                  type="button"
                  onClick={handleResetCurrentParam}
                  data-testid="tone-param-reset-btn"
                  title={`Reset ${paramConfig.label}`}
                  className="px-1.5 py-0.5 text-[8px] text-gray-400 hover:text-white border border-gray-800 hover:border-gray-600 bg-gray-900 transition-fade-120 uppercase"
                >
                  RESET
                </button>
              )}
            </div>
          </div>

          {/* Precision Slider Bar */}
          <div className="w-full flex items-center space-x-2 px-1">
            <span className="text-[9px] font-mono text-gray-500 tabular-nums">
              {paramConfig.min}
            </span>
            <input
              type="range"
              min={paramConfig.min}
              max={paramConfig.max}
              step={paramConfig.step}
              defaultValue={currentValue}
              key={`${activeParam}_${currentValue}`}
              onChange={handleSliderChange}
              onPointerUp={handleSliderPointerUp}
              data-testid={`tone-slider-${activeParam}`}
              aria-label={`Adjust ${paramConfig.label}`}
              className="flex-1 h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-gray-200 outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
            />
            <span className="text-[9px] font-mono text-gray-500 tabular-nums">
              {paramConfig.max}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
