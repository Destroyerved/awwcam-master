import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';
import { CRT_PHOSPHOR_OPTIONS } from '../../photoModes/crt';
import {
  ONE_BIT_PALETTE_OPTIONS,
  ONE_BIT_MATRIX_OPTIONS,
} from '../../photoModes/oneBit';
import {
  NIGHT_VISION_PHOSPHOR_OPTIONS,
  NIGHT_VISION_MASK_OPTIONS,
} from '../../photoModes/nightVision';
import { DEPTH_RAMP_OPTIONS } from '../../photoModes/depthMap';
import { BLOB_TARGET_LIMITS } from '../../photoModes/blobTracker';
import { RECEIPT_PAPER_OPTIONS } from '../../photoModes/receiptPaper';

export interface PhotoModeControlsProps {
  className?: string;
}

interface InstrumentSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  onChange: (val: number) => void;
}

const InstrumentSlider: FC<InstrumentSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  displayValue,
  onChange,
}) => {
  return (
    <div className="w-full flex items-center justify-between text-[9px] font-mono tracking-hud gap-2 py-0.5">
      <span className="text-gray-400 font-bold uppercase w-20 sm:w-24 truncate">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        id={id}
        data-testid={id}
        aria-label={label}
        className="flex-1 h-1 bg-gray-800 rounded-none appearance-none cursor-pointer accent-gray-200 outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
      />
      <span className="text-accent font-bold tabular-nums w-10 sm:w-12 text-right">{displayValue}</span>
    </div>
  );
};

