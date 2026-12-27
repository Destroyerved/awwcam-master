import { useEffect, useRef, useState, type FC, type KeyboardEvent } from 'react';
import { FILTER_REGISTRY, FilterDefinition } from '../../filters/registry';
import { useFilterStore } from '../../stores/filterStore';
import { getFilterPreviewUrl, loadPreviewScene } from './filterPreviewEngine';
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
      className={`w-16 h-11 sm:w-18 sm:h-12 rounded-xl shrink-0 overflow-hidden flex items-center justify-center transition-colors duration-150 bg-black ${
 isSelected
 ? 'ring-2 ring-accent' : ''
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
  none: 'Keep the colors of your look',
  classic: 'Clean and balanced',
  'soft-mono': 'Gentle grays for faces',
  noir: 'Dark and dramatic',
  silver: 'Shiny silver tones',
  'high-contrast': 'Hard black, hard white',
  faded: 'Washed out, like an old print',
  'deep-black': 'Inky blacks, bright whites',
};

/** Black and white filters on top of the look, then the color treatments. */
export const FiltersPanel: FC<FiltersPanelProps> = ({
  className = '',
  onFilterSelect,
  rendererPush,
}) => {
  const { activeFilterId, setActiveFilterId } = useFilterStore();
  const listRef = useRef<HTMLDivElement>(null);
  const [, showPicture] = useState(false);
  useEffect(() => {
    let mounted = true;
    void loadPreviewScene().then(() => mounted && showPicture(true));
    return () => {
      mounted = false;
    };
  }, []);

  // 1-bit has its own place among the effects
  const presets = FILTER_REGISTRY.filter((f) => f.id !== 'dither-1bit');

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

  return (
    <div
      data-testid="filters-panel"
      className={`select-none text-foreground ${className}`}
    >
      {/* ── VERTICAL LIST OF FILTER OPTIONS ── */}
      <div
        ref={listRef}
        data-testid="filters-list"
        role="radiogroup"
        aria-label="Photographic Filter Presets"
        onKeyDown={handleKeyDown}
        className="space-y-1 focus:outline-none"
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
              className={`w-full p-2 flex items-center justify-between rounded-2xl transition-colors duration-100 text-left cursor-pointer group outline-none focus-visible:ring-2 focus-visible:ring-accent ${
 isSelected ? 'bg-gray-800 text-white' : 'text-gray-300 hover:bg-gray-800/50 hover:text-white'
 }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Small Landscape Photographic Preview */}
                <FilterThumbnailPreview filter={preset} isSelected={isSelected} />

                {/* Filter Name & Concise Description */}
                <div className="flex flex-col min-w-0">
                  <span
                    data-testid={`filter-name-${preset.id}`}
                    className={`text-sm font-bold truncate ${
 isSelected ? 'text-white' : 'text-gray-300 group-hover:text-white'
 }`}
                  >
                    {preset.id === 'none' ? 'No filter' : preset.label}
                  </span>
                  <span
                    data-testid={`filter-description-${preset.id}`}
                    className="text-[13px] text-gray-400 truncate leading-tight mt-0.5"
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
                    className="w-1.5 h-1.5 rounded-full bg-accent block"
                    aria-label="Selected"
                  />
                ) : null}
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
