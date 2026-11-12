import {
  useState,
  useRef,
  useMemo,
  useEffect,
  type FC,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  DYNAMIC_COLOR_FAMILIES,
  DynamicColorFamily,
  DynamicColorSwatch,
  findClosestFamily,
  parseAnyColor,
} from '../../filters/colorTreatment/paletteGenerator';
import { useColorTreatmentStore } from '../../stores/colorTreatmentStore';

export type PaletteTab = 'all' | 'recent' | 'favorites' | 'custom';
export type ViewingDensity = 'compact' | 'comfortable' | 'detailed';
export type LightnessFilter = 'all' | 'very-light' | 'light' | 'medium' | 'dark' | 'deep';
export type SaturationFilter = 'all' | 'muted' | 'medium' | 'vibrant';

export interface DynamicPaletteMatrixProps {
  mode: 'monochrome' | 'duotone';
  activeRole?: 'shadow' | 'highlight';
  selectedHex: string;
  onSelectColor: (hex: string) => void;
  onSelectNeutral?: () => void;
  isNeutralSelected?: boolean;
  onApplyDuotonePair?: (shadowHex: string, highlightHex: string) => void;
  onClose?: () => void;
  className?: string;
}

export const DynamicPaletteMatrix: FC<DynamicPaletteMatrixProps> = ({
  mode,
  selectedHex,
  onSelectColor,
  onSelectNeutral,
  isNeutralSelected = false,
  onApplyDuotonePair,
  onClose,
  className = '',
}) => {
  // ── Store Selectors & Actions ───────────────────────────────────────────
  const recentColors = useColorTreatmentStore((s) => s.recentColors);
  const favoriteColors = useColorTreatmentStore((s) => s.favoriteColors);
  const savedSwatches = useColorTreatmentStore((s) => s.savedSwatches);
  const savedDuotonePairs = useColorTreatmentStore((s) => s.savedDuotonePairs) || [];
  const duotoneSettings = useColorTreatmentStore((s) => s.duotoneSettings);

  const addRecentColor = useColorTreatmentStore((s) => s.addRecentColor);
  const removeRecentColor = useColorTreatmentStore((s) => s.removeRecentColor);
  const clearRecentColors = useColorTreatmentStore((s) => s.clearRecentColors);
  const toggleFavoriteColor = useColorTreatmentStore((s) => s.toggleFavoriteColor);
  const removeFavoriteColor = useColorTreatmentStore((s) => s.removeFavoriteColor);
  const saveSwatch = useColorTreatmentStore((s) => s.saveSwatch);
  const removeSwatch = useColorTreatmentStore((s) => s.removeSwatch);
  const saveDuotonePair = useColorTreatmentStore((s) => s.saveDuotonePair);
  const removeDuotonePair = useColorTreatmentStore((s) => s.removeDuotonePair);
  const setDuotoneShadowColor = useColorTreatmentStore((s) => s.setDuotoneShadowColor);
  const setDuotoneHighlightColor = useColorTreatmentStore((s) => s.setDuotoneHighlightColor);

  // ── Local Component State ───────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<PaletteTab>('all');
  const [viewingDensity, setViewingDensity] = useState<ViewingDensity>('comfortable');
  const [showInfoBar, setShowInfoBar] = useState<boolean>(true);
  const [hoveredHex, setHoveredHex] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState<boolean>(false);

  // Filters for ALL COLORS tab
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>('all');
  const [lightnessFilter, setLightnessFilter] = useState<LightnessFilter>('all');
  const [saturationFilter, setSaturationFilter] = useState<SaturationFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [directInputVal, setDirectInputVal] = useState<string>('');
  const [directInputError, setDirectInputError] = useState<boolean>(false);

  // Custom creation input states
  const [customColorLabel, setCustomColorLabel] = useState<string>('');
  const [customPairLabel, setCustomPairLabel] = useState<string>('');

  // Keyboard navigation focus index within visible swatches
  const [focusedSwatchIndex, setFocusedSwatchIndex] = useState<number>(0);

  const spectrumBarRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const isDraggingSpectrumRef = useRef<boolean>(false);

  const cleanSelected = (selectedHex || '').toUpperCase().trim();
  const isFavCurrent = cleanSelected ? favoriteColors.includes(cleanSelected) : false;

  // Active family object or null when 'all'
  const activeFamily = useMemo<DynamicColorFamily | null>(() => {
    if (selectedFamilyId === 'all') return null;
    return DYNAMIC_COLOR_FAMILIES.find((f) => f.id === selectedFamilyId) || null;
  }, [selectedFamilyId]);

  // ── Swatches to display with Family, Lightness & Saturation Visual Filters ──
  const filteredSwatches = useMemo<DynamicColorSwatch[]>(() => {
    // 1. Determine base families
    let families = DYNAMIC_COLOR_FAMILIES;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const parsed = parseAnyColor(q);
      if (parsed) {
        const closest = findClosestFamily(parsed.hex);
        families = [closest];
      } else {
        families = DYNAMIC_COLOR_FAMILIES.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            f.id.toLowerCase().includes(q) ||
            f.category.toLowerCase().includes(q) ||
            f.swatches.some((s) => s.hex.toLowerCase().includes(q) || s.toneKey.includes(q))
        );
      }
    } else if (selectedFamilyId !== 'all') {
      const found = DYNAMIC_COLOR_FAMILIES.find((f) => f.id === selectedFamilyId);
      families = found ? [found] : DYNAMIC_COLOR_FAMILIES;
    }

    // 2. Flatten and deduplicate swatches
    const seen = new Set<string>();
    const allFlat: DynamicColorSwatch[] = [];
    for (const fam of families) {
      for (const swatch of fam.swatches) {
        const upper = swatch.hex.toUpperCase();
        if (!seen.has(upper)) {
          seen.add(upper);
          allFlat.push(swatch);
        }
      }
    }

    // 3. Apply visual lightness filter
    let result = allFlat;
    if (lightnessFilter !== 'all') {
      result = result.filter((s) => {
        if (lightnessFilter === 'very-light') return s.l >= 0.82;
        if (lightnessFilter === 'light') return s.l >= 0.68 && s.l < 0.82;
        if (lightnessFilter === 'medium') return s.l >= 0.45 && s.l < 0.68;
        if (lightnessFilter === 'dark') return s.l >= 0.25 && s.l < 0.45;
        if (lightnessFilter === 'deep') return s.l < 0.25;
        return true;
      });
    }

    // 4. Apply visual saturation filter
    if (saturationFilter !== 'all') {
      result = result.filter((s) => {
        if (saturationFilter === 'muted') return s.c < 0.055;
        if (saturationFilter === 'medium') return s.c >= 0.055 && s.c < 0.13;
        if (saturationFilter === 'vibrant') return s.c >= 0.13;
        return true;
      });
    }

    return result;
  }, [selectedFamilyId, lightnessFilter, saturationFilter, searchQuery]);

  // Keep focused swatch index bounded when filtered list changes
  useEffect(() => {
    setFocusedSwatchIndex((prev) =>
      Math.min(Math.max(0, prev), Math.max(0, filteredSwatches.length - 1))
    );
  }, [filteredSwatches.length]);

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

  // ── Copy Hex to Clipboard ───────────────────────────────────────────────
  const handleCopyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).then(() => {
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 1500);
    });
  };

  // ── Grid Column Counts per Viewing Density ──────────────────────────────
  const gridColsClass =
    viewingDensity === 'compact'
      ? 'grid-cols-8 sm:grid-cols-9'
      : viewingDensity === 'detailed'
      ? 'grid-cols-4 sm:grid-cols-5'
      : 'grid-cols-6 sm:grid-cols-7';

  const swatchSizeClass =
    viewingDensity === 'compact'
      ? 'w-5.5 h-5.5'
      : viewingDensity === 'detailed'
      ? 'w-10 h-10'
      : 'w-7 h-7';

  const numCols =
    viewingDensity === 'compact' ? 8 : viewingDensity === 'detailed' ? 4 : 6;

  // ── Keyboard Navigation Handler ─────────────────────────────────────────
  const handleGridKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (filteredSwatches.length === 0) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setFocusedSwatchIndex((prev) => Math.min(filteredSwatches.length - 1, prev + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setFocusedSwatchIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedSwatchIndex((prev) => Math.min(filteredSwatches.length - 1, prev + numCols));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedSwatchIndex((prev) => Math.max(0, prev - numCols));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredSwatches[focusedSwatchIndex];
      if (target) {
        handleColorClick(target.hex);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (onClose) onClose();
      else gridContainerRef.current?.blur();
    }
  };

  // Active color to inspect in information bar: hovered or currently selected
  const inspectedHex = hoveredHex || cleanSelected || '#829CB8';
  const inspectedParsed = useMemo(() => parseAnyColor(inspectedHex), [inspectedHex]);

  // Test ID prefixes according to mode
  const testIdPrefix = mode === 'monochrome' ? 'palette-swatch-' : 'duotone-palette-swatch-';
  const gridTestId = mode === 'monochrome' ? 'monochrome-palette-grid' : 'duotone-palette-grid';

  const hasActiveVisualFilters =
    selectedFamilyId !== 'all' || lightnessFilter !== 'all' || saturationFilter !== 'all';

  return (
    <div
      data-testid="dynamic-palette-matrix"
      className={`flex flex-col space-y-2.5 text-[#F5F5F0] font-mono select-none bg-[#0D0D0D] border border-white/10 rounded-sm p-2 ${className}`}
    >
      {/* ── 1. TOP BROWSING TABS (ALL COLORS, RECENT, FAVORITES, CUSTOM) ── */}
      <div className="flex items-center justify-between border-b border-white/10 pb-1.5 gap-1">
        <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
          <button
            type="button"
            data-testid="palette-tab-all"
            onClick={() => setActiveTab('all')}
            className={`px-2 py-0.5 rounded-xs text-[9px] uppercase tracking-wider font-bold transition-colors cursor-pointer border ${
              activeTab === 'all'
                ? 'bg-white/20 text-white border-white/40 shadow-xs'
                : 'text-neutral-400 hover:text-white bg-black/40 border-transparent hover:border-white/10'
            }`}
          >
            ALL COLORS
          </button>
          <button
            type="button"
            data-testid="palette-tab-recent"
            onClick={() => setActiveTab('recent')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-xs text-[9px] uppercase tracking-wider font-bold transition-colors cursor-pointer border ${
              activeTab === 'recent'
                ? 'bg-white/20 text-white border-white/40 shadow-xs'
                : 'text-neutral-400 hover:text-white bg-black/40 border-transparent hover:border-white/10'
            }`}
          >
            <span>RECENT</span>
            {recentColors.length > 0 && (
              <span className="text-[7.5px] px-1 rounded-full bg-white/20 text-white/90">
                {recentColors.length}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="palette-tab-favorites"
            onClick={() => setActiveTab('favorites')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-xs text-[9px] uppercase tracking-wider font-bold transition-colors cursor-pointer border ${
              activeTab === 'favorites'
                ? 'bg-white/20 text-white border-white/40 shadow-xs'
                : 'text-neutral-400 hover:text-white bg-black/40 border-transparent hover:border-white/10'
            }`}
          >
            <span>FAVORITES</span>
            {favoriteColors.length > 0 && (
              <span className="text-[7.5px] px-1 rounded-full bg-amber-500/30 text-amber-300 font-bold">
                {favoriteColors.length}
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="palette-tab-custom"
            onClick={() => setActiveTab('custom')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded-xs text-[9px] uppercase tracking-wider font-bold transition-colors cursor-pointer border ${
              activeTab === 'custom'
                ? 'bg-white/20 text-white border-white/40 shadow-xs'
                : 'text-neutral-400 hover:text-white bg-black/40 border-transparent hover:border-white/10'
            }`}
          >
            <span>CUSTOM</span>
            {savedSwatches.length > 0 && (
              <span className="text-[7.5px] px-1 rounded-full bg-white/20 text-white/90">
                {savedSwatches.length}
              </span>
            )}
          </button>
        </div>

        {/* Viewing Densities Selector */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="density-compact"
            title="Compact Density (More Swatches)"
            onClick={() => setViewingDensity('compact')}
            className={`px-1.5 py-0.5 text-[8px] uppercase tracking-wider font-bold rounded-xs border transition-colors cursor-pointer ${
              viewingDensity === 'compact'
                ? 'bg-white/25 text-white border-white/40'
                : 'text-neutral-500 hover:text-neutral-300 border-white/10 bg-black/40'
            }`}
          >
            CMP
          </button>
          <button
            type="button"
            data-testid="density-comfortable"
            title="Comfortable Density"
            onClick={() => setViewingDensity('comfortable')}
            className={`px-1.5 py-0.5 text-[8px] uppercase tracking-wider font-bold rounded-xs border transition-colors cursor-pointer ${
              viewingDensity === 'comfortable'
                ? 'bg-white/25 text-white border-white/40'
                : 'text-neutral-500 hover:text-neutral-300 border-white/10 bg-black/40'
            }`}
          >
            COMF
          </button>
          <button
            type="button"
            data-testid="density-detailed"
            title="Detailed Density (Larger Swatches)"
            onClick={() => setViewingDensity('detailed')}
            className={`px-1.5 py-0.5 text-[8px] uppercase tracking-wider font-bold rounded-xs border transition-colors cursor-pointer ${
              viewingDensity === 'detailed'
                ? 'bg-white/25 text-white border-white/40'
                : 'text-neutral-500 hover:text-neutral-300 border-white/10 bg-black/40'
            }`}
          >
            DET
          </button>
        </div>
      </div>

      {/* ── 2. DIRECT SEARCH & INPUT ROW ── */}
      <div className="flex items-center gap-1.5">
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

        {/* Toggle color info display */}
        <button
          type="button"
          data-testid="palette-info-toggle"
          title={showInfoBar ? 'Hide Color Info' : 'Show Color Info'}
          onClick={() => setShowInfoBar((v) => !v)}
          className={`w-7 h-7 flex items-center justify-center rounded-xs border text-[8px] font-bold transition-colors cursor-pointer shrink-0 ${
            showInfoBar
              ? 'bg-white/20 border-white/40 text-white'
              : 'bg-black/60 border-white/15 text-neutral-500 hover:text-white'
          }`}
        >
          INFO
        </button>
      </div>

      {/* ── 3. OPTIONAL COLOR INFORMATION BAR (HEX, RGB, HSL) ── */}
      {showInfoBar && inspectedParsed && (
        <div
          data-testid="palette-color-info-bar"
          className="flex items-center justify-between bg-black/90 border border-white/10 rounded-xs px-2 py-1 text-[8.5px] uppercase tracking-wider text-neutral-300"
        >
          <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar">
            <span
              className="w-3.5 h-3.5 rounded-xs border border-white/30 shrink-0 shadow-xs"
              style={{ backgroundColor: inspectedParsed.hex }}
            />
            <span className="font-bold text-white tabular-nums">{inspectedParsed.hex}</span>
            <span className="text-neutral-600">|</span>
            <span className="tabular-nums">
              RGB: {inspectedParsed.rgb255.r}, {inspectedParsed.rgb255.g}, {inspectedParsed.rgb255.b}
            </span>
            <span className="text-neutral-600">|</span>
            <span className="tabular-nums">
              HSL: {Math.round(inspectedParsed.hsl.hue)}°, {inspectedParsed.hsl.saturation}%, {inspectedParsed.hsl.lightness}%
            </span>
          </div>

          <button
            type="button"
            data-testid="palette-copy-hex-btn"
            title="Copy HEX"
            onClick={() => handleCopyHex(inspectedParsed.hex)}
            className="text-[8px] text-neutral-400 hover:text-white ml-2 transition-colors cursor-pointer shrink-0 underline"
          >
            {copiedNotification ? 'COPIED!' : 'COPY'}
          </button>
        </div>
      )}

      {/* ── TAB 1: ALL COLORS ── */}
      {activeTab === 'all' && (
        <div className="flex flex-col space-y-2">
          {/* Horizontal Hue Spectrum Navigator */}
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

            {/* Visual Hue Family Selector Chips (Not Named Presets) */}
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
                      className="w-2 h-2 rounded-full shrink-0 shadow-xs border border-white/20"
                      style={{ backgroundColor: repHex }}
                    />
                    <span>{fam.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Lightness & Saturation Filter Controls */}
          <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-1.5">
            {/* Visual Lightness Filters (Tonal Grayscale Ramp) */}
            <div className="flex items-center gap-1 text-[8px] uppercase tracking-wider text-neutral-400">
              <span className="font-semibold text-neutral-400">LUM:</span>
              <div className="flex items-center gap-0.5">
                {(
                  [
                    { id: 'all', label: 'ALL', bg: '#888' },
                    { id: 'very-light', label: 'VL', bg: '#F5F5F5' },
                    { id: 'light', label: 'L', bg: '#D1D5DB' },
                    { id: 'medium', label: 'M', bg: '#6B7280' },
                    { id: 'dark', label: 'D', bg: '#374151' },
                    { id: 'deep', label: 'DP', bg: '#111827' },
                  ] as const
                ).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    data-testid={`filter-lightness-${tier.id}`}
                    title={`Lightness: ${tier.label}`}
                    onClick={() => setLightnessFilter(tier.id)}
                    className={`flex items-center justify-center px-1 py-0.5 rounded-xs border transition-colors cursor-pointer ${
                      lightnessFilter === tier.id
                        ? 'border-white text-white bg-white/20 font-bold'
                        : 'border-white/10 text-neutral-400 hover:text-white bg-black/40'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full border border-black/40 shadow-xs"
                      style={{ backgroundColor: tier.bg }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Saturation Filters (Chroma Ramp) */}
            <div className="flex items-center gap-1 text-[8px] uppercase tracking-wider text-neutral-400">
              <span className="font-semibold text-neutral-400">SAT:</span>
              <div className="flex items-center gap-0.5">
                {(
                  [
                    { id: 'all', label: 'ALL', bg: '#888' },
                    { id: 'muted', label: 'MUTED', bg: '#71717A' },
                    { id: 'medium', label: 'MED', bg: '#38BDF8' },
                    { id: 'vibrant', label: 'VIB', bg: '#2563EB' },
                  ] as const
                ).map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    data-testid={`filter-saturation-${tier.id}`}
                    title={`Saturation: ${tier.label}`}
                    onClick={() => setSaturationFilter(tier.id)}
                    className={`flex items-center justify-center px-1 py-0.5 rounded-xs border transition-colors cursor-pointer ${
                      saturationFilter === tier.id
                        ? 'border-white text-white bg-white/20 font-bold'
                        : 'border-white/10 text-neutral-400 hover:text-white bg-black/40'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full border border-black/40 shadow-xs"
                      style={{ backgroundColor: tier.bg }}
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Reset Visual Filters Button */}
            {hasActiveVisualFilters && (
              <button
                type="button"
                data-testid="palette-reset-filters-btn"
                onClick={() => {
                  setSelectedFamilyId('all');
                  setLightnessFilter('all');
                  setSaturationFilter('all');
                  setSearchQuery('');
                }}
                className="text-[7.5px] uppercase tracking-wider text-neutral-400 hover:text-white underline cursor-pointer shrink-0"
              >
                RESET
              </button>
            )}
          </div>

          {/* Visual Swatch Grid */}
          <div
            ref={gridContainerRef}
            role="grid"
            tabIndex={0}
            aria-label="Color Palette Grid"
            data-testid={gridTestId}
            onKeyDown={handleGridKeyDown}
            className={`grid ${gridColsClass} gap-1.5 p-2 bg-black/70 border border-white/10 rounded-sm max-h-48 overflow-y-auto hide-scrollbar touch-pan-y focus:outline-none focus:ring-1 focus:ring-white/30`}
          >
            {/* Neutral Grayscale Clear Chip (for Monochrome mode) */}
            {mode === 'monochrome' && onSelectNeutral && (
              <button
                type="button"
                data-testid="palette-swatch-neutral"
                aria-label="Neutral grayscale (no tint)"
                onClick={onSelectNeutral}
                onMouseEnter={() => setHoveredHex('')}
                onMouseLeave={() => setHoveredHex(null)}
                className={`${swatchSizeClass} rounded-xs border transition-all cursor-pointer flex items-center justify-center shrink-0 ${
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

            {/* Filtered Dynamic Color Swatches */}
            {filteredSwatches.map((swatch, index) => {
              const swatchHex = swatch.hex.toUpperCase();
              const isSelected = cleanSelected === swatchHex;
              const isFocused = focusedSwatchIndex === index;
              const cleanKey = swatchHex.replace('#', '');

              return (
                <button
                  key={swatch.id}
                  type="button"
                  role="gridcell"
                  tabIndex={isFocused ? 0 : -1}
                  data-testid={`${testIdPrefix}${cleanKey}`}
                  aria-label={`Color swatch ${swatchHex}`}
                  aria-selected={isSelected}
                  onClick={() => handleColorClick(swatchHex)}
                  onMouseEnter={() => setHoveredHex(swatchHex)}
                  onMouseLeave={() => setHoveredHex(null)}
                  className={`${swatchSizeClass} rounded-xs border transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                      : isFocused
                      ? 'border-white/80 ring-1 ring-white/40'
                      : 'border-white/15 hover:border-white/60 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatchHex }}
                >
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick Recents & Favorites sections on ALL COLORS tab when present */}
          {recentColors.length > 0 && (
            <div data-testid="palette-recent-section" className="space-y-1 pt-1 border-t border-white/10">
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
                        onMouseEnter={() => setHoveredHex(clean)}
                        onMouseLeave={() => setHoveredHex(null)}
                        className={`w-5 h-5 rounded-xs border transition-transform cursor-pointer shadow-xs ${
                          isSelected
                            ? 'border-[#E8492A] ring-1 ring-[#E8492A]'
                            : 'border-white/20 hover:scale-110 hover:border-white'
                        }`}
                        style={{ backgroundColor: clean }}
                      />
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
                        onMouseEnter={() => setHoveredHex(clean)}
                        onMouseLeave={() => setHoveredHex(null)}
                        className={`w-5 h-5 rounded-xs border transition-transform cursor-pointer shadow-xs ${
                          isSelected
                            ? 'border-[#E8492A] ring-1 ring-[#E8492A]'
                            : 'border-white/20 hover:scale-110 hover:border-white'
                        }`}
                        style={{ backgroundColor: clean }}
                      />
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
      )}

      {/* ── TAB 2: RECENT COLORS ── */}
      {activeTab === 'recent' && (
        <div data-testid="palette-recent-section" className="space-y-2">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-neutral-400 border-b border-white/10 pb-1">
            <span className="font-semibold">RECENT SELECTIONS ({recentColors.length})</span>
            {recentColors.length > 0 && (
              <button
                type="button"
                data-testid="palette-clear-recents-btn"
                onClick={clearRecentColors}
                className="text-[8px] text-neutral-500 hover:text-white transition-colors cursor-pointer uppercase underline"
              >
                CLEAR ALL
              </button>
            )}
          </div>

          {recentColors.length === 0 ? (
            <div className="p-4 text-center text-neutral-500 text-[9px] uppercase tracking-wider bg-black/40 border border-white/5 rounded-xs">
              No recent colors yet
            </div>
          ) : (
            <div
              data-testid="palette-recent-swatches"
              className={`grid ${gridColsClass} gap-2 p-2 bg-black/70 border border-white/10 rounded-sm max-h-48 overflow-y-auto hide-scrollbar`}
            >
              {recentColors.map((hex) => {
                const clean = hex.toUpperCase();
                const isSelected = cleanSelected === clean;
                return (
                  <div key={clean} className="relative group flex items-center justify-center">
                    <button
                      type="button"
                      data-testid={`recent-swatch-${clean.replace('#', '')}`}
                      aria-label={`Recent color ${clean}`}
                      onClick={() => handleColorClick(clean)}
                      onMouseEnter={() => setHoveredHex(clean)}
                      onMouseLeave={() => setHoveredHex(null)}
                      className={`${swatchSizeClass} rounded-xs border transition-transform cursor-pointer shadow-xs ${
                        isSelected
                          ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                          : 'border-white/20 hover:scale-105 hover:border-white'
                      }`}
                      style={{ backgroundColor: clean }}
                    />
                    <button
                      type="button"
                      data-testid={`remove-recent-${clean.replace('#', '')}`}
                      aria-label={`Remove ${clean} from recents`}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRecentColor(clean);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7.5px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer shadow-xs"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: FAVORITES ── */}
      {activeTab === 'favorites' && (
        <div data-testid="palette-favorites-section" className="space-y-2">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-neutral-400 border-b border-white/10 pb-1">
            <span className="font-semibold">SAVED FAVORITES ({favoriteColors.length})</span>
            {cleanSelected && !isFavCurrent && (
              <button
                type="button"
                onClick={() => toggleFavoriteColor(cleanSelected)}
                className="text-[8px] text-amber-300 hover:text-amber-200 transition-colors cursor-pointer uppercase"
              >
                + ADD CURRENT
              </button>
            )}
          </div>

          {favoriteColors.length === 0 ? (
            <div className="p-4 text-center text-neutral-500 text-[9px] uppercase tracking-wider bg-black/40 border border-white/5 rounded-xs">
              No favorites saved yet. Tap ★ on any color to save.
            </div>
          ) : (
            <div
              data-testid="palette-favorite-swatches"
              className={`grid ${gridColsClass} gap-2 p-2 bg-black/70 border border-white/10 rounded-sm max-h-48 overflow-y-auto hide-scrollbar`}
            >
              {favoriteColors.map((hex) => {
                const clean = hex.toUpperCase();
                const isSelected = cleanSelected === clean;
                return (
                  <div key={clean} className="relative group flex items-center justify-center">
                    <button
                      type="button"
                      data-testid={`favorite-swatch-${clean.replace('#', '')}`}
                      aria-label={`Favorite color ${clean}`}
                      onClick={() => handleColorClick(clean)}
                      onMouseEnter={() => setHoveredHex(clean)}
                      onMouseLeave={() => setHoveredHex(null)}
                      className={`${swatchSizeClass} rounded-xs border transition-transform cursor-pointer shadow-xs ${
                        isSelected
                          ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                          : 'border-white/20 hover:scale-105 hover:border-white'
                      }`}
                      style={{ backgroundColor: clean }}
                    />
                    <button
                      type="button"
                      data-testid={`remove-favorite-${clean.replace('#', '')}`}
                      aria-label={`Remove ${clean} from favorites`}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFavoriteColor(clean);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7.5px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer shadow-xs"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: CUSTOM (Individual Colors & Paired Duotone Combinations) ── */}
      {activeTab === 'custom' && (
        <div data-testid="palette-custom-section" className="space-y-3">
          {/* Section A: Save Current Color as Custom Swatch */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-neutral-400">
              <span className="font-semibold">SAVE CURRENT COLOR</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className="w-7 h-7 rounded-xs border border-white/30 shrink-0 shadow-xs"
                style={{ backgroundColor: cleanSelected || '#808080' }}
              />
              <input
                type="text"
                placeholder="Optional Label (e.g. Muted Slate)"
                value={customColorLabel}
                onChange={(e) => setCustomColorLabel(e.target.value)}
                className="flex-1 bg-black/60 border border-white/15 focus:border-white/40 rounded-xs px-2 py-1 text-[9px] text-white font-mono uppercase tracking-wider focus:outline-none placeholder:text-neutral-600"
              />
              <button
                type="button"
                data-testid="palette-save-custom-color-btn"
                disabled={!cleanSelected}
                onClick={() => {
                  if (cleanSelected) {
                    saveSwatch(cleanSelected, customColorLabel);
                    setCustomColorLabel('');
                  }
                }}
                className="px-2 py-1 bg-white/20 hover:bg-white/30 disabled:opacity-40 border border-white/30 text-white text-[9px] font-bold uppercase tracking-wider rounded-xs transition-colors cursor-pointer shrink-0"
              >
                + SAVE
              </button>
            </div>
          </div>

          {/* Section B: User Saved Custom Swatches */}
          <div className="space-y-1">
            <span className="text-[9px] uppercase tracking-wider text-neutral-400 font-semibold">
              SAVED COLORS ({savedSwatches.length})
            </span>
            <div
              data-testid="palette-custom-swatches-grid"
              className={`grid ${gridColsClass} gap-2 p-2 bg-black/70 border border-white/10 rounded-sm max-h-36 overflow-y-auto hide-scrollbar`}
            >
              {savedSwatches.map((swatch) => {
                const clean = swatch.hex.toUpperCase();
                const isSelected = cleanSelected === clean;
                return (
                  <div key={swatch.id} className="relative group flex items-center justify-center">
                    <button
                      type="button"
                      data-testid={`custom-swatch-${clean.replace('#', '')}`}
                      aria-label={`Custom swatch ${swatch.label || clean}`}
                      title={swatch.label || clean}
                      onClick={() => handleColorClick(clean)}
                      onMouseEnter={() => setHoveredHex(clean)}
                      onMouseLeave={() => setHoveredHex(null)}
                      className={`${swatchSizeClass} rounded-xs border transition-transform cursor-pointer shadow-xs ${
                        isSelected
                          ? 'border-[#E8492A] ring-2 ring-[#E8492A]/50 scale-105'
                          : 'border-white/20 hover:scale-105 hover:border-white'
                      }`}
                      style={{ backgroundColor: clean }}
                    />
                    <button
                      type="button"
                      data-testid={`remove-custom-swatch-${clean.replace('#', '')}`}
                      aria-label={`Remove custom swatch ${clean}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSwatch(swatch.id);
                      }}
                      className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-black/90 text-neutral-400 hover:text-white rounded-full flex items-center justify-center text-[7.5px] leading-none opacity-0 group-hover:opacity-100 transition-opacity border border-white/30 cursor-pointer shadow-xs"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section C: Saved Paired Duotone Combinations */}
          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-neutral-400">
              <span className="font-semibold">SAVE DUOTONE PAIR</span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex items-center border border-white/20 rounded-xs overflow-hidden shrink-0 shadow-xs">
                <span
                  className="w-4 h-7"
                  style={{ backgroundColor: duotoneSettings.shadowColor || '#1A1829' }}
                  title={`Shadow: ${duotoneSettings.shadowColor}`}
                />
                <span
                  className="w-4 h-7"
                  style={{ backgroundColor: duotoneSettings.highlightColor || '#F4E8D0' }}
                  title={`Highlight: ${duotoneSettings.highlightColor}`}
                />
              </div>

              <input
                type="text"
                placeholder="Pair Label (e.g. Cobalt & Archival)"
                value={customPairLabel}
                onChange={(e) => setCustomPairLabel(e.target.value)}
                className="flex-1 bg-black/60 border border-white/15 focus:border-white/40 rounded-xs px-2 py-1 text-[9px] text-white font-mono uppercase tracking-wider focus:outline-none placeholder:text-neutral-600"
              />

              <button
                type="button"
                data-testid="palette-save-duotone-pair-btn"
                onClick={() => {
                  saveDuotonePair(
                    duotoneSettings.shadowColor,
                    duotoneSettings.highlightColor,
                    customPairLabel
                  );
                  setCustomPairLabel('');
                }}
                className="px-2 py-1 bg-white/20 hover:bg-white/30 border border-white/30 text-white text-[9px] font-bold uppercase tracking-wider rounded-xs transition-colors cursor-pointer shrink-0"
              >
                + SAVE PAIR
              </button>
            </div>

            {/* List of Saved Duotone Pairs */}
            {savedDuotonePairs.length > 0 && (
              <div className="space-y-1 pt-1">
                <span className="text-[8.5px] uppercase tracking-wider text-neutral-400 font-semibold">
                  SAVED PAIRS ({savedDuotonePairs.length})
                </span>
                <div
                  data-testid="palette-saved-duotone-pairs-grid"
                  className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto hide-scrollbar"
                >
                  {savedDuotonePairs.map((pair) => (
                    <div
                      key={pair.id}
                      className="group relative flex items-center justify-between p-1 bg-black/80 hover:bg-black/95 border border-white/15 hover:border-white/40 rounded-xs transition-colors cursor-pointer"
                      onClick={() => {
                        if (onApplyDuotonePair) {
                          onApplyDuotonePair(pair.shadowColor, pair.highlightColor);
                        } else {
                          setDuotoneShadowColor(pair.shadowColor);
                          setDuotoneHighlightColor(pair.highlightColor);
                        }
                      }}
                    >
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <div className="flex items-center border border-white/20 rounded-xs overflow-hidden shrink-0 shadow-xs">
                          <span
                            className="w-3 h-5"
                            style={{ backgroundColor: pair.shadowColor }}
                          />
                          <span
                            className="w-3 h-5"
                            style={{ backgroundColor: pair.highlightColor }}
                          />
                        </div>
                        <span className="text-[8px] uppercase tracking-wider truncate text-neutral-300">
                          {pair.label || `${pair.shadowColor}/${pair.highlightColor}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-testid={`remove-duotone-pair-${pair.id}`}
                        aria-label="Remove saved duotone pair"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDuotonePair(pair.id);
                        }}
                        className="text-neutral-500 hover:text-white p-0.5 text-[8px] cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DynamicPaletteMatrix;