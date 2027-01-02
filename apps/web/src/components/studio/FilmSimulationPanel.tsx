import { useState, type FC } from 'react';
import { CameraPicker } from '../digicams/CameraPicker';
import { DigicamCollectionList } from '../digicams/DigicamCollectionList';
import { useFilterStore } from '../../stores/filterStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';
import { FILTER_REGISTRY } from '../../filters/registry';

export interface FilmSimulationPanelProps {
  onRecipeChanged?: () => void;
}

export const FilmSimulationPanel: FC<FilmSimulationPanelProps> = ({ onRecipeChanged }) => {
  const {
    activeFilterId,
    setActiveFilterId,
    adjustmentOverrides,
    setAdjustmentOverride,
    resetAdjustments,
  } = useFilterStore();
  const { activeDigicam, digicamSettings, setDigicamSetting } = useDigicamStore();
  const [shelf, setShelf] = useState<'looks' | 'cameras'>(activeDigicam.camera ? 'cameras' : 'looks');
  const { activeColorTreatment, setActiveColorTreatment } = useColorTreatmentStore();

  return (
    <div data-testid="studio-film-simulation-panel" className="space-y-4">
      {/* 1. Looks (26 in 8 categories, favorites, own ones) and the 30 old cameras */}
      <div className="space-y-3">
        <div role="tablist" aria-label="Looks or cameras" className="flex gap-1 rounded-full bg-black/40 p-1">
          {(['looks', 'cameras'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={shelf === id}
              data-testid={`studio-shelf-${id}`}
              onClick={() => setShelf(id)}
              className={`h-8 flex-1 cursor-pointer rounded-full text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
                shelf === id ? 'bg-blush text-ink' : 'text-gray-400 hover:text-white'
              }`}
            >
              {id === 'looks' ? 'Looks' : 'Cameras'}
            </button>
          ))}
        </div>
        {shelf === 'looks' ? <DigicamCollectionList compact forSavedPhoto /> : <CameraPicker forSavedPhoto />}
      </div>

      {/* 2. Exposure & Color Grading Sliders */}
      <div className="space-y-2.5 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-gray-300">
            Light
          </h4>
          <button
            type="button"
            onClick={() => {
              resetAdjustments();
              onRecipeChanged?.();
            }}
            className="text-xs text-gray-400 hover:text-white border border-white/10 px-1.5 py-0.5 cursor-pointer rounded-xl"
          >
            Reset
          </button>
        </div>

        {/* Look Overlay Selector */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 hide-scrollbar">
          {FILTER_REGISTRY.filter((f) => f.id !== 'dither-1bit').map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setActiveFilterId(f.id, true);
                onRecipeChanged?.();
              }}
              className={`px-2 py-0.5 text-[11px] border whitespace-nowrap cursor-pointer ${
 activeFilterId === f.id
 ? 'bg-white text-black border-white font-bold'
 : 'bg-black/40 text-gray-400 border-white/10 hover:text-white'
 } rounded-xl`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <StudioSlider
          label="Exposure"
          value={adjustmentOverrides.exposure}
          min={-1.0}
          max={1.0}
          step={0.05}
          display={`${adjustmentOverrides.exposure >= 0 ? '+' : ''}${adjustmentOverrides.exposure.toFixed(2)} EV`}
          onChange={(v) => {
            setAdjustmentOverride('exposure', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Contrast"
          value={adjustmentOverrides.contrast}
          min={-50}
          max={50}
          step={1}
          display={`${adjustmentOverrides.contrast >= 0 ? '+' : ''}${adjustmentOverrides.contrast}`}
          onChange={(v) => {
            setAdjustmentOverride('contrast', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Highlights"
          value={adjustmentOverrides.highlights}
          min={-50}
          max={50}
          step={1}
          display={`${adjustmentOverrides.highlights >= 0 ? '+' : ''}${adjustmentOverrides.highlights}`}
          onChange={(v) => {
            setAdjustmentOverride('highlights', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Shadows"
          value={adjustmentOverrides.shadows}
          min={-50}
          max={50}
          step={1}
          display={`${adjustmentOverrides.shadows >= 0 ? '+' : ''}${adjustmentOverrides.shadows}`}
          onChange={(v) => {
            setAdjustmentOverride('shadows', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Blacks"
          value={adjustmentOverrides.blacks}
          min={-50}
          max={50}
          step={1}
          display={`${adjustmentOverrides.blacks >= 0 ? '+' : ''}${adjustmentOverrides.blacks}`}
          onChange={(v) => {
            setAdjustmentOverride('blacks', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Whites"
          value={adjustmentOverrides.whites}
          min={-50}
          max={50}
          step={1}
          display={`${adjustmentOverrides.whites >= 0 ? '+' : ''}${adjustmentOverrides.whites}`}
          onChange={(v) => {
            setAdjustmentOverride('whites', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Film Bloom"
          value={digicamSettings.bloomStrength ?? 0}
          min={0}
          max={1}
          step={0.05}
          display={`${Math.round((digicamSettings.bloomStrength ?? 0) * 100)}%`}
          onChange={(v) => {
            setDigicamSetting('bloomStrength', v);
            onRecipeChanged?.();
          }}
        />
        <StudioSlider
          label="Vignette"
          value={adjustmentOverrides.vignette}
          min={0}
          max={100}
          step={1}
          display={`${adjustmentOverrides.vignette}%`}
          onChange={(v) => {
            setAdjustmentOverride('vignette', v);
            onRecipeChanged?.();
          }}
        />

        {/* Quick Color Treatment Switch */}
        <div className="pt-1 flex items-center justify-between gap-2 text-xs">
          <span className="text-gray-400">Color</span>
          <div className="flex items-center gap-1">
            {(['none', 'monochrome', 'duotone'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setActiveColorTreatment(t);
                  onRecipeChanged?.();
                }}
                className={`px-1.5 py-0.5 border cursor-pointer text-[11px] ${
 activeColorTreatment === t
 ? 'bg-accent-deep text-white border-accent-deep font-bold'
 : 'border-white/10 text-gray-400 hover:text-white'
 } rounded-xl`}
              >
                {{ none: 'Full', monochrome: 'None', duotone: 'Two tones' }[t]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

const StudioSlider: FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-gray-400">{label}</span>
      <span className="text-accent tabular-nums font-bold">{display}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      aria-label={label}
      className="w-full cursor-pointer h-7"
    />
  </div>
);
