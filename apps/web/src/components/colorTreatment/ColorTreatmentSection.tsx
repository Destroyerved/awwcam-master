import { useState, useMemo, type FC } from 'react';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { ColorChooserModal } from './ColorChooserModal';
import { DynamicPaletteMatrix } from './DynamicPaletteMatrix';
import { hexToRgbNormalized } from '../../filters/colorTreatment/colorTreatmentMath';
import {
  generateColorRelationships,
  ColorRelationshipType,
} from '../../filters/colorTreatment/paletteGenerator';
import { DEFAULT_DUOTONE_SETTINGS } from '../../types/colorTreatment';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface ColorTreatmentSectionProps {
  className?: string;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

/**
 * Unlabeled visual color swatches generated from diverse hue, saturation, and brightness variations.
 * No named preset labels are exposed (per requirement 3).
 */
export const MONOCHROME_PALETTE_SWATCHES = [
  '#829CB8', // Classic steely slate blue (prompt example)
  '#4A6B82', // Deep slate
  '#0B1B33', // Deep Prussian blue
  '#2C4A6F', // Vintage cyanotype navy
  '#5B84B1', // Soft cornflower
  '#A4C2E0', // Pale sky blue
  '#C9DCEF', // Ice blue
  '#D97706', // Rich amber
  '#B45309', // Deep bronze
  '#885428', // Archival warm brown
  '#2B1B0E', // Raw umber
  '#E4D2A8', // Archival cream
  '#F59E0B', // Honey gold
  '#831843', // Deep ruby plum
  '#9D174D', // Rich magenta plum
  '#701A75', // Dark selenium violet
  '#221420', // Aubergine shadow
  '#E4D3E0', // Pale mauve
  '#064E3B', // Deep emerald
  '#047857', // Forest green
  '#15803D', // Muted sage green
  '#F2ECE0', // Platinum neutral
  '#D6DEE4', // Cool silver
  '#94A3B8', // Medium neutral gray
  '#64748B', // Charcoal steel
  '#10161C', // Deep obsidian
] as const;

export const ColorTreatmentSection: FC<ColorTreatmentSectionProps> = ({
  className = '',
  rendererPush,
}) => {
  const {
    activeColorTreatment,
    monochromeSettings,
    duotoneSettings,
    setActiveColorTreatment,
    setMonochromeColor,
    setMonochromeStrength,
    setMonochromeSettings,
    setDuotoneSettings,
    setDuotoneShadowColor,
    setDuotoneHighlightColor,
    setDuotoneMidpoint,
    setDuotoneStrength,
    swapDuotoneColors,
    resetMonochromeSettings,
    resetDuotoneSettings,
    addRecentColor,
  } = useColorTreatmentStore();

  const [isChooserOpen, setIsChooserOpen] = useState(false);
  const [activeDuotoneRole, setActiveDuotoneRole] = useState<'shadow' | 'highlight'>('shadow');
  const [relationshipFilter, setRelationshipFilter] = useState<'all' | ColorRelationshipType>('all');

  const selectedMonoHex = monochromeSettings.color.trim().toUpperCase();
  const hasSelectedMonoColor = selectedMonoHex.length > 0;
  const isMonochrome = activeColorTreatment === 'monochrome';
  const isDuotone = activeColorTreatment === 'duotone';

  // Dynamic photographic color relationships (Harmonies)
  const duotoneRelationships = useMemo(() => {
    const base =
      activeDuotoneRole === 'shadow'
        ? duotoneSettings.shadowColor
        : duotoneSettings.highlightColor;
    return generateColorRelationships(base || '#1A1829');
  }, [activeDuotoneRole, duotoneSettings.shadowColor, duotoneSettings.highlightColor]);

  const filteredRelationships = useMemo(() => {
    if (relationshipFilter === 'all') return duotoneRelationships;
    return duotoneRelationships.filter((p) => p.type === relationshipFilter);
  }, [duotoneRelationships, relationshipFilter]);

  const handleApplyRelationship = (shadowHex: string, highlightHex: string) => {
    setDuotoneShadowColor(shadowHex);
    setDuotoneHighlightColor(highlightHex);
    addRecentColor(shadowHex);
    addRecentColor(highlightHex);
    if (rendererPush) {
      rendererPush({
        colorTreatmentType: 2.0,
        duoShadowColor: hexToRgbNormalized(shadowHex),
        duoHighlightColor: hexToRgbNormalized(highlightHex),
      });
    }
  };

  // ── Color Chooser Handlers ───────────────────────────────────────────────
  const handleColorChange = (hex: string) => {
    if (activeColorTreatment === 'monochrome') {
      setMonochromeColor(hex);
      if (rendererPush) {
        rendererPush({
          colorTreatmentType: 1.0,
          monoHasTint: 1.0,
          monoColor: hexToRgbNormalized(hex),
        });
      }
    } else if (activeColorTreatment === 'duotone') {
      if (activeDuotoneRole === 'shadow') {
        setDuotoneShadowColor(hex);
        if (rendererPush) {
          rendererPush({
            colorTreatmentType: 2.0,
            duoShadowColor: hexToRgbNormalized(hex),
          });
        }
      } else {
        setDuotoneHighlightColor(hex);
        if (rendererPush) {
          rendererPush({
            colorTreatmentType: 2.0,
            duoHighlightColor: hexToRgbNormalized(hex),
          });
        }
      }
    }
  };

  // Swatch selection for Monochrome
  const handleSelectMonoSwatch = (hex: string) => {
    setMonochromeColor(hex);
    if (monochromeSettings.strength === 0) {
      setMonochromeStrength(1.0);
    }
    if (rendererPush) {
      rendererPush({
        colorTreatmentType: 1.0,
        monoHasTint: 1.0,
        monoColor: hexToRgbNormalized(hex),
      });
    }
  };

  // Swatch selection for Duotone
  const handleSelectDuotoneSwatch = (hex: string) => {
    if (activeDuotoneRole === 'shadow') {
      setDuotoneShadowColor(hex);
      if (rendererPush) {
        rendererPush({
          colorTreatmentType: 2.0,
          duoShadowColor: hexToRgbNormalized(hex),
        });
      }
    } else {
      setDuotoneHighlightColor(hex);
      if (rendererPush) {
        rendererPush({
          colorTreatmentType: 2.0,
          duoHighlightColor: hexToRgbNormalized(hex),
        });
      }
    }
  };

  // Swap Colors action
  const handleSwapColors = () => {
    swapDuotoneColors();
    if (rendererPush) {
      rendererPush({
        colorTreatmentType: 2.0,
        duoShadowColor: hexToRgbNormalized(duotoneSettings.highlightColor),
        duoHighlightColor: hexToRgbNormalized(duotoneSettings.shadowColor),
      });
    }
  };

  // Reset Duotone action
  const handleResetDuotone = () => {
    resetDuotoneSettings();
    if (rendererPush) {
      rendererPush({
        colorTreatmentType: 2.0,
        duoShadowColor: hexToRgbNormalized(DEFAULT_DUOTONE_SETTINGS.shadowColor),
        duoHighlightColor: hexToRgbNormalized(DEFAULT_DUOTONE_SETTINGS.highlightColor),
        duoStrength: DEFAULT_DUOTONE_SETTINGS.strength,
        duoMidpoint: DEFAULT_DUOTONE_SETTINGS.midpoint,
        duoContrast: DEFAULT_DUOTONE_SETTINGS.contrast,
        duoBlackPoint: DEFAULT_DUOTONE_SETTINGS.blackPoint,
        duoWhitePoint: DEFAULT_DUOTONE_SETTINGS.whitePoint,
      });
    }
  };

  const modalTitle =
    activeColorTreatment === 'monochrome'
      ? 'Choose monochrome tint'
      : activeDuotoneRole === 'shadow'
      ? 'Choose shadow color'
      : 'Choose highlight color';

  const modalInitialColor =
    activeColorTreatment === 'monochrome'
      ? selectedMonoHex || '#829CB8'
      : activeDuotoneRole === 'shadow'
      ? duotoneSettings.shadowColor
      : duotoneSettings.highlightColor;

  return (
    <div
      data-testid="color-treatment-section"
      className={`flex flex-col space-y-3 pt-3 border-t border-white/10 select-none text-foreground ${className}`}
    >
      {/* ── SECTION HEADER & MODE SWITCHER ── */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-gray-400 font-bold">
            Color treatment
          </span>
          {isMonochrome && (
            <button
              type="button"
              data-testid="monochrome-reset-btn"
              onClick={resetMonochromeSettings}
              className="text-[13px] text-neutral-400 hover:text-white transition-colors cursor-pointer underline underline-offset-2"
            >
              Reset color
            </button>
          )}
          {isDuotone && (
            <button
              type="button"
              data-testid="duotone-reset-btn"
              onClick={handleResetDuotone}
              className="text-[13px] text-neutral-400 hover:text-white transition-colors cursor-pointer underline underline-offset-2"
            >
              Reset duotone
            </button>
          )}
        </div>

        {/* Treatment Mode Segmented Buttons: OFF | MONOCHROME | DUOTONE */}
        <div
          role="group"
          aria-label="Color Treatment Options"
          className="grid grid-cols-3 gap-1 p-0.5 bg-black/60 border border-white/10 rounded-lg"
        >
          <button
            type="button"
            data-testid="treatment-mode-none"
            aria-pressed={activeColorTreatment === 'none'}
            onClick={() => setActiveColorTreatment('none')}
            className={`py-1 text-[13px] rounded-xs transition-colors cursor-pointer text-center font-bold ${
 activeColorTreatment === 'none'
 ? 'bg-white/20 text-white border border-white/20 shadow-xs'
 : 'text-neutral-400 hover:text-white hover:bg-white/5 border border-transparent'
 }`}
          >
            Off
          </button>
          <button
            type="button"
            data-testid="treatment-mode-monochrome"
            aria-pressed={isMonochrome}
            onClick={() => setActiveColorTreatment('monochrome')}
            className={`py-1 text-[13px] rounded-xs transition-colors cursor-pointer text-center font-bold ${
 isMonochrome
 ? 'bg-white/20 text-white border border-white/20 shadow-xs'
 : 'text-neutral-400 hover:text-white hover:bg-white/5 border border-transparent'
 }`}
          >
            Monochrome
          </button>
          <button
            type="button"
            data-testid="treatment-mode-duotone"
            aria-pressed={isDuotone}
            onClick={() => setActiveColorTreatment('duotone')}
            className={`py-1 text-[13px] rounded-xs transition-colors cursor-pointer text-center font-bold ${
 isDuotone
 ? 'bg-white/20 text-white border border-white/20 shadow-xs'
 : 'text-neutral-400 hover:text-white hover:bg-white/5 border border-transparent'
 }`}
          >
            Duotone
          </button>
        </div>
      </div>

      {/* ── MONOCHROME TREATMENT CONTROLS ── */}
      {isMonochrome && (
        <div data-testid="monochrome-controls-container" className="space-y-3 pt-1">
          {/* 1. Selected Color Large Swatch */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px] text-neutral-400">
              <span>Selected color</span>
              <span data-testid="selected-color-label" className="text-white font-bold tabular-nums">
                {hasSelectedMonoColor ? selectedMonoHex : 'Neutral grayscale'}
              </span>
            </div>

            <button
              type="button"
              data-testid="selected-color-swatch-large"
              aria-label={hasSelectedMonoColor ? `Selected color: ${selectedMonoHex}` : 'Neutral grayscale'}
              onClick={() => setIsChooserOpen(true)}
              className="w-full h-11 rounded-lg border border-white/25 flex items-center justify-between px-3 cursor-pointer hover:border-white/50 transition-all shadow-inner group relative overflow-hidden"
              style={{
                backgroundColor: hasSelectedMonoColor ? selectedMonoHex : '#404040',
              }}
            >
              <div className="z-10 flex items-center gap-2">
                <span className="text-[13px] font-bold px-1.5 py-0.5 rounded bg-black/60 text-white border border-white/20">
                  {hasSelectedMonoColor ? selectedMonoHex : 'Neutral'}
                </span>
              </div>
              <span className="z-10 text-[13px] text-white/80 group-hover:text-white font-bold bg-black/40 px-1.5 py-0.5 rounded">
                Tap to edit ✎
              </span>
            </button>
          </div>

          {/* 2. Visual Palette (Dynamic Spectrum Matrix) */}
          <div className="space-y-1">
            <span className="text-[13px] text-neutral-400 font-semibold">
              Palette
            </span>
            <DynamicPaletteMatrix
              mode="monochrome"
              selectedHex={selectedMonoHex}
              onSelectColor={handleSelectMonoSwatch}
              onSelectNeutral={() => setMonochromeColor('')}
              isNeutralSelected={!hasSelectedMonoColor}
            />
          </div>

          {/* 3. Explicit CHOOSE COLOR Button */}
          <button
            type="button"
            data-testid="monochrome-choose-color-btn"
            onClick={() => setIsChooserOpen(true)}
            className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 border border-white/20 hover:border-white/40 text-white text-[13px] rounded-lg transition-colors cursor-pointer text-center font-bold flex items-center justify-center gap-2"
          >
            <span>Choose color</span>
            <span className="w-2.5 h-2.5 rounded-full border border-white/40" style={{ backgroundColor: selectedMonoHex || '#808080' }} />
          </button>

          {/* 4. STRENGTH Slider */}
          <div className="space-y-1 pt-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Strength</span>
              <span data-testid="monochrome-strength-value" className="text-accent font-bold tabular-nums">
                {Math.round(monochromeSettings.strength * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="monochrome-strength-slider"
              data-testid="monochrome-strength-slider"
              min={0}
              max={100}
              step={1}
              value={Math.round(monochromeSettings.strength * 100)}
              aria-label="Monochrome tint strength"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const strength = val / 100.0;
                setMonochromeStrength(strength);
                if (rendererPush) {
                  rendererPush({ monoStrength: strength });
                }
              }}
            />
          </div>

          {/* 5. CONTRAST Slider */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Contrast</span>
              <span data-testid="monochrome-contrast-value" className="text-accent font-bold tabular-nums">
                {Math.round(monochromeSettings.contrast * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="monochrome-contrast-slider"
              data-testid="monochrome-contrast-slider"
              min={50}
              max={200}
              step={1}
              value={Math.round(monochromeSettings.contrast * 100)}
              aria-label="Monochrome contrast"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const contrast = val / 100.0;
                setMonochromeSettings({ contrast });
                if (rendererPush) {
                  rendererPush({ monoContrast: contrast });
                }
              }}
            />
          </div>
        </div>
      )}

      {/* ── DUOTONE TREATMENT CONTROLS ── */}
      {isDuotone && (
        <div data-testid="duotone-controls-container" className="space-y-3 pt-1">
          {/* 1. Independent Shadow & Highlight Color Swatches */}
          <div className="grid grid-cols-2 gap-2">
            {/* Shadow Color Swatch */}
            <div className="space-y-1">
              <span className="text-[13px] text-neutral-400 font-semibold">
                Shadow color
              </span>
              <button
                type="button"
                data-testid="duotone-shadow-swatch"
                aria-label={`Shadow color: ${duotoneSettings.shadowColor}`}
                onClick={() => {
                  setActiveDuotoneRole('shadow');
                  setIsChooserOpen(true);
                }}
                className={`w-full h-11 rounded-lg border p-2 flex flex-col justify-between cursor-pointer transition-all shadow-inner group relative overflow-hidden ${
 activeDuotoneRole === 'shadow'
 ? 'border-accent ring-2 ring-accent/50'
 : 'border-white/20 hover:border-white/50'
 }`}
                style={{ backgroundColor: duotoneSettings.shadowColor }}
              >
                <div className="z-10 flex items-center justify-between w-full">
                  <span className="text-[13px] font-bold px-1 py-0.5 rounded bg-black/60 text-white border border-white/20">
                    {duotoneSettings.shadowColor}
                  </span>
                  <span className="text-xs text-white/80 group-hover:text-white bg-black/40 px-1 py-0.5 rounded">
                    ✎
                  </span>
                </div>
              </button>
            </div>

            {/* Highlight Color Swatch */}
            <div className="space-y-1">
              <span className="text-[13px] text-neutral-400 font-semibold">
                Highlight color
              </span>
              <button
                type="button"
                data-testid="duotone-highlight-swatch"
                aria-label={`Highlight color: ${duotoneSettings.highlightColor}`}
                onClick={() => {
                  setActiveDuotoneRole('highlight');
                  setIsChooserOpen(true);
                }}
                className={`w-full h-11 rounded-lg border p-2 flex flex-col justify-between cursor-pointer transition-all shadow-inner group relative overflow-hidden ${
 activeDuotoneRole === 'highlight'
 ? 'border-accent ring-2 ring-accent/50'
 : 'border-white/20 hover:border-white/50'
 }`}
                style={{ backgroundColor: duotoneSettings.highlightColor }}
              >
                <div className="z-10 flex items-center justify-between w-full">
                  <span className="text-[13px] font-bold px-1 py-0.5 rounded bg-black/60 text-white border border-white/20">
                    {duotoneSettings.highlightColor}
                  </span>
                  <span className="text-xs text-white/80 group-hover:text-white bg-black/40 px-1 py-0.5 rounded">
                    ✎
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Action Row: SWAP COLORS & CHOOSE COLOR */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="duotone-swap-colors-btn"
              onClick={handleSwapColors}
              className="py-1.5 px-2 bg-neutral-900 hover:bg-neutral-800 border border-white/20 hover:border-white/40 text-white text-[13px] rounded-lg transition-colors cursor-pointer text-center font-bold flex items-center justify-center gap-1.5"
            >
              <span>⇄</span>
              <span>Swap colors</span>
            </button>
            <button
              type="button"
              data-testid="duotone-choose-color-btn"
              onClick={() => setIsChooserOpen(true)}
              className="py-1.5 px-2 bg-neutral-900 hover:bg-neutral-800 border border-white/20 hover:border-white/40 text-white text-[13px] rounded-lg transition-colors cursor-pointer text-center font-bold flex items-center justify-center gap-1.5"
            >
              <span>Choose color</span>
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/40"
                style={{
                  backgroundColor:
                    activeDuotoneRole === 'shadow'
                      ? duotoneSettings.shadowColor
                      : duotoneSettings.highlightColor,
                }}
              />
            </button>
          </div>

          {/* 3. COLOR RELATIONSHIPS (Visual Harmonies) */}
          <div data-testid="duotone-relationships-section" className="space-y-1.5 pt-1">
            <div className="flex justify-between items-center text-[13px] text-neutral-400 font-semibold">
              <span>Color relationships</span>
              <span className="text-xs text-neutral-500 font-normal">Visual harmonies</span>
            </div>

            {/* Relationship Category Filter Tabs */}
            <div
              data-testid="duotone-relationship-tabs"
              className="flex items-center gap-1 overflow-x-auto py-0.5 hide-scrollbar text-xs"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'complementary', label: 'Complementary' },
                  { id: 'analogous', label: 'Analogous' },
                  { id: 'triadic', label: 'Triadic' },
                  { id: 'split-complementary', label: 'Split comp' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`relationship-tab-${tab.id}`}
                  onClick={() => setRelationshipFilter(tab.id)}
                  className={`px-1.5 py-0.5 rounded-xs font-semibold cursor-pointer transition-colors shrink-0 border ${
 relationshipFilter === tab.id
 ? 'bg-white/20 text-accent border-accent'
 : 'text-neutral-400 hover:text-white bg-black/40 border-white/10'
 }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Visual Relationship Swatch Combinations */}
            <div
              data-testid="duotone-relationships-grid"
              className="flex items-center gap-2 overflow-x-auto p-1.5 bg-black/50 border border-white/10 rounded-lg hide-scrollbar"
            >
              {filteredRelationships.map((pair) => (
                <button
                  key={pair.id}
                  type="button"
                  data-testid={`duotone-relationship-pair-${pair.id}`}
                  aria-label={`${pair.type} combination: shadow ${pair.shadow}, highlight ${pair.highlight}`}
                  title={`${pair.shadow} & ${pair.highlight}`}
                  onClick={() => handleApplyRelationship(pair.shadow, pair.highlight)}
                  className="flex items-center rounded-xs overflow-hidden border border-white/20 hover:border-white/60 hover:scale-105 transition-all cursor-pointer shadow-xs shrink-0 group"
                >
                  <span
                    className="w-4 h-6 border-r border-black/40"
                    style={{ backgroundColor: pair.shadow }}
                  />
                  <span
                    className="w-4 h-6"
                    style={{ backgroundColor: pair.highlight }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* 4. Visual Palette (Dynamic Spectrum Matrix with Target Selector) */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px] text-neutral-400">
              <span className="font-semibold">Palette</span>
              <div className="flex items-center gap-1 text-[13px]">
                <span className="text-neutral-500">Target:</span>
                <button
                  type="button"
                  data-testid="duotone-target-shadow-btn"
                  onClick={() => setActiveDuotoneRole('shadow')}
                  className={`px-1.5 py-0.5 rounded-xs font-bold cursor-pointer transition-colors ${
 activeDuotoneRole === 'shadow'
 ? 'bg-white/20 text-accent border border-accent'
 : 'text-neutral-400 hover:text-white'
 }`}
                >
                  Shadow
                </button>
                <button
                  type="button"
                  data-testid="duotone-target-highlight-btn"
                  onClick={() => setActiveDuotoneRole('highlight')}
                  className={`px-1.5 py-0.5 rounded-xs font-bold cursor-pointer transition-colors ${
 activeDuotoneRole === 'highlight'
 ? 'bg-white/20 text-accent border border-accent'
 : 'text-neutral-400 hover:text-white'
 }`}
                >
                  Highlight
                </button>
              </div>
            </div>

            <DynamicPaletteMatrix
              mode="duotone"
              activeRole={activeDuotoneRole}
              selectedHex={
                activeDuotoneRole === 'shadow'
                  ? duotoneSettings.shadowColor
                  : duotoneSettings.highlightColor
              }
              onSelectColor={handleSelectDuotoneSwatch}
              onApplyDuotonePair={handleApplyRelationship}
            />
          </div>

          {/* 4. DUOTONE STRENGTH Slider: 0–100 */}
          <div className="space-y-1 pt-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Duotone strength</span>
              <span data-testid="duotone-strength-value" className="text-accent font-bold tabular-nums">
                {Math.round(duotoneSettings.strength * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="duotone-strength-slider"
              data-testid="duotone-strength-slider"
              min={0}
              max={100}
              step={1}
              value={Math.round(duotoneSettings.strength * 100)}
              aria-label="Duotone blend strength"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const strength = val / 100.0;
                setDuotoneStrength(strength);
                if (rendererPush) {
                  rendererPush({ duoStrength: strength });
                }
              }}
            />
          </div>

          {/* 5. MIDPOINT Slider: 0–100 */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Midpoint</span>
              <span data-testid="duotone-midpoint-value" className="text-accent font-bold tabular-nums">
                {Math.round(duotoneSettings.midpoint * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="duotone-midpoint-slider"
              data-testid="duotone-midpoint-slider"
              min={1}
              max={99}
              step={1}
              value={Math.round(duotoneSettings.midpoint * 100)}
              aria-label="Duotone tonal midpoint"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const midpoint = val / 100.0;
                setDuotoneMidpoint(midpoint);
                if (rendererPush) {
                  rendererPush({ duoMidpoint: midpoint });
                }
              }}
            />
          </div>

          {/* 6. CONTRAST Slider: 0–200 */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Contrast</span>
              <span data-testid="duotone-contrast-value" className="text-accent font-bold tabular-nums">
                {Math.round(duotoneSettings.contrast * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="duotone-contrast-slider"
              data-testid="duotone-contrast-slider"
              min={0}
              max={200}
              step={1}
              value={Math.round(duotoneSettings.contrast * 100)}
              aria-label="Duotone contrast"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const contrast = val / 100.0;
                setDuotoneSettings({ contrast });
                if (rendererPush) {
                  rendererPush({ duoContrast: contrast });
                }
              }}
            />
          </div>

          {/* 7. BLACK POINT Slider: 0–100 */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">Black point</span>
              <span data-testid="duotone-blackpoint-value" className="text-accent font-bold tabular-nums">
                {Math.round(duotoneSettings.blackPoint * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="duotone-blackpoint-slider"
              data-testid="duotone-blackpoint-slider"
              min={0}
              max={100}
              step={1}
              value={Math.round(duotoneSettings.blackPoint * 100)}
              aria-label="Duotone black point"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const blackPoint = val / 100.0;
                setDuotoneSettings({ blackPoint });
                if (rendererPush) {
                  rendererPush({ duoBlackPoint: blackPoint });
                }
              }}
            />
          </div>

          {/* 8. WHITE POINT Slider: 0–100 */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-[13px]">
              <span className="text-neutral-400">White point</span>
              <span data-testid="duotone-whitepoint-value" className="text-accent font-bold tabular-nums">
                {Math.round(duotoneSettings.whitePoint * 100)}%
              </span>
            </div>
            <input
              type="range"
              id="duotone-whitepoint-slider"
              data-testid="duotone-whitepoint-slider"
              min={0}
              max={100}
              step={1}
              value={Math.round(duotoneSettings.whitePoint * 100)}
              aria-label="Duotone white point"
              className="w-full cursor-pointer h-7"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                const whitePoint = val / 100.0;
                setDuotoneSettings({ whitePoint });
                if (rendererPush) {
                  rendererPush({ duoWhitePoint: whitePoint });
                }
              }}
            />
          </div>
        </div>
      )}

      {/* ── REUSABLE COLOR CHOOSER MODAL ── */}
      <ColorChooserModal
        isOpen={isChooserOpen}
        initialColor={modalInitialColor}
        onChange={handleColorChange}
        onClose={() => setIsChooserOpen(false)}
        title={modalTitle}
      />
    </div>
  );
};