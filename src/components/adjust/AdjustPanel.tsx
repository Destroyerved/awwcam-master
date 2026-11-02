import { useState, type FC, type ChangeEvent } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { FILTER_REGISTRY } from '../../filters/registry';
import {
  PALETTE_REGISTRY,
  CUSTOM_PALETTE_ID,
  createCustomPaletteDefinition,
} from '../../filters/tints';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export type AdjustTab = 'look' | 'palette' | 'tone';

export interface AdjustPanelProps {
  className?: string;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const AdjustPanel: FC<AdjustPanelProps> = ({
  className = '',
  rendererPush: _rendererPush,
}) => {
  const [activeTab, setActiveTab] = useState<AdjustTab>('look');

  const {
    activeFilterId,
    setActiveFilterId,
    activePaletteId,
    setActivePaletteId,
    paletteStrength,
    setPaletteStrength,
    customPalette,
    setCustomPaletteChannelHex,
    adjustmentOverrides,
    setAdjustment,
    resetAdjustments,
  } = useFilterStore();

  // Filter photographic presets for LOOK (Classic, Soft Mono, Noir, Silver, High Contrast, Faded, Deep Black)
  const lookPresets = FILTER_REGISTRY.filter((f) => f.id !== 'none' && f.id !== 'dither-1bit');

  const customPaletteDef = createCustomPaletteDefinition(customPalette);

  return (
    <div
      data-testid="adjust-panel"
      className={`flex flex-col h-full text-[#F5F5F0] select-none ${className}`}
    >
      <div data-testid="primary-image-controls" className="flex flex-col h-full">
        {/* ── INTERNAL NAVIGATION TABS: LOOK | PALETTE | TONE ── */}
        <div
          role="tablist"
          aria-label="Adjustment Sections"
          className="grid grid-cols-3 gap-1 p-1 bg-black/60 border border-white/10 rounded-lg shrink-0 mb-4"
        >
          <button
            type="button"
            role="tab"
            id="tab-adjust-look"
            aria-selected={activeTab === 'look'}
            data-testid="adjust-tab-look"
            onClick={() => setActiveTab('look')}
            className={`py-1.5 font-mono text-[10px] tracking-widest uppercase rounded transition-all cursor-pointer text-center ${
              activeTab === 'look'
                ? 'bg-white/15 text-white font-bold border border-white/20 shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <span data-testid="tab-look-btn">LOOK</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-adjust-palette"
            aria-selected={activeTab === 'palette'}
            data-testid="adjust-tab-palette"
            onClick={() => setActiveTab('palette')}
            className={`py-1.5 font-mono text-[10px] tracking-widest uppercase rounded transition-all cursor-pointer text-center ${
              activeTab === 'palette'
                ? 'bg-white/15 text-white font-bold border border-white/20 shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <span data-testid="tab-palette-btn">PALETTE</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-adjust-tone"
            aria-selected={activeTab === 'tone'}
            data-testid="adjust-tab-tone"
            onClick={() => setActiveTab('tone')}
            className={`py-1.5 font-mono text-[10px] tracking-widest uppercase rounded transition-all cursor-pointer text-center ${
              activeTab === 'tone'
                ? 'bg-white/15 text-white font-bold border border-white/20 shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <span data-testid="tab-tone-btn">TONE</span>
          </button>
        </div>

        {/* ── TAB CONTENT ── */}
        <div className="flex-1 overflow-y-auto space-y-4 hide-scrollbar">
          {/* ── 1. LOOK: PHOTOGRAPHIC PRESETS ── */}
          {activeTab === 'look' && (
            <div data-testid="adjust-look-section" className="space-y-3">
              <div data-testid="look-section-container" className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="font-mono text-[9px] text-gray-400 uppercase tracking-widest">
                  PHOTOGRAPHIC PRESETS
                </span>
                <span className="font-mono text-[9px] text-[#E8492A] uppercase font-bold">
                  {activeFilterId.toUpperCase()}
                </span>
              </div>

              <div className="space-y-1.5" role="radiogroup" aria-label="Look Presets">
                {lookPresets.map((preset) => {
                  const isSelected = activeFilterId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-testid={`look-preset-${preset.id}`}
                      onClick={() => setActiveFilterId(preset.id)}
                      className={`w-full p-2.5 flex items-center justify-between rounded border transition-all text-left cursor-pointer ${
                        isSelected
                          ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-sm text-white'
                          : 'bg-black/30 border-white/5 text-gray-300 hover:border-white/15 hover:bg-neutral-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Gradient Preview Swatch */}
                        <div
                          className="w-8 h-8 rounded shrink-0 border border-white/10 overflow-hidden flex items-center justify-center bg-black"
                          aria-hidden="true"
                        >
                          <div
                            className="w-full h-full"
                            style={{
                              background:
                                preset.id === 'noir'
                                  ? 'linear-gradient(135deg, #000 0%, #333 40%, #fff 100%)'
                                  : preset.id === 'silver'
                                  ? 'linear-gradient(135deg, #222 0%, #999 60%, #eee 100%)'
                                  : preset.id === 'soft-mono'
                                  ? 'linear-gradient(135deg, #222 0%, #666 50%, #aaa 100%)'
                                  : preset.id === 'high-contrast'
                                  ? 'linear-gradient(135deg, #000 45%, #fff 55%)'
                                  : preset.id === 'faded'
                                  ? 'linear-gradient(135deg, #2a2a2a 0%, #777 60%, #bbb 100%)'
                                  : preset.id === 'deep-black'
                                  ? 'linear-gradient(135deg, #000 0%, #111 60%, #fff 100%)'
                                  : 'linear-gradient(135deg, #111 0%, #777 50%, #eee 100%)',
                            }}
                          />
                        </div>

                        <div className="flex flex-col min-w-0">
                          <span
                            className={`font-mono text-xs tracking-wider uppercase font-bold truncate ${
                              isSelected ? 'text-white' : 'text-gray-200'
                            }`}
                          >
                            {preset.label}
                          </span>
                          <span className="font-mono text-[8.5px] text-gray-400 truncate">
                            {preset.id === 'classic'
                              ? 'Balanced tonal range & fine grain'
                              : preset.id === 'soft-mono'
                              ? 'Low contrast with airy midtones'
                              : preset.id === 'noir'
                              ? 'High contrast cinematic shadows'
                              : preset.id === 'silver'
                              ? 'Rich silvery highlights & gentle blacks'
                              : preset.id === 'high-contrast'
                              ? 'Aggressive dynamic punch'
                              : preset.id === 'faded'
                              ? 'Muted shadows with matte finish'
                              : preset.id === 'deep-black'
                              ? 'Stark black tones and punchy whites'
                              : 'Authentic monochrome emulation'}
                          </span>
                        </div>
                      </div>

                      {/* Active indicator dot */}
                      <div className="shrink-0 pl-2">
                        {isSelected ? (
                          <span
                            data-testid={`look-active-${preset.id}`}
                            className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A] block"
                          />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 block" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            </div>
          )}

          {/* ── 2. PALETTE: 3-ZONE GRADING PRESETS & CUSTOM ── */}
          {activeTab === 'palette' && (
            <div data-testid="adjust-palette-section" className="space-y-3">
              <div data-testid="palette-section-container" className="space-y-3">
              {/* Palette Strength Slider */}
              <div className="p-2.5 rounded bg-black/40 border border-white/5 space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider">
                  <span className="text-gray-400 font-semibold">PALETTE STRENGTH</span>
                  <span className="text-[#E8492A] tabular-nums font-bold">
                    {Math.round(paletteStrength * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="palette-strength-slider"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(paletteStrength * 100)}
                  onChange={(e) => setPaletteStrength(Number(e.target.value) / 100)}
                  className="w-full h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-[#E8492A]"
                />
              </div>

              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="font-mono text-[9px] text-gray-400 uppercase tracking-widest">
                  3-ZONE COLOR GRADING
                </span>
                <span className="font-mono text-[9px] text-[#E8492A] uppercase font-bold">
                  {activePaletteId.toUpperCase()}
                </span>
              </div>

              {/* Presets List */}
              <div className="space-y-1.5" role="radiogroup" aria-label="Palette Presets">
                {PALETTE_REGISTRY.map((palette) => {
                  const isSelected = activePaletteId === palette.id;
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      data-testid={`palette-preset-${palette.id}`}
                      onClick={() => setActivePaletteId(palette.id)}
                      className={`w-full p-2.5 flex items-center justify-between rounded border transition-all text-left cursor-pointer ${
                        isSelected
                          ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-sm text-white'
                          : 'bg-black/30 border-white/5 text-gray-300 hover:border-white/15 hover:bg-neutral-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* 3-zone color swatch */}
                        <div
                          className="w-8 h-8 rounded shrink-0 border border-white/10 overflow-hidden flex flex-col"
                          aria-hidden="true"
                        >
                          <div className="flex-1" style={{ backgroundColor: palette.highlightHex }} />
                          <div className="flex-1" style={{ backgroundColor: palette.midtoneHex }} />
                          <div className="flex-1" style={{ backgroundColor: palette.shadowHex }} />
                        </div>

                        <div className="flex flex-col min-w-0">
                          <span
                            className={`font-mono text-xs tracking-wider uppercase font-bold truncate ${
                              isSelected ? 'text-white' : 'text-gray-200'
                            }`}
                          >
                            {palette.label}
                          </span>
                          <span className="font-mono text-[8.5px] text-gray-400 truncate">
                            {palette.description || `${palette.shadowHex} / ${palette.midtoneHex} / ${palette.highlightHex}`}
                          </span>
                        </div>
                      </div>

                      {/* Active indicator dot */}
                      <div className="shrink-0 pl-2">
                        {isSelected ? (
                          <span
                            data-testid={`palette-active-${palette.id}`}
                            className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A] block"
                          />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 block" />
                        )}
                      </div>
                    </button>
                  );
                })}

                {/* Custom Palette Option */}
                <div
                  className={`rounded border transition-all ${
                    activePaletteId === CUSTOM_PALETTE_ID
                      ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-sm text-white'
                      : 'bg-black/30 border-white/5 text-gray-300 hover:border-white/15'
                  }`}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activePaletteId === CUSTOM_PALETTE_ID}
                    data-testid="palette-preset-custom-palette"
                    onClick={() => setActivePaletteId(CUSTOM_PALETTE_ID)}
                    className="w-full p-2.5 flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded shrink-0 border border-white/10 overflow-hidden flex flex-col"
                        aria-hidden="true"
                      >
                        <div className="flex-1" style={{ backgroundColor: customPaletteDef.highlightHex }} />
                        <div className="flex-1" style={{ backgroundColor: customPaletteDef.midtoneHex }} />
                        <div className="flex-1" style={{ backgroundColor: customPaletteDef.shadowHex }} />
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="font-mono text-xs tracking-wider uppercase font-bold text-white">
                          CUSTOM PALETTE
                        </span>
                        <span className="font-mono text-[8.5px] text-gray-400 truncate">
                          Custom 3-way color balance
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 pl-2">
                      {activePaletteId === CUSTOM_PALETTE_ID ? (
                        <span
                          data-testid="palette-active-custom-palette"
                          className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A] block"
                        />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 block" />
                      )}
                    </div>
                  </button>

                  {/* Custom Palette 3-zone color pickers */}
                  {activePaletteId === CUSTOM_PALETTE_ID && (
                    <div className="p-3 border-t border-white/10 grid grid-cols-3 gap-2 bg-black/40">
                      <div className="space-y-1">
                        <span className="font-mono text-[8px] text-gray-400 uppercase tracking-widest block">
                          SHADOW
                        </span>
                        <input
                          type="color"
                          data-testid="custom-palette-shadow"
                          value={customPaletteDef.shadowHex}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setCustomPaletteChannelHex('shadow', e.target.value)
                          }
                          className="w-full h-7 bg-transparent border border-white/10 rounded cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="font-mono text-[8px] text-gray-400 uppercase tracking-widest block">
                          MIDTONE
                        </span>
                        <input
                          type="color"
                          data-testid="custom-palette-midtone"
                          value={customPaletteDef.midtoneHex}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setCustomPaletteChannelHex('midtone', e.target.value)
                          }
                          className="w-full h-7 bg-transparent border border-white/10 rounded cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="font-mono text-[8px] text-gray-400 uppercase tracking-widest block">
                          HIGHLIGHT
                        </span>
                        <input
                          type="color"
                          data-testid="custom-palette-highlight"
                          value={customPaletteDef.highlightHex}
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setCustomPaletteChannelHex('highlight', e.target.value)
                          }
                          className="w-full h-7 bg-transparent border border-white/10 rounded cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            </div>
          )}

          {/* ── 3. TONE: 8 COMPACT INSTRUMENT SLIDERS ── */}
          {activeTab === 'tone' && (
            <div data-testid="adjust-tone-section" className="space-y-3.5">
              <div data-testid="tone-section-container" className="space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="font-mono text-[9px] text-gray-400 uppercase tracking-widest">
                  DARKROOM TONE CONTROLS
                </span>
                <button
                  type="button"
                  data-testid="reset-tone-btn"
                  onClick={resetAdjustments}
                  className="font-mono text-[9px] text-gray-400 hover:text-white uppercase tracking-widest border border-white/10 px-2 py-0.5 rounded hover:border-white/30 transition-colors cursor-pointer"
                >
                  RESET
                </button>
              </div>

              <div className="space-y-3">
                {/* 1. Exposure */}
                <CompactToneSlider
                  id="tone-slider-exposure"
                  label="EXPOSURE"
                  value={adjustmentOverrides.exposure ?? 0}
                  min={-1.0}
                  max={1.0}
                  step={0.05}
                  displayValue={`${(adjustmentOverrides.exposure ?? 0) > 0 ? '+' : ''}${(
                    adjustmentOverrides.exposure ?? 0
                  ).toFixed(2)} EV`}
                  onChange={(val) => setAdjustment('exposure', val)}
                />

                {/* 2. Contrast */}
                <CompactToneSlider
                  id="tone-slider-contrast"
                  label="CONTRAST"
                  value={adjustmentOverrides.contrast ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  displayValue={`${(adjustmentOverrides.contrast ?? 0) > 0 ? '+' : ''}${
                    adjustmentOverrides.contrast ?? 0
                  }`}
                  onChange={(val) => setAdjustment('contrast', val)}
                />

                {/* 3. Gamma */}
                <CompactToneSlider
                  id="tone-slider-gamma"
                  label="GAMMA"
                  value={adjustmentOverrides.gamma ?? 1.0}
                  min={0.5}
                  max={1.5}
                  step={0.02}
                  displayValue={(adjustmentOverrides.gamma ?? 1.0).toFixed(2)}
                  onChange={(val) => setAdjustment('gamma', val)}
                />

                {/* 4. Shadows */}
                <CompactToneSlider
                  id="tone-slider-shadows"
                  label="SHADOWS"
                  value={adjustmentOverrides.shadows ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  displayValue={`${(adjustmentOverrides.shadows ?? 0) > 0 ? '+' : ''}${
                    adjustmentOverrides.shadows ?? 0
                  }`}
                  onChange={(val) => setAdjustment('shadows', val)}
                />

                {/* 5. Highlights */}
                <CompactToneSlider
                  id="tone-slider-highlights"
                  label="HIGHLIGHTS"
                  value={adjustmentOverrides.highlights ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  displayValue={`${(adjustmentOverrides.highlights ?? 0) > 0 ? '+' : ''}${
                    adjustmentOverrides.highlights ?? 0
                  }`}
                  onChange={(val) => setAdjustment('highlights', val)}
                />

                {/* 6. Black Point */}
                <CompactToneSlider
                  id="tone-slider-blacks"
                  label="BLACK POINT"
                  value={adjustmentOverrides.blacks ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  displayValue={`${(adjustmentOverrides.blacks ?? 0) > 0 ? '+' : ''}${
                    adjustmentOverrides.blacks ?? 0
                  }`}
                  onChange={(val) => setAdjustment('blacks', val)}
                />

                {/* 7. White Point */}
                <CompactToneSlider
                  id="tone-slider-whites"
                  label="WHITE POINT"
                  value={adjustmentOverrides.whites ?? 0}
                  min={-50}
                  max={50}
                  step={1}
                  displayValue={`${(adjustmentOverrides.whites ?? 0) > 0 ? '+' : ''}${
                    adjustmentOverrides.whites ?? 0
                  }`}
                  onChange={(val) => setAdjustment('whites', val)}
                />

                {/* 8. Sharpness */}
                <CompactToneSlider
                  id="tone-slider-sharpness"
                  label="SHARPNESS"
                  value={adjustmentOverrides.sharpness ?? 0}
                  min={0}
                  max={100}
                  step={1}
                  displayValue={`${adjustmentOverrides.sharpness ?? 0}%`}
                  onChange={(val) => setAdjustment('sharpness', val)}
                />
              </div>
            </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};

interface CompactToneSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (value: number) => void;
}

const CompactToneSlider: FC<CompactToneSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}) => {
  return (
    <div className="w-full flex flex-col gap-1 py-1 font-mono text-[10px]">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-gray-300 font-bold uppercase tracking-wider text-[9.5px]">
          {label}
        </label>
        <span className="text-[#E8492A] font-bold tabular-nums text-[9.5px]">
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        id={id}
        data-testid={id}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-[#E8492A] outline-none"
      />
    </div>
  );
};
