import {
  useState,
  useRef,
  useMemo,
  type FC,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  DYNAMIC_COLOR_FAMILIES,
  DynamicColorFamily,
  findClosestFamily,
  parseAnyColor,
} from '../../filters/colorTreatment/paletteGenerator';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

export interface DynamicPaletteMatrixProps {
  mode: 'monochrome' | 'duotone';
  activeRole?: 'shadow' | 'highlight';
  selectedHex: string;
  onSelectColor: (hex: string) => void;
  onSelectNeutral?: () => void;
  isNeutralSelected?: boolean;
  className?: string;
}

export const DynamicPaletteMatrix: FC<DynamicPaletteMatrixProps> = ({
  mode,
  selectedHex,
  onSelectColor,
  onSelectNeutral,
  isNeutralSelected = false,
  className = '',
}) => {
  const recentColors = useColorTreatmentStore((s) => s.recentColors);
  const favoriteColors = useColorTreatmentStore((s) => s.favoriteColors);
  const addRecentColor = useColorTreatmentStore((s) => s.addRecentColor);
  const removeRecentColor = useColorTreatmentStore((s) => s.removeRecentColor);
  const clearRecentColors = useColorTreatmentStore((s) => s.clearRecentColors);
  const toggleFavoriteColor = useColorTreatmentStore((s) => s.toggleFavoriteColor);
  const removeFavoriteColor = useColorTreatmentStore((s) => s.removeFavoriteColor);

  // Active family selection: 'all' or a specific family id (e.g. 'blue', 'amber', 'cool-neutrals')
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directInputVal, setDirectInputVal] = useState<string>('');
  const [directInputError, setDirectInputError] = useState<boolean>(false);

  const spectrumBarRef = useRef<HTMLDivElement>(null);
  const isDraggingSpectrumRef = useRef<boolean>(false);

  const cleanSelected = (selectedHex || '').toUpperCase().trim();
  const isFavCurrent = cleanSelected ? favoriteColors.includes(cleanSelected) : false;

  // Active family object or null when 'all'
  const activeFamily = useMemo<DynamicColorFamily | null>(() => {
    if (selectedFamilyId === 'all') return null;
    return DYNAMIC_COLOR_FAMILIES.find((f) => f.id === selectedFamilyId) || null;
  }, [selectedFamilyId]);

  // Swatches to display based on family filter or search query
  const displayedFamilies = useMemo<DynamicColorFamily[]>(() => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const parsed = parseAnyColor(q);
      if (parsed) {
        const closest = findClosestFamily(parsed.hex);
        return [closest];
      }
      return DYNAMIC_COLOR_FAMILIES.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.id.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q) ||
          f.swatches.some((s) => s.hex.toLowerCase().includes(q) || s.toneKey.includes(q))
      );
    }
    if (selectedFamilyId === 'all') {
      return [...DYNAMIC_COLOR_FAMILIES];
    }
    const found = DYNAMIC_COLOR_FAMILIES.find((f) => f.id === selectedFamilyId);
    return found ? [found] : [...DYNAMIC_COLOR_FAMILIES];
  }, [selectedFamilyId, searchQuery]);

  // ── Color Selection Handler ──────────────────────────────────────────────
  const handleColorClick = (hex: string) => {
    onSelectColor(hex);
    addRecentColor(hex);
    setDirectInputVal('');
    setDirectInputError(false);
  };

  // ── Direct Input Handlers (HEX, RGB, HSL) ────────────────────────────────
  const handleDirectInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDirectInputVal(val);

    if (!val.trim()) {
      setDirectInputError(false);
      return;
    }

    const parsed = parseAnyColor(val);
    if (parsed) {
      setDirectInputError(false);
      onSelectColor(parsed.hex);
      addRecentColor(parsed.hex);
    } else {
      // Don't flag error immediately during early typing (e.g. typing '#', 'ff')
      if (val.length >= 3 && !val.startsWith('#')) {
        setDirectInputError(true);
      } else if (val.startsWith('#') && val.length > 7) {
        setDirectInputError(true);
      } else {
        setDirectInputError(false);
      }
    }
  };

  const handleDirectInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const parsed = parseAnyColor(directInputVal);
      if (parsed) {
        onSelectColor(parsed.hex);
        addRecentColor(parsed.hex);
        setDirectInputVal('');
        setDirectInputError(false);
      } else {
        setDirectInputError(true);
      }
    }
  };

  // ── Horizontal Hue Spectrum Drag & Click ─────────────────────────────────
  const handleSpectrumInteraction = (clientX: number) => {
    if (!spectrumBarRef.current) return;
    const rect = spectrumBarRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.x));
    const ratio = x / rect.width;

    // Spectrum has 28 spectral hues + 10 neutrals across 0..1 ratio
    const index = Math.min(
      DYNAMIC_COLOR_FAMILIES.length - 1,
      Math.floor(ratio * DYNAMIC_COLOR_FAMILIES.length)
    );
    const targetFam = DYNAMIC_COLOR_FAMILIES[index];
    if (targetFam) {
      setSelectedFamilyId(targetFam.id);
      setSearchQuery('');
    }
  };

  const onSpectrumPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingSpectrumRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    handleSpectrumInteraction(e.clientX);
  };

  const onSpectrumPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isDraggingSpectrumRef.current) {
      handleSpectrumInteraction(e.clientX);
    }
  };

  const onSpectrumPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    isDraggingSpectrumRef.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignored
    }
  };

  // Test ID prefixes according to mode
  const testIdPrefix = mode === 'monochrome' ? 'palette-swatch-' : 'duotone-palette-swatch-';
  const gridTestId = mode === 'monochrome' ? 'monochrome-palette-grid' : 'duotone-palette-grid';

  return (
    <div
      data-testid="dynamic-palette-matrix"
      className={`flex flex-col space-y-2 text-[#F5F5F0] font-mono select-none ${className}`}
    >
      {/* ── 1. DIRECT SEARCH & INPUT ROW (Requirement 5) ── */}
      <div className="flex items-center gap-1.5 pt-0.5">
        <div
          className={`flex-1 flex items-center bg-black/80 border rounded-xs px-2 py-1 transition-colors ${
            directInputError
              ? 'border-red-500/80'
              : 'border-white/15 focus-within:border-white/40'
          }`}
        >
          <span className="text-neutral-500 text-[10px] mr-1.5 uppercase font-bold">IN:</span>
          <input
            type="text"
            data-testid="palette-direct-input"
            aria-label="Direct color input (HEX, RGB, HSL)"
            placeholder="HEX #FF5733, RGB, HSL..."
            value={directInputVal}
            onChange={handleDirectInputChange}
            onKeyDown={handleDirectInputKeyDown}
            className="w-full bg-transparent text-white font-mono text-[10px] uppercase tracking-wider focus:outline-none placeholder:text-neutral-600"
          />
          {cleanSelected && (
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0 ml-1 shadow-xs"
              style={{ backgroundColor: cleanSelected }}
              title={`Current: ${cleanSelected}`}
            />
          )}
        </div>

        {/* Favorite toggle for currently selected color */}
        {cleanSelected && (
          <button
            type="button"
            data-testid="palette-favorite-toggle-btn"
            aria-label={isFavCurrent ? 'Remove current color from favorites' : 'Add current color to favorites'}
            title={isFavCurrent ? 'Remove from favorites' : 'Add to favorites'}
            onClick={() => toggleFavoriteColor(cleanSelected)}
            className={`w-7 h-7 flex items-center justify-center rounded-xs border transition-colors cursor-pointer shrink-0 ${
              isFavCurrent
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-400 hover:bg-amber-500/30'
                : 'bg-black/60 border-white/15 text-neutral-400 hover:text-amber-300 hover:border-white/30'
            }`}
          >
            <span className="text-xs">{isFavCurrent ? '★' : '☆'}</span>
          </button>
        )}
      </div>

      {/* ── 2. HORIZONTAL HUE SPECTRUM (Requirement 4) ── */}
      <div className="space-y-1">
        <div
          ref={spectrumBarRef}
          role="slider"
          tabIndex={0}
          aria-label="Horizontal hue spectrum navigator"
          aria-valuemin={0}
          aria-valuemax={DYNAMIC_COLOR_FAMILIES.length - 1}
          aria-valuenow={
            activeFamily
              ? DYNAMIC_COLOR_FAMILIES.findIndex((f) => f.id === activeFamily.id)
              : 0
          }
          data-testid="palette-hue-spectrum-bar"
          onPointerDown={onSpectrumPointerDown}
          onPointerMove={onSpectrumPointerMove}
          onPointerUp={onSpectrumPointerUp}
          className="w-full h-3 rounded-xs border border-white/20 relative cursor-pointer touch-none overflow-hidden"
          style={{
            background:
              'linear-gradient(to right, #e11d48 0%, #ea580c 8%, #d97706 16%, #ca8a04 24%, #65a30d 32%, #16a34a 40%, #0d9488 48%, #0284c7 56%, #2563eb 64%, #7c3aed 72%, #c026d3 80%, #db2777 88%, #d6d3d1 94%, #78716c 100%)',
          }}
        >
          {/* Active Family Indicator Marker on Spectrum */}
          {activeFamily && (
            <div
              className="w-2 h-full bg-white border border-black/80 shadow-xs absolute pointer-events-none -translate-x-1/2"
              style={{
                left: `${
                  ((DYNAMIC_COLOR_FAMILIES.findIndex((f) => f.id === activeFamily.id) + 0.5) /
                    DYNAMIC_COLOR_FAMILIES.length) *
                  100
                }%`,
              }}
            />
          )}
        </div>

        {/* ── Scrollable Color Family Pills ── */}
        <div
          data-testid="palette-family-selector"
          className="flex items-center gap-1 overflow-x-auto py-0.5 hide-scrollbar text-[8.5px] uppercase tracking-wider"
        >
          <button
            type="button"
            data-testid="family-tab-all"
            onClick={() => {
              setSelectedFamilyId('all');
              setSearchQuery('');
            }}
            className={`px-2 py-0.5 rounded-xs font-bold transition-colors cursor-pointer shrink-0 border ${
              selectedFamilyId === 'all' && !searchQuery
                ? 'bg-white/25 text-white border-white/40 shadow-xs'
                : 'text-neutral-400 hover:text-white bg-black/40 border-white/10'
            }`}
          >
            ALL
          </button>
          {DYNAMIC_COLOR_FAMILIES.map((fam) => {
            const isSelected = selectedFamilyId === fam.id && !searchQuery;
            const repHex = fam.swatches[Math.floor(fam.swatches.length / 2)]?.hex || '#808080';
            return (
              <button
                key={fam.id}
                type="button"
                data-testid={`family-tab-${fam.id}`}
                onClick={() => {
                  setSelectedFamilyId(fam.id);
                  setSearchQuery('');
                }}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                  isSelected
                    ? 'bg-white/20 text-white border-white/40'
                    : 'text-neutral-400 hover:text-white bg-black/40 border-white/10'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: repHex }}
                />
                <span>{fam.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 3. VISUAL PALETTE MATRIX (Requirements 2, 4, 10) ── */}
      <div
        data-testid={gridTestId}
        className="grid grid-cols-6 sm:grid-cols-7 gap-1.5 p-2 bg-black/60 border border-white/10 rounded-sm max-h-44 overflow-y-auto hide-scrollbar touch-pan-y"
      >
        {/* Neutral Grayscale Clear Chip (for Monochrome mode) */}
        {mode === 'monochrome' && onSelectNeutral && (
          <button
            type="button"
            data-testid="palette-swatch-neutral"
            aria-label="Neutral grayscale (no tint)"
            onClick={onSelectNeutral}
            className={`w-7 h-7 rounded-xs border transition-all cursor-pointer flex items-center justify-center ${
              isNeutralSelected
                ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                : 'border-white/20 hover:border-white/60'
            }`}
            style={{
              background: 'linear-gradient(135deg, #111 0%, #888 100%)',
            }}
          >
            {isNeutralSelected && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
            )}
          </button>
        )}

        {/* Dynamic Color Swatches */}
        {(() => {
          const seen = new Set<string>();
          return displayedFamilies.flatMap((fam) =>
            fam.swatches
              .filter((swatch) => {
                const upper = swatch.hex.toUpperCase();
                if (seen.has(upper)) return false;
                seen.add(upper);
                return true;
              })
              .map((swatch) => {
                const swatchHex = swatch.hex.toUpperCase();
                const isSelected = cleanSelected === swatchHex;
                const cleanKey = swatchHex.replace('#', '');

                return (
                  <button
                    key={swatch.id}
                    type="button"
                    data-testid={`${testIdPrefix}${cleanKey}`}
                    aria-label={`Color swatch ${swatchHex}`}
                    onClick={() => handleColorClick(swatchHex)}
                    className={`w-7 h-7 rounded-xs border transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                        : 'border-white/15 hover:border-white/60 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatchHex }}
                  >
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs" />
                    )}
                  </button>
                );
              })
          );
        })()}
      </div>

      {/* ── 4. RECENT COLORS (Requirement 7) ── */}
      {recentColors.length > 0 && (
        <div data-testid="palette-recent-section" className="space-y-1 pt-1">
          <div className="flex items-center justify-between text-[8.5px] uppercase tracking-wider text-neutral-400">
            <span className="font-semibold">RECENT COLORS</span>
            <button
              type="button"
              data-testid="palette-clear-recents-btn"
              onClick={clearRecentColors}
              className="text-[8px] text-neutral-500 hover:text-white transition-colors cursor-pointer uppercase"
            >
              CLEAR
            </button>
          </div>
          <div
            data-testid="palette-recent-swatches"
            className="flex items-center gap-1.5 flex-wrap"
          >
            {recentColors.map((hex) => {
              const clean = hex.toUpperCase();
              const isSelected = cleanSelected === clean;
              return (
                <div key={clean} className="relative group">
                  <button
                    type="button"
                    data-testid={`recent-swatch-${clean.replace('#', '')}`}
                    aria-label={`Recent color ${clean}`}
                    onClick={() => handleColorClick(clean)}
                    className={`w-5 h-5 rounded-xs border transition-transform cursor-pointer shadow-xs ${
                      isSelected
                        ? 'border-[#E8492A] ring-1 ring-[#E8492A]'
                        : 'border-white/20 hover:scale-110 hover:border-white'
                    }`}
                    style={{ backgroundColor: clean }}
                  />
                  {/* Remove 'x' button for this recent color */}
                  <button
                    type="button"
                    data-testid={`remove-recent-${clean.replace('#', '')}`}
                    aria-label={`Remove ${clean} from recents`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeRecentColor(clean);
                    }}
                    className="absolute -top-1 -right-1 w-3 h-3 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 5. FAVORITE COLORS (Requirement 8) ── */}
      {favoriteColors.length > 0 && (
        <div data-testid="palette-favorites-section" className="space-y-1">
          <span className="text-[8.5px] uppercase tracking-wider text-neutral-400 font-semibold">
            FAVORITES
          </span>
          <div
            data-testid="palette-favorite-swatches"
            className="flex items-center gap-1.5 flex-wrap"
          >
            {favoriteColors.map((hex) => {
              const clean = hex.toUpperCase();
              const isSelected = cleanSelected === clean;
              return (
                <div key={clean} className="relative group">
                  <button
                    type="button"
                    data-testid={`favorite-swatch-${clean.replace('#', '')}`}
                    aria-label={`Favorite color ${clean}`}
                    onClick={() => handleColorClick(clean)}
                    className={`w-5 h-5 rounded-xs border transition-transform cursor-pointer shadow-xs ${
                      isSelected
                        ? 'border-[#E8492A] ring-1 ring-[#E8492A]'
                        : 'border-white/20 hover:scale-110 hover:border-white'
                    }`}
                    style={{ backgroundColor: clean }}
                  />
                  {/* Remove 'x' button for this favorite color */}
                  <button
                    type="button"
                    data-testid={`remove-favorite-${clean.replace('#', '')}`}
                    aria-label={`Remove ${clean} from favorites`}
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFavoriteColor(clean);
                    }}
                    className="absolute -top-1 -right-1 w-3 h-3 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default DynamicPaletteMatrix;
