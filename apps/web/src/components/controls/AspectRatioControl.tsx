import { useState, type FC, useMemo } from 'react';
import { AspectRatio, OutputResolution } from '../../types/capture';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';
import { useCameraStore } from '../../stores/cameraStore';
import {
  FORMAT_CATEGORIES,
  FORMAT_PRESETS,
  validateCustomDimensions,
  FormatCategoryGroup,
  FormatPreset,
} from '../../capture/formatPresets';
import { GeometricFramePreview } from './GeometricFramePreview';
import { aspectRatioToNumeric } from '../../capture/captureUtils';

interface AspectRatioControlProps {
  onClose?: () => void;
  className?: string;
}

export const AspectRatioControl: FC<AspectRatioControlProps> = ({ onClose, className = '' }) => {
  const {
    aspectRatio,
    setAspectRatio,
    customDimensions,
    setCustomDimensions,
    outputResolution,
    setOutputResolution,
    isFormatLocked,
    unlockFormat,
  } = useCaptureStore();

  const { activePhotoModeId } = useFilterStore();
  const { trackResolution } = useCameraStore();

  const isReceiptMode = activePhotoModeId === 'receipt' || activePhotoModeId === 'receipt-paper';

  // Find active category to expand it by default
  const activeCategory = useMemo(() => {
    if (aspectRatio === 'custom' || aspectRatio === 'original') return 'other';
    const found = FORMAT_PRESETS.find((p) => p.id === aspectRatio);
    return found?.category || 'photo';
  }, [aspectRatio]);

  // Collapsible state for each category (default: active category is expanded)
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({
    photo: false,
    portrait: activeCategory !== 'portrait',
    classic_cinema: activeCategory !== 'classic_cinema',
    imax: activeCategory !== 'imax',
    wide_cinema: activeCategory !== 'wide_cinema',
    other: activeCategory !== 'other',
  });

  const toggleCategory = (categoryId: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  // Custom Ratio input state
  const [customW, setCustomW] = useState<string>(String(customDimensions?.width || 1920));
  const [customH, setCustomH] = useState<string>(String(customDimensions?.height || 1080));

  const parsedW = parseInt(customW, 10);
  const parsedH = parseInt(customH, 10);
  const customValidation = useMemo(
    () => validateCustomDimensions(parsedW, parsedH),
    [parsedW, parsedH]
  );

  const handleSelectPreset = (ratioId: AspectRatio) => {
    if (isReceiptMode) return;
    setAspectRatio(ratioId, true);
    onClose?.();
  };

  const handleApplyCustom = () => {
    if (!customValidation.valid) return;
    setCustomDimensions({ width: parsedW, height: parsedH });
    setAspectRatio('custom', true);
    onClose?.();
  };

  // Helper to get numeric ratio for geometric preview
  const getPreviewNumericRatio = (preset: FormatPreset): number => {
    if (typeof preset.numericRatio === 'number') {
      return preset.numericRatio;
    }
    if (preset.id === 'original') {
      if (trackResolution && trackResolution.height > 0) {
        return trackResolution.width / trackResolution.height;
      }
      return 16 / 9;
    }
    if (preset.id === 'custom') {
      return customValidation.numericRatio || 16 / 9;
    }
    return aspectRatioToNumeric(preset.id);
  };

  return (
    <div
      className={`bg-gray-950/95 border border-white/15 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.85)] rounded-2xl w-[320px] sm:w-[360px] max-h-[82dvh] flex flex-col overflow-hidden text-gray-200 select-none animate-in fade-in zoom-in-95 duration-150 ${className}`}
      data-testid="aspect-ratio-control"
      data-format-selector="true"
      role="radiogroup"
      aria-label="Format Selector"
    >
      {/* ── HEADER ── */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-black/40 shrink-0">
        <div className="flex items-center gap-2">
          <svg className="w-4 h-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18M9 21V9" />
          </svg>
          <span className="font-mono text-xs font-bold tracking-widest uppercase text-white">
            FORMAT SELECTOR
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isReceiptMode ? (
            <span className="font-mono text-[9px] tracking-widest uppercase text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/30">
              [MODE LOCKED]
            </span>
          ) : isFormatLocked ? (
            <span
              title="Manual framing lock active. Digicam profile switching will not override your choice."
              className="font-mono text-[8px] tracking-widest uppercase text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded border border-amber-400/30 flex items-center gap-1"
            >
              <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              LOCKED
            </span>
          ) : null}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close format selector"
              className="text-gray-400 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* ── OUTPUT RESOLUTION SELECTOR ── */}
      <div className="px-4 py-2 bg-white/5 border-b border-white/10 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[9px] tracking-widest text-gray-400 uppercase">
            OUTPUT RESOLUTION
          </span>
          <span className="font-mono text-[8px] text-gray-400">
            {outputResolution === 'maximum'
              ? 'Sensor Native (No Upscale)'
              : outputResolution === 'high'
              ? 'Max 1920px (Scaled)'
              : 'Max 1280px (Standard)'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10">
          {(['standard', 'high', 'maximum'] as OutputResolution[]).map((res) => {
            const isResActive = outputResolution === res;
            return (
              <button
                key={res}
                type="button"
                data-testid={`res-${res}`}
                onClick={() => setOutputResolution(res)}
                className={`py-1 px-1.5 rounded font-mono text-[9px] font-bold tracking-wider uppercase transition-all duration-150 ${
                  isResActive
                    ? 'bg-amber-400 text-black shadow-sm'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {res === 'maximum' ? 'MAX' : res}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── SCROLLABLE FORMAT CATEGORIES ── */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/5 py-1 px-2 space-y-2">
        {isReceiptMode ? (
          <div className="p-3 bg-amber-400/10 border border-amber-400/30 rounded-xl my-2">
            <div className="flex items-center gap-3">
              <GeometricFramePreview ratio={3 / 7} isSelected />
              <div className="flex-1">
                <div className="font-mono text-xs font-bold text-amber-300">
                  RECEIPT PAPER FORMAT
                </div>
                <div className="text-[10px] text-gray-300 mt-0.5">
                  Locked by Receipt Paper optical mode. Exit mode to choose other formats.
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled
              data-testid="ratio-3-7"
              className="w-full mt-3 py-1.5 bg-amber-400/20 text-amber-300 font-mono text-[10px] tracking-wider uppercase rounded font-bold cursor-not-allowed border border-amber-400/40"
            >
              3:7 (RECEIPT ROLL)
            </button>
          </div>
        ) : (
          FORMAT_CATEGORIES.map((category: FormatCategoryGroup) => {
            const isCollapsed = collapsedCategories[category.id] ?? false;
            const hasActivePreset = category.presets.some((p) => p.id === aspectRatio);

            return (
              <div key={category.id} className="pt-1.5 first:pt-0">
                {/* ── COLLAPSIBLE SECTION HEADER ── */}
                <button
                  type="button"
                  onClick={() => toggleCategory(category.id)}
                  aria-expanded={!isCollapsed}
                  data-testid={`category-header-${category.id}`}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left hover:bg-white/5 transition-colors group cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold tracking-widest text-gray-300 group-hover:text-white uppercase">
                      {category.title}
                    </span>
                    <span className="font-mono text-[9px] text-gray-400">
                      ({category.presets.length})
                    </span>
                    {hasActivePreset && (
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                    )}
                  </div>

                  <svg
                    className={`w-3.5 h-3.5 text-gray-400 group-hover:text-white transition-transform duration-200 ${
                      isCollapsed ? '-rotate-90' : 'rotate-0'
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {/* ── SECTION OPTIONS ── */}
                {!isCollapsed && (
                  <div className="mt-1 space-y-1 pb-1">
                    {category.presets.map((preset) => {
                      const isActive = aspectRatio === preset.id;
                      const numericAR = getPreviewNumericRatio(preset);

                      // If preset is Custom, render custom inputs
                      if (preset.id === 'custom') {
                        return (
                          <div
                            key="custom"
                            className={`p-2.5 rounded-xl border transition-all duration-150 ${
                              isActive
                                ? 'bg-white/10 border-amber-400/60 shadow-inner'
                                : 'bg-black/30 border-white/10 hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2.5">
                                <GeometricFramePreview
                                  ratio={customValidation.numericRatio}
                                  isSelected={isActive}
                                />
                                <div>
                                  <div className="font-mono text-xs font-bold text-white flex items-center gap-1.5">
                                    <span>Custom Ratio</span>
                                    <span className="text-[10px] text-amber-300 font-normal">
                                      ({customValidation.formattedRatio})
                                    </span>
                                  </div>
                                  <div className="text-[9px] text-gray-400">
                                    Width × Height pixel frame
                                  </div>
                                </div>
                              </div>

                              {isActive && (
                                <span className="text-amber-400 font-mono text-[10px] font-bold">
                                  ✓ ACTIVE
                                </span>
                              )}
                            </div>

                            {/* Dimensions Inputs */}
                            <div className="grid grid-cols-2 gap-2 mt-2">
                              <div>
                                <label className="block font-mono text-[8px] text-gray-400 uppercase tracking-wider mb-0.5">
                                  Width (px)
                                </label>
                                <input
                                  type="number"
                                  min={10}
                                  max={8000}
                                  value={customW}
                                  onChange={(e) => setCustomW(e.target.value)}
                                  data-testid="custom-width-input"
                                  className="w-full bg-black/60 border border-white/20 rounded px-2 py-1 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                                  placeholder="1920"
                                />
                              </div>
                              <div>
                                <label className="block font-mono text-[8px] text-gray-400 uppercase tracking-wider mb-0.5">
                                  Height (px)
                                </label>
                                <input
                                  type="number"
                                  min={10}
                                  max={8000}
                                  value={customH}
                                  onChange={(e) => setCustomH(e.target.value)}
                                  data-testid="custom-height-input"
                                  className="w-full bg-black/60 border border-white/20 rounded px-2 py-1 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                                  placeholder="1080"
                                />
                              </div>
                            </div>

                            {/* Validation warning */}
                            {!customValidation.valid && (
                              <div className="text-[9px] text-red-400 mt-1.5 font-mono">
                                ⚠ {customValidation.error}
                              </div>
                            )}

                            {/* Apply Button */}
                            <button
                              type="button"
                              onClick={handleApplyCustom}
                              disabled={!customValidation.valid}
                              data-testid="custom-apply-btn"
                              className={`w-full mt-2 py-1.5 rounded font-mono text-[10px] font-bold tracking-wider uppercase transition-all duration-150 cursor-pointer ${
                                customValidation.valid
                                  ? 'bg-amber-400 hover:bg-amber-300 text-black shadow-md'
                                  : 'bg-white/10 text-gray-400 cursor-not-allowed'
                              }`}
                            >
                              Apply Custom Frame ({customValidation.formattedRatio})
                            </button>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          onClick={() => handleSelectPreset(preset.id)}
                          data-testid={`ratio-${preset.id.replace(/[:.]/g, '-')}`}
                          className={`w-full group flex items-center justify-between p-2 rounded-xl border text-left transition-all duration-150 cursor-pointer min-h-[44px] ${
                            isActive
                              ? 'bg-white/15 border-amber-400 text-white shadow-[0_0_12px_rgba(251,191,36,0.15)]'
                              : 'bg-white/[0.03] border-white/5 hover:bg-white/[0.08] hover:border-white/20 text-gray-300 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {/* Miniature geometric frame preview */}
                            <GeometricFramePreview
                              ratio={numericAR}
                              isSelected={isActive}
                            />

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-white tracking-wider">
                                  {preset.ratio}
                                </span>
                                <span className="text-[11px] font-medium text-gray-300 group-hover:text-white truncate">
                                  {preset.name}
                                </span>
                              </div>

                              {preset.subtitle && (
                                <div className="text-[9px] text-amber-300/90 font-mono tracking-tight mt-0.5">
                                  {preset.subtitle}
                                </div>
                              )}
                              {!preset.subtitle && preset.description && (
                                <div className="text-[9px] text-gray-400 truncate mt-0.5">
                                  {preset.description}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Selected Indicator */}
                          <div className="shrink-0 pl-2">
                            {isActive ? (
                              <div className="w-5 h-5 rounded-full bg-amber-400 text-black flex items-center justify-center font-bold text-[10px] shadow-sm">
                                ✓
                              </div>
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-white/20 group-hover:border-white/40" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ── FOOTER DIGICAM COMPATIBILITY NOTE ── */}
      <div className="p-2.5 bg-black/60 border-t border-white/10 shrink-0 flex items-center justify-between text-[9px] font-mono text-gray-400">
        <span>Framing Guide · Real Center Crop</span>
        {isFormatLocked && (
          <button
            type="button"
            onClick={unlockFormat}
            className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
          >
            Reset to Digicam Default
          </button>
        )}
      </div>
    </div>
  );
};