export const PhotoModeControls: FC<PhotoModeControlsProps> = ({ className = '' }) => {
  const {
    activePhotoModeId,
    crtPhosphor,
    setCrtPhosphor,
    crtIntensity,
    setCrtIntensity,
    crtBarrelDistortion,
    setCrtBarrelDistortion,
    crtScanlineStrength,
    setCrtScanlineStrength,
    crtAberration,
    setCrtAberration,
    crtBloom,
    setCrtBloom,
    crtJitter,
    setCrtJitter,
    crtEnableBloom,
    setCrtEnableBloom,
    crtEnableAberration,
    setCrtEnableAberration,

    oneBitThreshold,
    setOneBitThreshold,
    oneBitContrast,
    setOneBitContrast,
    oneBitDitherSize,
    setOneBitDitherSize,
    oneBitMatrix,
    setOneBitMatrix,
    oneBitPalette,
    setOneBitPalette,
    oneBitIntensity,
    setOneBitIntensity,

    nightVisionPhosphor,
    setNightVisionPhosphor,
    nightVisionMask,
    setNightVisionMask,
    nightVisionGain,
    setNightVisionGain,
    nightVisionNoise,
    setNightVisionNoise,
    nightVisionBloom,
    setNightVisionBloom,
    nightVisionHexGrid,
    setNightVisionHexGrid,

    depthRamp,
    setDepthRamp,
    depthStrength,
    setDepthStrength,
    depthEdge,
    setDepthEdge,
    depthInvert,
    setDepthInvert,

    blobSensitivity,
    setBlobSensitivity,
    blobMaxTargets,
    setBlobMaxTargets,
    blobShowReticle,
    setBlobShowReticle,
    blobShowTrails,
    setBlobShowTrails,

    datamoshIntensity,
    setDatamoshIntensity,
    datamoshMotion,
    setDatamoshMotion,
    datamoshBands,
    setDatamoshBands,
    datamoshChannels,
    setDatamoshChannels,
    datamoshPersistence,
    setDatamoshPersistence,

    receiptContrast,
    setReceiptContrast,
    receiptPaperTone,
    setReceiptPaperTone,
    receiptTearAmount,
    setReceiptTearAmount,

    resetCurrentPhotoModeSettings,
  } = useFilterStore();

  const mode = getPhotoModeById(activePhotoModeId);

  // If mode is 'none', hide all controls completely (zero empty box)
  if (mode.id === 'none') {
    return null;
  }

  return (
    <div
      data-testid="photo-mode-controls"
      className={`w-full max-w-lg mx-auto p-2 sm:p-2.5 bg-gray-950/85 backdrop-blur-md border border-gray-800 shadow-scrim flex flex-col space-y-1.5 pointer-events-auto select-none ${className}`}
    >
      {/* Active Mode Header & Reset Action */}
      <div className="flex items-center justify-between border-b border-gray-800/80 pb-1 px-0.5">
        <div className="flex items-center space-x-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block shadow-sm" aria-hidden="true" />
          <span className="hud-label text-[11px] sm:text-xs tracking-hud uppercase text-gray-100 font-bold leading-none">
            {mode.shortLabel || mode.name || mode.label}
          </span>
          <span className="text-[8px] font-mono text-gray-500 uppercase px-1 py-0.2 bg-gray-900 border border-gray-800">
            {mode.category}
          </span>
        </div>

        <button
          type="button"
          onClick={resetCurrentPhotoModeSettings}
          data-testid="mode-reset-btn"
          title={`Reset ${mode.name || mode.label} mode settings`}
          className="px-1.5 py-0.5 text-[8px] font-mono text-gray-400 hover:text-white border border-gray-800 hover:border-gray-600 bg-gray-900 transition-fade-120 uppercase cursor-pointer"
        >
          RESET
        </button>
      </div>

      {/* ── 1. CRT Controls ───────────────────────────────────────────────── */}
      {mode.id === 'crt' && (
        <div data-testid="crt-controls" className="space-y-1">
          {/* Phosphor Swatch Selector */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              PHOSPHOR
            </span>
            <div className="flex items-center space-x-1">
              {CRT_PHOSPHOR_OPTIONS.map((opt) => {
                const isSelected = crtPhosphor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCrtPhosphor(opt.id)}
                    data-testid={`crt-phosphor-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <InstrumentSlider
            id="crt-intensity"
            label="INTENSITY"
            value={Math.round(crtIntensity * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(crtIntensity * 100)}%`}
            onChange={(val) => setCrtIntensity(val / 100)}
          />

          <InstrumentSlider
            id="crt-barrel-distortion"
            label="BARREL"
            value={Math.round(crtBarrelDistortion * 500)}
            min={0}
            max={100}
            displayValue={`${(crtBarrelDistortion * 100).toFixed(1)}%`}
            onChange={(val) => setCrtBarrelDistortion(val / 500)}
          />

          <InstrumentSlider
            id="crt-scanline-strength"
            label="SCAN"
            value={Math.round(crtScanlineStrength * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(crtScanlineStrength * 100)}%`}
            onChange={(val) => setCrtScanlineStrength(val / 100)}
          />

          <InstrumentSlider
            id="crt-aberration"
            label="CHROMA"
            value={Math.round(crtAberration * 5000)}
            min={0}
            max={100}
            displayValue={`${(crtAberration * 1000).toFixed(1)}px`}
            onChange={(val) => setCrtAberration(val / 5000)}
          />

          <InstrumentSlider
            id="crt-bloom"
            label="GLOW"
            value={Math.round(crtBloom * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(crtBloom * 100)}%`}
            onChange={(val) => setCrtBloom(val / 100)}
          />

          <InstrumentSlider
            id="crt-jitter"
            label="JITTER"
            value={Math.round(crtJitter * 2000)}
            min={0}
            max={100}
            displayValue={`${(crtJitter * 1000).toFixed(1)}`}
            onChange={(val) => setCrtJitter(val / 2000)}
          />

          <div className="flex items-center space-x-1.5 pt-1 border-t border-gray-900">
            <button
              type="button"
              onClick={() => setCrtEnableBloom(!crtEnableBloom)}
              data-testid="crt-toggle-bloom"
              aria-pressed={crtEnableBloom}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                crtEnableBloom
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              GLOW: {crtEnableBloom ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setCrtEnableAberration(!crtEnableAberration)}
              data-testid="crt-toggle-aberration"
              aria-pressed={crtEnableAberration}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                crtEnableAberration
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              CHROMA: {crtEnableAberration ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── 2. 1-BIT Controls ─────────────────────────────────────────────── */}
      {mode.id === '1-bit' && (
        <div data-testid="onebit-controls" className="space-y-1">
          {/* Palette Swatch Selector */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              PALETTE
            </span>
            <div className="flex items-center space-x-1">
              {ONE_BIT_PALETTE_OPTIONS.map((opt) => {
                const isSelected = oneBitPalette === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOneBitPalette(opt.id)}
                    data-testid={`onebit-palette-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full border border-gray-700"
                      style={{ backgroundColor: opt.paperHex }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dither Matrix Size Switcher */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              PATTERN
            </span>
            <div className="flex items-center space-x-1">
              {ONE_BIT_MATRIX_OPTIONS.map((opt) => {
                const isSelected = oneBitMatrix === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOneBitMatrix(opt.id)}
                    data-testid={`onebit-matrix-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`px-2 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    {opt.id === '8x8' ? 'BAYER 8×8' : 'BAYER 4×4'}
                  </button>
                );
              })}
            </div>
          </div>

          <InstrumentSlider
            id="onebit-threshold"
            label="THRESH"
            value={Math.round(oneBitThreshold * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(oneBitThreshold * 100)}%`}
            onChange={(val) => setOneBitThreshold(val / 100)}
          />

          <InstrumentSlider
            id="onebit-contrast"
            label="CONTRAST"
            value={Math.round(oneBitContrast * 100)}
            min={50}
            max={200}
            step={5}
            displayValue={`${oneBitContrast.toFixed(2)}x`}
            onChange={(val) => setOneBitContrast(val / 100)}
          />

          <InstrumentSlider
            id="onebit-dither-size"
            label="DITHER"
            value={oneBitDitherSize}
            min={1}
            max={8}
            displayValue={`${oneBitDitherSize}px`}
            onChange={(val) => setOneBitDitherSize(val)}
          />

          <InstrumentSlider
            id="onebit-intensity"
            label="INTENSITY"
            value={Math.round(oneBitIntensity * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(oneBitIntensity * 100)}%`}
            onChange={(val) => setOneBitIntensity(val / 100)}
          />
        </div>
      )}

      {/* ── 3. Night Vision Controls ─────────────────────────────────────── */}
      {(mode.id === 'night-vision' || mode.id === 'night_vision') && (
        <div data-testid="night-vision-controls" className="space-y-1">
          {/* Phosphor Swatches */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              PHOSPHOR
            </span>
            <div className="flex items-center space-x-1">
              {NIGHT_VISION_PHOSPHOR_OPTIONS.map((opt) => {
                const isSelected = nightVisionPhosphor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNightVisionPhosphor(opt.id)}
                    data-testid={`nv-phosphor-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: opt.dotColor }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Goggle Mask Mode */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              MASK
            </span>
            <div className="flex items-center space-x-1">
              {NIGHT_VISION_MASK_OPTIONS.map((opt) => {
                const isSelected = nightVisionMask === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNightVisionMask(opt.id)}
                    data-testid={`nv-mask-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <InstrumentSlider
            id="nv-gain"
            label="GAIN"
            value={Math.round(nightVisionGain * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(nightVisionGain * 100)}%`}
            onChange={(val) => setNightVisionGain(val / 100)}
          />

          <InstrumentSlider
            id="nv-noise"
            label="GRAIN"
            value={Math.round(nightVisionNoise * 100)}
            min={0}
            max={50}
            displayValue={`${Math.round(nightVisionNoise * 100)}%`}
            onChange={(val) => setNightVisionNoise(val / 100)}
          />

          <div className="flex items-center space-x-1.5 pt-1 border-t border-gray-900">
            <button
              type="button"
              onClick={() => setNightVisionBloom(!nightVisionBloom)}
              data-testid="nv-toggle-bloom"
              aria-pressed={nightVisionBloom}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                nightVisionBloom
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              GLOW: {nightVisionBloom ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setNightVisionHexGrid(!nightVisionHexGrid)}
              data-testid="nv-toggle-hexgrid"
              aria-pressed={nightVisionHexGrid}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                nightVisionHexGrid
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              HUD: {nightVisionHexGrid ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── 4. Receipt Paper Controls ─────────────────────────────────────── */}
      {mode.id === 'receipt' && (
        <div data-testid="receipt-controls" className="space-y-1">
          {/* Paper Tone Swatches */}
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              PAPER
            </span>
            <div className="flex items-center space-x-1">
              {RECEIPT_PAPER_OPTIONS.map((opt) => {
                const isSelected = receiptPaperTone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReceiptPaperTone(opt.id)}
                    data-testid={`receipt-tone-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full border border-gray-700"
                      style={{ backgroundColor: opt.hex }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <InstrumentSlider
            id="receipt-contrast"
            label="INK"
            value={Math.round(receiptContrast * 100)}
            min={50}
            max={200}
            step={5}
            displayValue={`${receiptContrast.toFixed(2)}x`}
            onChange={(val) => setReceiptContrast(val / 100)}
          />

          <InstrumentSlider
            id="receipt-tear"
            label="TEAR"
            value={Math.round(receiptTearAmount * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(receiptTearAmount * 100)}%`}
            onChange={(val) => setReceiptTearAmount(val / 100)}
          />

          <div className="flex items-center justify-between px-0.5 pt-1 border-t border-gray-900">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              STAMP
            </span>
            <span className="px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase bg-gray-100 text-gray-950 font-bold border border-gray-100">
              3:7 TALL PRINT
            </span>
          </div>
        </div>
      )}

      {/* ── 5. Depth Map Controls ─────────────────────────────────────────── */}
      {mode.id === 'depth-map' && (
        <div data-testid="depth-map-controls" className="space-y-1">
          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              RAMP
            </span>
            <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar">
              {DEPTH_RAMP_OPTIONS.map((opt) => {
                const isSelected = depthRamp === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDepthRamp(opt.id)}
                    data-testid={`depth-ramp-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`px-1.5 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <InstrumentSlider
            id="depth-strength"
            label="DEPTH"
            value={Math.round(depthStrength * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(depthStrength * 100)}%`}
            onChange={(val) => setDepthStrength(val / 100)}
          />

          <InstrumentSlider
            id="depth-edge"
            label="EDGE"
            value={Math.round(depthEdge * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(depthEdge * 100)}%`}
            onChange={(val) => setDepthEdge(val / 100)}
          />

          <div className="flex items-center justify-between px-0.5 pt-1 border-t border-gray-900">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              INVERT
            </span>
            <button
              type="button"
              onClick={() => setDepthInvert(!depthInvert)}
              data-testid="depth-toggle-invert"
              aria-pressed={depthInvert}
              className={`px-2 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                depthInvert
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              {depthInvert ? 'INVERTED' : 'STANDARD'}
            </button>
          </div>
        </div>
      )}

      {/* ── 6. Blob Tracking Controls ─────────────────────────────────────── */}
      {(mode.id === 'blob-tracking' || mode.id === 'blob_tracking') && (
        <div data-testid="blob-tracker-controls" className="space-y-1">
          <InstrumentSlider
            id="blob-sensitivity"
            label="SENSITIVITY"
            value={blobSensitivity}
            min={10}
            max={60}
            displayValue={`${blobSensitivity}`}
            onChange={(val) => setBlobSensitivity(val)}
          />

          <div className="flex items-center justify-between px-0.5 py-0.5">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              TRACKING
            </span>
            <div className="flex items-center space-x-1">
              {BLOB_TARGET_LIMITS.map((limit) => {
                const isSelected = blobMaxTargets === limit;
                return (
                  <button
                    key={limit}
                    type="button"
                    onClick={() => setBlobMaxTargets(limit)}
                    data-testid={`blob-targets-${limit}`}
                    aria-pressed={isSelected}
                    className={`px-2 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                      isSelected
                        ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                        : 'bg-transparent text-gray-400 border-gray-800 hover:border-gray-700'
                    }`}
                  >
                    {limit}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center space-x-1.5 pt-1 border-t border-gray-900">
            <button
              type="button"
              onClick={() => setBlobShowReticle(!blobShowReticle)}
              data-testid="blob-toggle-reticle"
              aria-pressed={blobShowReticle}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                blobShowReticle
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              RETICLE: {blobShowReticle ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setBlobShowTrails(!blobShowTrails)}
              data-testid="blob-toggle-trails"
              aria-pressed={blobShowTrails}
              className={`flex-1 py-1 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                blobShowTrails
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              TRAILS: {blobShowTrails ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── 7. Datamosh Controls ─────────────────────────────────────────── */}
      {mode.id === 'datamosh' && (
        <div data-testid="datamosh-controls" className="space-y-1">
          <InstrumentSlider
            id="datamosh-intensity"
            label="DISTORT"
            value={Math.round(datamoshIntensity * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(datamoshIntensity * 100)}%`}
            onChange={(val) => setDatamoshIntensity(val / 100)}
          />

          <InstrumentSlider
            id="datamosh-motion"
            label="MOTION"
            value={Math.round(datamoshMotion * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(datamoshMotion * 100)}%`}
            onChange={(val) => setDatamoshMotion(val / 100)}
          />

          <InstrumentSlider
            id="datamosh-bands"
            label="BANDS"
            value={Math.round(datamoshBands * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(datamoshBands * 100)}%`}
            onChange={(val) => setDatamoshBands(val / 100)}
          />

          <InstrumentSlider
            id="datamosh-persistence"
            label="PERSIST"
            value={Math.round(datamoshPersistence * 100)}
            min={0}
            max={100}
            displayValue={`${Math.round(datamoshPersistence * 100)}%`}
            onChange={(val) => setDatamoshPersistence(val / 100)}
          />

          <div className="flex items-center justify-between px-0.5 pt-1 border-t border-gray-900">
            <span className="hud-label text-[9px] tracking-hud uppercase text-gray-400 font-bold">
              CHANNELS
            </span>
            <button
              type="button"
              onClick={() => setDatamoshChannels(!datamoshChannels)}
              data-testid="datamosh-toggle-channels"
              aria-pressed={datamoshChannels}
              className={`px-2 py-0.5 text-[8px] sm:text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
                datamoshChannels
                  ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              RGB: {datamoshChannels ? 'SPLIT' : 'SYNC'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
