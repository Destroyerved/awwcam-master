import { useRef, useEffect, useCallback, useMemo, useState, type FC, type ChangeEvent } from 'react';
import { Slider } from '../common/Slider';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { AdjustmentValues, DEFAULT_ADJUSTMENT_VALUES, HslColor } from '../../types/filter';
import { getFilterById } from '../../filters/registry';
import {
  TINT_REGISTRY,
  PALETTE_REGISTRY,
  getTintById,
  getPaletteById,
  createCustomTintDefinition,
  createCustomPaletteDefinition,
  CustomTintValues,
  DEFAULT_CUSTOM_TINT,
  CustomPaletteValues,
  DEFAULT_CUSTOM_PALETTE,
  CUSTOM_TINT_ID,
  CUSTOM_PALETTE_ID,
  hslToHex,
} from '../../filters/tints';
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
   * Panel context: 'live' shooting or 'review' post-capture editing.
   * Grain control is post-capture only and hidden in 'live' context.
   */
  context?: 'live' | 'review';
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
  context = 'live',
  rendererPush,
}) => {
  const {
    adjustmentOverrides: storeValues,
    activeFilterId,
    toneMode,
    setToneMode,
    activeTintId,
    activePaletteId,
    tintIntensity,
    paletteStrength,
    customTint,
    customPalette,
    setAdjustmentOverride,
    setActiveTintId,
    setActivePaletteId,
    setTintIntensity,
    setPaletteStrength,
    setCustomTint,
    setCustomPaletteChannel,
    setCustomPaletteChannelHex,
    resetAdjustments,
  } = useFilterStore();

  const {
    advancedAdjustmentsExpanded,
    toggleAdvancedAdjustmentsExpanded,
  } = useUIStore();

  const currentValues: AdjustmentValues = {
    ...DEFAULT_ADJUSTMENT_VALUES,
    ...(propValues ?? storeValues),
  };

  const isPaletteMode = toneMode === 'palette';

  // Live adjustment buffer for direct-push mode
  const liveValuesRef = useRef<AdjustmentValues>({ ...currentValues });
  const liveCustomRef = useRef<CustomTintValues>({ ...customTint });
  const liveCustomPaletteRef = useRef<CustomPaletteValues>({ ...customPalette });
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      liveValuesRef.current = { ...currentValues };
      liveCustomRef.current = { ...customTint };
      liveCustomPaletteRef.current = { ...customPalette };
    }
  }, [currentValues, customTint, customPalette]);

  // Push current live values directly to the renderer (bypasses React)
  const pushToRenderer = useCallback(() => {
    if (!rendererPush) return;
    const activeFilter = getFilterById(activeFilterId);
    const activeTone = getTintById(activeTintId, liveCustomRef.current);
    const activePalette = getPaletteById(activePaletteId, liveCustomPaletteRef.current);
    const toneParams = applyAdjustments(
      activeFilter,
      liveValuesRef.current,
      activeTone,
      tintIntensity,
      activePalette,
      paletteStrength
    );
    rendererPush(toneParams, 0);
  }, [rendererPush, activeFilterId, activeTintId, activePaletteId, tintIntensity, paletteStrength]);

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
    liveValuesRef.current = { ...liveValuesRef.current, [key]: value };

    if (rendererPush && isDraggingRef.current) {
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          pushToRenderer();
          rafIdRef.current = null;
        });
      }
      return;
    }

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

  const scheduleCustomUpdate = useCallback(
    (key: keyof CustomTintValues, value: number) => {
      liveCustomRef.current = { ...liveCustomRef.current, [key]: value };

      if (rendererPush && isDraggingRef.current) {
        if (rafIdRef.current === null) {
          rafIdRef.current = requestAnimationFrame(() => {
            pushToRenderer();
            rafIdRef.current = null;
          });
        }
        return;
      }

      setCustomTint({ [key]: value });
    },
    [rendererPush, pushToRenderer, setCustomTint]
  );

  const schedulePaletteChannelUpdate = useCallback(
    (channel: 'shadow' | 'midtone' | 'highlight', values: Partial<HslColor>) => {
      liveCustomPaletteRef.current = {
        ...liveCustomPaletteRef.current,
        [channel]: {
          ...liveCustomPaletteRef.current[channel],
          ...values,
        },
      };

      if (rendererPush && isDraggingRef.current) {
        if (rafIdRef.current === null) {
          rafIdRef.current = requestAnimationFrame(() => {
            pushToRenderer();
            rafIdRef.current = null;
          });
        }
        return;
      }

      setCustomPaletteChannel(channel, values);
    },
    [rendererPush, pushToRenderer, setCustomPaletteChannel]
  );

  const handleDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const handleDragEnd = useCallback(() => {
    isDraggingRef.current = false;

    if (rendererPush) {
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

      setCustomTint(liveCustomRef.current);
      useFilterStore.getState().setCustomPalette(liveCustomPaletteRef.current);
    }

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
  }, [rendererPush, propOnChange, setAdjustmentOverride, setCustomTint, triggerUpdate]);

  const handleReset = () => {
    if (propOnReset) {
      propOnReset();
    } else {
      resetAdjustments();
      setTintIntensity(1.0);
      setPaletteStrength(1.0);
      setCustomTint({ ...DEFAULT_CUSTOM_TINT });
      useFilterStore.getState().setCustomPalette({ ...DEFAULT_CUSTOM_PALETTE });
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

  const customTintDefinition = useMemo(
    () => createCustomTintDefinition(customTint),
    [customTint]
  );

  const customPaletteDefinition = useMemo(
    () => createCustomPaletteDefinition(customPalette),
    [customPalette]
  );

  const allTints = useMemo(
    () => [...TINT_REGISTRY, customTintDefinition],
    [customTintDefinition]
  );

  const allPalettes = useMemo(
    () => [...PALETTE_REGISTRY, customPaletteDefinition],
    [customPaletteDefinition]
  );

  const isCustomTintActive = !isPaletteMode && (activeTintId === 'custom' || activeTintId === CUSTOM_TINT_ID);
  const isCustomPaletteActive = isPaletteMode && (activePaletteId === 'custom' || activePaletteId === CUSTOM_PALETTE_ID);

  const hasAdvancedModifications = Boolean(
    currentValues.contrast !== DEFAULT_ADJUSTMENT_VALUES.contrast ||
    currentValues.highlights !== DEFAULT_ADJUSTMENT_VALUES.highlights ||
    currentValues.shadows !== DEFAULT_ADJUSTMENT_VALUES.shadows ||
    currentValues.blacks !== DEFAULT_ADJUSTMENT_VALUES.blacks ||
    currentValues.whites !== DEFAULT_ADJUSTMENT_VALUES.whites ||
    (context === 'review' && currentValues.grain !== DEFAULT_ADJUSTMENT_VALUES.grain) ||
    currentValues.vignette !== DEFAULT_ADJUSTMENT_VALUES.vignette ||
    currentValues.sharpness !== DEFAULT_ADJUSTMENT_VALUES.sharpness ||
    (isCustomTintActive && (
      customTint.hue !== DEFAULT_CUSTOM_TINT.hue ||
      customTint.depth !== DEFAULT_CUSTOM_TINT.depth ||
      customTint.warmth !== DEFAULT_CUSTOM_TINT.warmth
    )) ||
    (isCustomPaletteActive && (
      customPalette.shadow.hue !== DEFAULT_CUSTOM_PALETTE.shadow.hue ||
      customPalette.shadow.saturation !== DEFAULT_CUSTOM_PALETTE.shadow.saturation ||
      customPalette.shadow.lightness !== DEFAULT_CUSTOM_PALETTE.shadow.lightness ||
      customPalette.midtone.hue !== DEFAULT_CUSTOM_PALETTE.midtone.hue ||
      customPalette.midtone.saturation !== DEFAULT_CUSTOM_PALETTE.midtone.saturation ||
      customPalette.midtone.lightness !== DEFAULT_CUSTOM_PALETTE.midtone.lightness ||
      customPalette.highlight.hue !== DEFAULT_CUSTOM_PALETTE.highlight.hue ||
      customPalette.highlight.saturation !== DEFAULT_CUSTOM_PALETTE.highlight.saturation ||
      customPalette.highlight.lightness !== DEFAULT_CUSTOM_PALETTE.highlight.lightness
    ))
  );

  // Hex input local state for smooth text editing
  const [shadowHexText, setShadowHexText] = useState(
    hslToHex(customPalette.shadow.hue, customPalette.shadow.saturation, customPalette.shadow.lightness)
  );
  const [midHexText, setMidHexText] = useState(
    hslToHex(customPalette.midtone.hue, customPalette.midtone.saturation, customPalette.midtone.lightness)
  );
  const [highlightHexText, setHighlightHexText] = useState(
    hslToHex(customPalette.highlight.hue, customPalette.highlight.saturation, customPalette.highlight.lightness)
  );

  useEffect(() => {
    setShadowHexText(hslToHex(customPalette.shadow.hue, customPalette.shadow.saturation, customPalette.shadow.lightness));
  }, [customPalette.shadow]);

  useEffect(() => {
    setMidHexText(hslToHex(customPalette.midtone.hue, customPalette.midtone.saturation, customPalette.midtone.lightness));
  }, [customPalette.midtone]);

  useEffect(() => {
    setHighlightHexText(hslToHex(customPalette.highlight.hue, customPalette.highlight.saturation, customPalette.highlight.lightness));
  }, [customPalette.highlight]);

  const handleHexChange = (channel: 'shadow' | 'midtone' | 'highlight', val: string) => {
    const formatted = val.startsWith('#') ? val : `#${val}`;
    if (channel === 'shadow') setShadowHexText(formatted);
    else if (channel === 'midtone') setMidHexText(formatted);
    else if (channel === 'highlight') setHighlightHexText(formatted);

    // Validate 6-digit hex format (#RRGGBB)
    if (/^#[0-9A-Fa-f]{6}$/.test(formatted)) {
      setCustomPaletteChannelHex(channel, formatted);
      pushToRenderer();
    }
  };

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
            title="Reset all adjustments, tones, and palettes to defaults"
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

      {/* Sliders Container with Two-Tier Visual Architecture */}
      <div
        className="flex flex-col space-y-3.5 max-h-[44dvh] sm:max-h-[60vh] overflow-y-auto pr-1 no-scrollbar touch-pan-y"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {/* ── TIER 1: BASIC CONTROLS (Always one tap away) ───────────────── */}
        <div className="space-y-3 pb-1" data-testid="basic-adjustments-section">
          {/* Tone / Palette Mode Selector */}
          <div className="space-y-2 pb-2.5 border-b border-gray-800/80">
            <div className="flex items-center justify-between">
              <span className="hud-label text-xs tracking-hud uppercase text-gray-300">
                {isPaletteMode ? 'COLOR PALETTE (3-WAY)' : 'DARKROOM TONE (DUOTONE)'}
              </span>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setToneMode('tint')}
                  data-testid="panel-mode-tint-btn"
                  className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    !isPaletteMode
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200 bg-gray-900 border border-gray-800'
                  }`}
                >
                  TONE
                </button>
                <button
                  type="button"
                  onClick={() => setToneMode('palette')}
                  data-testid="panel-mode-palette-btn"
                  className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase transition-fade-120 cursor-pointer ${
                    isPaletteMode
                      ? 'bg-gray-200 text-gray-950 font-bold'
                      : 'text-gray-400 hover:text-gray-200 bg-gray-900 border border-gray-800'
                  }`}
                >
                  PALETTE
                </button>
              </div>
            </div>

            {/* Chips Carousel */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar touch-pan-x">
              {(isPaletteMode ? allPalettes : allTints).map((item) => {
                const isSelected = item.id === (isPaletteMode ? activePaletteId : activeTintId);
                const shadowRgb = `rgb(${Math.round(item.shadowColor[0] * 255)}, ${Math.round(
                  item.shadowColor[1] * 255
                )}, ${Math.round(item.shadowColor[2] * 255)})`;
                const highlightRgb = `rgb(${Math.round(item.highlightColor[0] * 255)}, ${Math.round(
                  item.highlightColor[1] * 255
                )}, ${Math.round(item.highlightColor[2] * 255)})`;
                const midtoneRgb = item.midtoneColor
                  ? `rgb(${Math.round(item.midtoneColor[0] * 255)}, ${Math.round(
                      item.midtoneColor[1] * 255
                    )}, ${Math.round(item.midtoneColor[2] * 255)})`
                  : null;

                const gradientBg = midtoneRgb
                  ? `linear-gradient(135deg, ${shadowRgb} 0%, ${midtoneRgb} 50%, ${highlightRgb} 100%)`
                  : `linear-gradient(135deg, ${shadowRgb} 0%, ${highlightRgb} 100%)`;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isPaletteMode) {
                        setActivePaletteId(item.id);
                      } else {
                        setActiveTintId(item.id);
                      }
                    }}
                    data-testid={`tone-chip-${item.id}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-hud uppercase tracking-hud transition-fade-120 whitespace-nowrap cursor-pointer border ${
                      isSelected
                        ? 'bg-gray-800 text-white border-gray-400 font-semibold shadow-sm'
                        : 'bg-gray-950/70 text-gray-400 border-gray-800 hover:text-gray-200 hover:border-gray-700'
                    }`}
                    title={item.description || item.label}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-gray-600/60 inline-block flex-shrink-0"
                      style={{ background: gradientBg }}
                    />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Tint / Palette Intensity Slider */}
            <Slider
              id="adj-tint-intensity"
              label={isPaletteMode ? 'PALETTE INTENSITY' : 'TINT INTENSITY'}
              value={Math.round((isPaletteMode ? paletteStrength : tintIntensity) * 100)}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={(val) => {
                if (isPaletteMode) {
                  setPaletteStrength(val / 100);
                } else {
                  setTintIntensity(val / 100);
                }
              }}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            />
          </div>

          {/* Filter Intensity */}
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
        </div>

        {/* ── TIER 2: ADVANCED ADJUSTMENTS ACCORDION TOGGLE ──────────────── */}
        <div className="pt-1">
          <button
            type="button"
            onClick={toggleAdvancedAdjustmentsExpanded}
            data-testid="toggle-advanced-btn"
            aria-expanded={advancedAdjustmentsExpanded}
            aria-controls="advanced-adjustments-content"
            className="w-full flex items-center justify-between py-2 px-2.5 bg-gray-900/90 hover:bg-gray-900 border border-gray-800 hover:border-gray-700 transition-fade-120 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
          >
            <div className="flex items-center space-x-2">
              <span className="hud-label text-xs tracking-hud uppercase text-gray-200 font-bold">
                ADVANCED ADJUSTMENTS
              </span>
              {hasAdvancedModifications && (
                <span
                  data-testid="advanced-active-indicator"
                  className="w-1.5 h-1.5 rounded-full bg-accent inline-block"
                  title="Advanced parameters have been modified"
                />
              )}
            </div>
            <span className="text-gray-400 font-mono text-xs transition-transform duration-150">
              {advancedAdjustmentsExpanded ? '▲ HIDE' : '▼ ADJUST'}
            </span>
          </button>
        </div>

        {/* ── ADVANCED CONTROLS CONTAINER ───────────────────────────────── */}
        {advancedAdjustmentsExpanded && (
          <div
            id="advanced-adjustments-content"
            data-testid="advanced-adjustments-section"
            className="space-y-3.5 pt-1 animate-in fade-in duration-150"
          >
            {/* Custom 3-Way Palette Builder (When Custom Palette is active) */}
            {isCustomPaletteActive && (
              <div
                data-testid="custom-palette-controls"
                className="p-3 bg-gray-900/70 border border-gray-800 space-y-3.5 rounded-none"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-gray-800">
                  <span className="hud-label text-[10px] tracking-hud uppercase text-gray-200 font-bold">
                    CUSTOM 3-WAY COLOR PALETTE
                  </span>
                  <span className="font-mono text-[9px] text-gray-500">
                    LIFT / GAMMA / GAIN
                  </span>
                </div>

                {/* 1. SHADOWS PICKER */}
                <div className="space-y-2 p-2 bg-gray-950/60 border border-gray-800/80">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <span
                        className="w-3 h-3 rounded-full border border-gray-600 inline-block"
                        style={{
                          backgroundColor: hslToHex(
                            customPalette.shadow.hue,
                            customPalette.shadow.saturation,
                            customPalette.shadow.lightness
                          ),
                        }}
                      />
                      <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-semibold">
                        SHADOWS (LIFT)
                      </span>
                    </div>
                    <input
                      type="text"
                      value={shadowHexText}
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        handleHexChange('shadow', e.target.value)
                      }
                      data-testid="shadow-hex-input"
                      aria-label="Shadows Hex Color"
                      maxLength={7}
                      className="w-20 px-1.5 py-0.5 bg-gray-900 border border-gray-700 text-gray-200 font-mono text-[10px] uppercase text-center outline-none focus:border-accent"
                    />
                  </div>

                  <Slider
                    id="adj-shadow-hue"
                    label="SHADOW HUE"
                    value={customPalette.shadow.hue}
                    min={0}
                    max={360}
                    step={1}
                    unit="°"
                    displayValue={`${Math.round(customPalette.shadow.hue)}°`}
                    onChange={(val) => schedulePaletteChannelUpdate('shadow', { hue: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-shadow-sat"
                    label="SHADOW SATURATION"
                    value={customPalette.shadow.saturation}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.shadow.saturation)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('shadow', { saturation: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-shadow-light"
                    label="SHADOW LIGHTNESS"
                    value={customPalette.shadow.lightness}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.shadow.lightness)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('shadow', { lightness: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                </div>

                {/* 2. MIDTONES PICKER */}
                <div className="space-y-2 p-2 bg-gray-950/60 border border-gray-800/80">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <span
                        className="w-3 h-3 rounded-full border border-gray-600 inline-block"
                        style={{
                          backgroundColor: hslToHex(
                            customPalette.midtone.hue,
                            customPalette.midtone.saturation,
                            customPalette.midtone.lightness
                          ),
                        }}
                      />
                      <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-semibold">
                        MIDTONES (GAMMA)
                      </span>
                    </div>
                    <input
                      type="text"
                      value={midHexText}
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        handleHexChange('midtone', e.target.value)
                      }
                      data-testid="midtone-hex-input"
                      aria-label="Midtones Hex Color"
                      maxLength={7}
                      className="w-20 px-1.5 py-0.5 bg-gray-900 border border-gray-700 text-gray-200 font-mono text-[10px] uppercase text-center outline-none focus:border-accent"
                    />
                  </div>

                  <Slider
                    id="adj-mid-hue"
                    label="MIDTONE HUE"
                    value={customPalette.midtone.hue}
                    min={0}
                    max={360}
                    step={1}
                    unit="°"
                    displayValue={`${Math.round(customPalette.midtone.hue)}°`}
                    onChange={(val) => schedulePaletteChannelUpdate('midtone', { hue: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-mid-sat"
                    label="MIDTONE SATURATION"
                    value={customPalette.midtone.saturation}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.midtone.saturation)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('midtone', { saturation: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-mid-light"
                    label="MIDTONE LIGHTNESS"
                    value={customPalette.midtone.lightness}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.midtone.lightness)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('midtone', { lightness: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                </div>

                {/* 3. HIGHLIGHTS PICKER */}
                <div className="space-y-2 p-2 bg-gray-950/60 border border-gray-800/80">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-1.5">
                      <span
                        className="w-3 h-3 rounded-full border border-gray-600 inline-block"
                        style={{
                          backgroundColor: hslToHex(
                            customPalette.highlight.hue,
                            customPalette.highlight.saturation,
                            customPalette.highlight.lightness
                          ),
                        }}
                      />
                      <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-semibold">
                        HIGHLIGHTS (GAIN)
                      </span>
                    </div>
                    <input
                      type="text"
                      value={highlightHexText}
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        handleHexChange('highlight', e.target.value)
                      }
                      data-testid="highlight-hex-input"
                      aria-label="Highlights Hex Color"
                      maxLength={7}
                      className="w-20 px-1.5 py-0.5 bg-gray-900 border border-gray-700 text-gray-200 font-mono text-[10px] uppercase text-center outline-none focus:border-accent"
                    />
                  </div>

                  <Slider
                    id="adj-high-hue"
                    label="HIGHLIGHT HUE"
                    value={customPalette.highlight.hue}
                    min={0}
                    max={360}
                    step={1}
                    unit="°"
                    displayValue={`${Math.round(customPalette.highlight.hue)}°`}
                    onChange={(val) => schedulePaletteChannelUpdate('highlight', { hue: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-high-sat"
                    label="HIGHLIGHT SATURATION"
                    value={customPalette.highlight.saturation}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.highlight.saturation)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('highlight', { saturation: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                  <Slider
                    id="adj-high-light"
                    label="HIGHLIGHT LIGHTNESS"
                    value={customPalette.highlight.lightness}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round(customPalette.highlight.lightness)}%`}
                    onChange={(val) => schedulePaletteChannelUpdate('highlight', { lightness: val })}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                  />
                </div>
              </div>
            )}

            {/* Custom Tone Controls (When Custom Duotone Tint is active) */}
            {isCustomTintActive && (
              <div
                data-testid="custom-tone-controls"
                className="p-2.5 bg-gray-900/60 border border-gray-800 space-y-2.5 rounded-none"
              >
                <div className="flex items-center justify-between pb-1 border-b border-gray-800/80">
                  <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-semibold">
                    CUSTOM TONE COLOR & DEPTH
                  </span>
                  <span className="font-mono text-[9px] text-gray-500">
                    H:{Math.round(customTint.hue)}° D:{Math.round(customTint.depth)}% W:{Math.round(customTint.warmth)}%
                  </span>
                </div>

                {/* Custom Hue (0–360°) */}
                <Slider
                  id="adj-custom-hue"
                  label="HUE"
                  value={customTint.hue}
                  min={0}
                  max={360}
                  step={1}
                  unit="°"
                  displayValue={`${Math.round(customTint.hue)}°`}
                  onChange={(val) => scheduleCustomUpdate('hue', val)}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                />

                {/* Custom Depth (0–100%) */}
                <Slider
                  id="adj-custom-depth"
                  label="SHADOW DEPTH"
                  value={customTint.depth}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  displayValue={`${Math.round(customTint.depth)}%`}
                  onChange={(val) => scheduleCustomUpdate('depth', val)}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                />

                {/* Custom Warmth / Saturation (0–100%) */}
                <Slider
                  id="adj-custom-warmth"
                  label="WARMTH / SATURATION"
                  value={customTint.warmth}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  displayValue={`${Math.round(customTint.warmth)}%`}
                  onChange={(val) => scheduleCustomUpdate('warmth', val)}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                />
              </div>
            )}

            {/* Section: Tone Curve Fine-Tuning */}
            <div className="space-y-3 pt-1 border-t border-gray-900">
              <div className="hud-label text-[10px] tracking-hud uppercase text-gray-400 font-semibold px-0.5">
                TONE CURVE & DYNAMICS
              </div>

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
            </div>

            {/* Section: Film Texture & Optics */}
            <div className="space-y-3 pt-2 border-t border-gray-900">
              <div className="hud-label text-[10px] tracking-hud uppercase text-gray-400 font-semibold px-0.5">
                TEXTURE & OPTICS
              </div>

              {/* Grain (Review / Post-Capture Only) */}
              {context === 'review' && (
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
              )}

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
          </div>
        )}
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
