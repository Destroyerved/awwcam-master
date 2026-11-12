import { useRef, type FC, type KeyboardEvent } from 'react';
import { FILTER_REGISTRY, FilterDefinition } from '../../filters/registry';
import { useFilterStore } from '../../stores/filterStore';
import { getFilterPreviewUrl } from './filterPreviewEngine';
import { ColorTreatmentSection } from '../colorTreatment/ColorTreatmentSection';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface FiltersPanelProps {
  className?: string;
  onFilterSelect?: (filter: FilterDefinition) => void;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

/**
 * Landscape photographic preview thumbnail rendering the actual Awwcam image-processing output.
 * Derived from the same canonical source scene.
 *
 * Dimensions: consistent small landscape format (72px x 48px / 64px x 44px).
 */
export const FilterThumbnailPreview: FC<{ filter: FilterDefinition; isSelected: boolean }> = ({
  filter,
  isSelected,
}) => {
  const previewUrl = getFilterPreviewUrl(filter.id);

  return (
    <div
      data-testid={`filter-preview-${filter.id}`}
      aria-hidden="true"
      className={`w-16 h-11 sm:w-18 sm:h-12 rounded-sm shrink-0 border overflow-hidden flex items-center justify-center transition-colors duration-150 bg-black ${
        isSelected
          ? 'border-[#E8492A] ring-1 ring-[#E8492A]/50'
          : 'border-white/10 group-hover:border-white/20'
      }`}
    >
      <img
        data-testid={`filter-preview-thumbnail-${filter.id}`}
        src={previewUrl}
        alt={`${filter.label} preview`}
        loading="lazy"
        className="w-full h-full object-cover select-none pointer-events-none"
      />
    </div>
  );
};

/**
 * Backward compatibility alias for FilterThumbnailPreview.
 */
export const FilterPreviewSwatch: FC<{ filterId: string; isSelected: boolean }> = ({
  filterId,
  isSelected,
}) => {
  const filter = FILTER_REGISTRY.find((f) => f.id === filterId) || FILTER_REGISTRY[1];
  return <FilterThumbnailPreview filter={filter} isSelected={isSelected} />;
};

export const FILTER_DESCRIPTIONS: Record<string, string> = {
  classic: 'Balanced tonal range & fine grain',
  'soft-mono': 'Low contrast with airy midtones',
  noir: 'High contrast cinematic shadows',
  silver: 'Rich silvery highlights & gentle blacks',
  'high-contrast': 'Aggressive dynamic punch',
  faded: 'Muted shadows with matte finish',
  'deep-black': 'Stark black tones and punchy whites',
};

/**
 * Dedicated Filters Panel Component.
 *
 * Populates supported photographic look presets from `FILTER_REGISTRY`:
 * - Classic
 * - Soft Mono
 * - Noir
 * - Silver
 * - High Contrast
 * - Faded
 * - Deep Black
 *
 * Features:
 * - Actual Awwcam image-processing output derived from the same canonical source image
 * - Small landscape thumbnails with consistent dimensions
 * - Restrained dark industrial HUD aesthetics (black/dark surfaces, subtle dividers, zero neon borders)
 * - Immediate live WebGL camera synchronization
 * - Subtle RESET action restoring default LOOK (Classic) without altering other camera systems
 * - Full keyboard navigation (ArrowUp, ArrowDown, Home, End, Enter, Space) and touch target support
 */
export const FiltersPanel: FC<FiltersPanelProps> = ({
  className = '',
  onFilterSelect,
  rendererPush,
}) => {
  const { activeFilterId, setActiveFilterId, resetLookPreset } = useFilterStore();
  const listRef = useRef<HTMLDivElement>(null);

  // Exclude 'none' (raw pass-through) and 'dither-1bit' (handled by dedicated Photo Mode)
  const presets = FILTER_REGISTRY.filter((f) => f.id !== 'none' && f.id !== 'dither-1bit');

  const handleSelect = (preset: FilterDefinition) => {
    // Preserve independent Tone adjustments when switching presets
    setActiveFilterId(preset.id, true);
    if (onFilterSelect) {
      onFilterSelect(preset);
    }
  };

  // Keyboard navigation within the radiogroup
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = presets.findIndex((p) => p.id === activeFilterId);

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = currentIndex < presets.length - 1 ? currentIndex + 1 : 0;
      handleSelect(presets[nextIndex]);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : presets.length - 1;
      handleSelect(presets[prevIndex]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      handleSelect(presets[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      handleSelect(presets[presets.length - 1]);
    }
  };

  const isDefaultLook = activeFilterId === 'classic' || activeFilterId === 'none';

  return (
    <div
      data-testid="filters-panel"
      className={`flex flex-col h-full text-[#F5F5F0] select-none ${className}`}
    >
      {/* ── SECTION HEADER WITH SUBTLE RESET ACTION ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] text-gray-400 uppercase tracking-widest">
            PHOTOGRAPHIC PRESETS
          </span>
          <span
            data-testid="filters-active-badge"
            className="font-mono text-[9px] text-[#E8492A] uppercase font-bold"
          >
            [{activeFilterId}]
          </span>
        </div>

        {/* Subtle RESET Action */}
        <button
          type="button"
          data-testid="filters-reset-btn"
          aria-label="Reset Look to Classic"
          disabled={isDefaultLook}
          onClick={resetLookPreset}
          className={`font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded transition-all ${
            isDefaultLook
              ? 'text-neutral-600 opacity-40 cursor-default pointer-events-none'
              : 'text-neutral-400 hover:text-white hover:bg-white/5 cursor-pointer underline underline-offset-2'
          }`}
        >
          RESET
        </button>
      </div>

      {/* ── VERTICAL LIST OF FILTER OPTIONS ── */}
      <div
        ref={listRef}
        data-testid="filters-list"
        role="radiogroup"
        aria-label="Photographic Filter Presets"
        onKeyDown={handleKeyDown}
        className="space-y-1.5 flex-1 overflow-y-auto hide-scrollbar focus:outline-none"
        tabIndex={0}
      >
        {presets.map((preset, index) => {
          const isSelected = activeFilterId === preset.id;
          const description = FILTER_DESCRIPTIONS[preset.id] || 'Authentic monochrome emulation';

          // Roving tabindex: selected item is focusable, or first item if none is selected
          const tabIndex =
            isSelected || (index === 0 && !presets.some((p) => p.id === activeFilterId))
              ? 0
              : -1;

          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={tabIndex}
              data-testid={`filter-item-${preset.id}`}
              onClick={() => handleSelect(preset)}
              className={`w-full p-2 flex items-center justify-between rounded-sm border transition-colors duration-100 text-left cursor-pointer group ${
                isSelected
                  ? 'bg-neutral-900/95 border-white/25 text-white'
                  : 'bg-black/40 border-white/5 text-gray-300 hover:border-white/15 hover:bg-neutral-900/40 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Small Landscape Photographic Preview */}
                <FilterThumbnailPreview filter={preset} isSelected={isSelected} />

                {/* Filter Name & Concise Description */}
                <div className="flex flex-col min-w-0">
                  <span
                    data-testid={`filter-name-${preset.id}`}
                    className={`font-mono text-xs tracking-wider uppercase font-bold truncate ${
                      isSelected ? 'text-white' : 'text-gray-300 group-hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </span>
                  <span
                    data-testid={`filter-description-${preset.id}`}
                    className="font-mono text-[8.5px] text-gray-400 truncate leading-tight mt-0.5"
                  >
                    {description}
                  </span>
                </div>
              </div>

              {/* Restrained Selected Indicator */}
              <div className="shrink-0 pl-2 flex items-center">
                {isSelected ? (
                  <span
                    data-testid={`filter-selected-${preset.id}`}
                    className="w-1.5 h-1.5 rounded-full bg-[#E8492A] block"
                    aria-label="Selected"
                  />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 block group-hover:bg-neutral-700" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── COLOR TREATMENT SECTION ── */}
      <ColorTreatmentSection rendererPush={rendererPush} />
    </div>
  );
};
