import { type FC } from 'react';
import { useTextureStore } from '../../stores/textureStore';
import { GRAIN_PRESETS } from '../../textures/grainPresets';
import { GrainCharacter, GrainDistribution } from '../../types/texture';

export interface TexturePanelProps {
  onClose?: () => void;
  className?: string;
}

export const TexturePanel: FC<TexturePanelProps> = ({ onClose, className = '' }) => {
  const { grainSettings, setPreset, updateGrainSettings, resetTexture } = useTextureStore();

  const activePreset = GRAIN_PRESETS.find((p) => p.id === grainSettings.presetId);

  return (
    <div
      data-testid="review-texture-panel"
      className={`bg-black/90 border border-white/15 rounded-xl p-3.5 sm:p-4 text-[#F5F5F0] font-mono text-xs shadow-2xl backdrop-blur-2xl space-y-4 select-none max-w-sm sm:max-w-md w-full max-h-[80vh] overflow-y-auto ${className}`}
    >
      {/* ── HEADER ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <div>
          <span className="text-[11px] font-bold text-amber-300 tracking-wider uppercase block">
            TEXTURE & FILM GRAIN
          </span>
          <span className="text-[8px] text-gray-400 uppercase tracking-widest">
            {activePreset ? activePreset.name : 'CUSTOM'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetTexture}
            data-testid="texture-reset-btn"
            className="text-[9px] text-gray-400 hover:text-amber-300 underline tracking-wider cursor-pointer uppercase py-1 px-1.5"
          >
            RESET TEXTURE
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              data-testid="texture-done-btn"
              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded text-[9px] font-bold tracking-wider uppercase cursor-pointer"
            >
              DONE
            </button>
          )}
        </div>
      </div>

      {/* ── GRAIN PRESETS ── */}
      <div className="space-y-1.5">
        <span className="text-[9px] uppercase tracking-wider text-gray-400 font-bold block">
          Grain Emulsion Presets
        </span>
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Select grain preset">
          {GRAIN_PRESETS.map((preset) => {
            const isSelected = grainSettings.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPreset(preset.id)}
                data-testid={`preset-${preset.id}`}
                aria-checked={isSelected}
                role="radio"
                className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer truncate ${
                  isSelected
                    ? 'border-amber-400 bg-amber-500/15 text-white font-bold shadow-sm'
                    : 'border-white/10 hover:border-white/25 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white'
                }`}
              >
                <span className="text-[9px] block leading-tight truncate">{preset.name}</span>
              </button>
            );
          })}
        </div>
        {activePreset && (
          <p className="text-[8px] text-gray-400 pt-0.5 leading-relaxed">
            {activePreset.description}
          </p>
        )}
      </div>

      {/* ── 6 DENSITY CONTROLS ── */}
      <div className="space-y-3 pt-1 border-t border-white/10">
        <span className="text-[9px] uppercase tracking-wider text-amber-300 font-bold block">
          Grain Density & Characteristics
        </span>

        {/* 1. GRAIN DENSITY */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Grain Density</span>
            <span className="text-amber-300 font-bold">{grainSettings.density}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.density}
            onChange={(e) => updateGrainSettings({ density: Number(e.target.value) })}
            data-testid="texture-density-slider"
            aria-label="Grain Density"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>

        {/* 2. GRAIN SIZE */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Grain Size</span>
            <span className="text-amber-300 font-bold">{grainSettings.size}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.size}
            onChange={(e) => updateGrainSettings({ size: Number(e.target.value) })}
            data-testid="texture-size-slider"
            aria-label="Grain Size"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>

        {/* 3. GRAIN INTENSITY */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Grain Intensity</span>
            <span className="text-amber-300 font-bold">{grainSettings.intensity}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.intensity}
            onChange={(e) => updateGrainSettings({ intensity: Number(e.target.value) })}
            data-testid="texture-intensity-slider"
            aria-label="Grain Intensity"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>

        {/* 4. GRAIN IRREGULARITY */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Grain Irregularity</span>
            <span className="text-amber-300 font-bold">{grainSettings.irregularity}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.irregularity}
            onChange={(e) => updateGrainSettings({ irregularity: Number(e.target.value) })}
            data-testid="texture-irregularity-slider"
            aria-label="Grain Irregularity"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>

        {/* 5. SHADOW BIAS */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Shadow Bias</span>
            <span className="text-amber-300 font-bold">{grainSettings.shadowBias}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.shadowBias}
            onChange={(e) => updateGrainSettings({ shadowBias: Number(e.target.value) })}
            data-testid="texture-shadow-bias-slider"
            aria-label="Shadow Bias"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>

        {/* 6. HIGHLIGHT REDUCTION */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-gray-300">Highlight Reduction</span>
            <span className="text-amber-300 font-bold">{grainSettings.highlightReduction}</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={grainSettings.highlightReduction}
            onChange={(e) => updateGrainSettings({ highlightReduction: Number(e.target.value) })}
            data-testid="texture-highlight-reduction-slider"
            aria-label="Highlight Reduction"
            className="w-full accent-amber-400 cursor-pointer h-1.5 bg-neutral-700 rounded-lg"
          />
        </div>
      </div>

      {/* ── GRAIN CHARACTER ── */}
      <div className="space-y-1.5 pt-1 border-t border-white/10">
        <span className="text-[9px] uppercase tracking-wider text-gray-400 font-bold block">
          Grain Character
        </span>
        <div className="grid grid-cols-3 gap-2">
          {(['monochrome', 'chromatic', 'mixed'] as GrainCharacter[]).map((char) => (
            <button
              key={char}
              type="button"
              onClick={() => updateGrainSettings({ character: char })}
              data-testid={`texture-char-${char}`}
              className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer ${
                grainSettings.character === char
                  ? 'border-amber-400 bg-amber-500/15 text-white font-bold'
                  : 'border-white/10 hover:border-white/20 bg-white/5 text-gray-400'
              }`}
            >
              <span className="text-[9px] uppercase tracking-wider block">
                {char === 'monochrome' ? 'MONO' : char.toUpperCase()}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── DISTRIBUTION ── */}
      <div className="space-y-1.5 pt-1 border-t border-white/10">
        <span className="text-[9px] uppercase tracking-wider text-gray-400 font-bold block">
          Statistical Distribution
        </span>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
          {(
            [
              'uniform',
              'shadow_weighted',
              'highlight_weighted',
              'fine_clustered',
              'organic_clustered',
            ] as GrainDistribution[]
          ).map((dist) => (
            <button
              key={dist}
              type="button"
              onClick={() => updateGrainSettings({ distribution: dist })}
              data-testid={`texture-dist-${dist}`}
              className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer truncate ${
                grainSettings.distribution === dist
                  ? 'border-amber-400 bg-amber-500/15 text-white font-bold'
                  : 'border-white/10 hover:border-white/20 bg-white/5 text-gray-400'
              }`}
            >
              <span className="text-[8px] uppercase tracking-tighter block truncate">
                {dist.replace('_', ' ')}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── ARCHITECTURAL DISTINCTION FOOTNOTE ── */}
      <div className="p-2.5 rounded-lg bg-neutral-900 border border-white/10 text-[8px] text-gray-400 leading-relaxed">
        <span className="font-bold text-amber-300 uppercase tracking-wide block mb-0.5">
          Film Grain vs Sensor Noise:
        </span>
        Film grain simulates chemical silver halide crystal emulsion and operates independently from Digicam sensor noise without clipping.
      </div>
    </div>
  );
};
