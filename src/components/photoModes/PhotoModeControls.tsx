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
import { Slider } from '../common/Slider';

export interface PhotoModeControlsProps {
  className?: string;
}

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
    crtScanlineDensity,
    setCrtScanlineDensity,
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
    blobSensitivity,
    setBlobSensitivity,
    blobMaxTargets,
    setBlobMaxTargets,
    datamoshIntensity,
    setDatamoshIntensity,
    receiptContrast,
    setReceiptContrast,
    receiptPaperTone,
    setReceiptPaperTone,
    receiptTearAmount,
    setReceiptTearAmount,
  } = useFilterStore();

  const mode = getPhotoModeById(activePhotoModeId);

  // If mode is 'none', no controls are shown
  if (mode.id === 'none') {
    return null;
  }

  return (
    <div
      data-testid="photo-mode-controls"
      className={`w-full max-w-xl mx-auto p-2 bg-gray-950/90 border border-gray-800 shadow-scrim flex flex-col space-y-2 pointer-events-auto ${className}`}
    >
      {/* Active Mode Header */}
      <div className="flex items-center justify-between border-b border-gray-800/80 pb-1.5 px-1">
        <div className="flex flex-col">
          <span className="hud-label text-[8px] text-gray-500 font-mono tracking-widest leading-none">
            MODE
          </span>
          <div className="flex items-center space-x-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block shadow-sm" />
            <span className="hud-label text-xs tracking-hud uppercase text-gray-100 font-bold leading-none">
              {mode.name || mode.label}
            </span>
          </div>
        </div>
        <span className="font-mono text-[9px] text-gray-400 border border-gray-800 px-1.5 py-0.5 bg-gray-900/50">
          {mode.category.toUpperCase()}
        </span>
      </div>

      {/* ── CRT Controls ─────────────────────────────────────────────────── */}
      {mode.id === 'crt' && (
        <div data-testid="crt-controls" className="space-y-2">
          {/* Phosphor Swatch Selector */}
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              PHOSPHOR TUBE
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
                    className={`flex items-center space-x-1 px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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

          <Slider
            id="crt-intensity"
            label="CRT INTENSITY"
            value={Math.round(crtIntensity * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(crtIntensity * 100)}%`}
            onChange={(val) => setCrtIntensity(val / 100)}
          />

          <Slider
            id="crt-barrel-distortion"
            label="BARREL CURVATURE"
            value={Math.round(crtBarrelDistortion * 500)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${(crtBarrelDistortion * 100).toFixed(1)}%`}
            onChange={(val) => setCrtBarrelDistortion(val / 500)}
          />

          <Slider
            id="crt-scanline-strength"
            label="SCANLINE STRENGTH"
            value={Math.round(crtScanlineStrength * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(crtScanlineStrength * 100)}%`}
            onChange={(val) => setCrtScanlineStrength(val / 100)}
          />

          <Slider
            id="crt-scanlines"
            label="SCANLINE DENSITY"
            value={Math.round(crtScanlineDensity * 50)}
            min={10}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(crtScanlineDensity * 100)}%`}
            onChange={(val) => setCrtScanlineDensity(val / 50)}
          />

          <Slider
            id="crt-aberration"
            label="RGB ABERRATION"
            value={Math.round(crtAberration * 5000)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${(crtAberration * 1000).toFixed(1)}px`}
            onChange={(val) => setCrtAberration(val / 5000)}
          />

          <Slider
            id="crt-bloom"
            label="PHOSPHOR BLOOM"
            value={Math.round(crtBloom * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(crtBloom * 100)}%`}
            onChange={(val) => setCrtBloom(val / 100)}
          />

          <Slider
            id="crt-jitter"
            label="SIGNAL JITTER"
            value={Math.round(crtJitter * 2000)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${(crtJitter * 1000).toFixed(1)}`}
            onChange={(val) => setCrtJitter(val / 2000)}
          />

          <div className="flex items-center space-x-2 pt-1 border-t border-gray-900 px-1">
            <button
              type="button"
              onClick={() => setCrtEnableBloom(!crtEnableBloom)}
              data-testid="crt-toggle-bloom"
              aria-pressed={crtEnableBloom}
              className={`flex-1 py-1 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 ${
                crtEnableBloom
                  ? 'bg-gray-200 text-gray-950 border-gray-200 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800'
              }`}
            >
              BLOOM: {crtEnableBloom ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setCrtEnableAberration(!crtEnableAberration)}
              data-testid="crt-toggle-aberration"
              aria-pressed={crtEnableAberration}
              className={`flex-1 py-1 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 ${
                crtEnableAberration
                  ? 'bg-gray-200 text-gray-950 border-gray-200 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800'
              }`}
            >
              ABERRATION: {crtEnableAberration ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}


      {/* ── 1-BIT Controls ───────────────────────────────────────────────── */}
      {mode.id === '1-bit' && (
        <div data-testid="onebit-controls" className="space-y-2">
          {/* Palette Swatch Selector */}
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              PAPER & INK TINT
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
                    className={`flex items-center space-x-1 px-1.5 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              BAYER MATRIX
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
                    className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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

          {/* Threshold Bias */}
          <Slider
            id="onebit-threshold"
            label="THRESHOLD BIAS"
            value={Math.round(oneBitThreshold * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(oneBitThreshold * 100)}%`}
            onChange={(val) => setOneBitThreshold(val / 100)}
          />

          {/* Contrast */}
          <Slider
            id="onebit-contrast"
            label="CONTRAST MULTIPLIER"
            value={Math.round(oneBitContrast * 100)}
            min={50}
            max={200}
            step={5}
            unit="%"
            displayValue={`${(oneBitContrast).toFixed(2)}x`}
            onChange={(val) => setOneBitContrast(val / 100)}
          />

          {/* Dither Cell Size */}
          <Slider
            id="onebit-dither-size"
            label="DITHER CELL SIZE"
            value={oneBitDitherSize}
            min={1}
            max={8}
            step={1}
            unit="px"
            displayValue={`${oneBitDitherSize}px`}
            onChange={(val) => setOneBitDitherSize(val)}
          />

          {/* Intensity */}
          <Slider
            id="onebit-intensity"
            label="1-BIT INTENSITY"
            value={Math.round(oneBitIntensity * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(oneBitIntensity * 100)}%`}
            onChange={(val) => setOneBitIntensity(val / 100)}
          />
        </div>
      )}


      {/* ── Night Vision Controls ────────────────────────────────────────── */}
      {(mode.id === 'night-vision' || mode.id === 'night_vision') && (
        <div data-testid="night-vision-controls" className="space-y-2">
          {/* Phosphor Swatches */}
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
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
                    className={`flex items-center space-x-1 px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              GOGGLE MASK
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
                    className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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

          <Slider
            id="nv-gain"
            label="SENSOR GAIN"
            value={Math.round(nightVisionGain * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(nightVisionGain * 100)}%`}
            onChange={(val) => setNightVisionGain(val / 100)}
          />

          <Slider
            id="nv-noise"
            label="TUBE NOISE"
            value={Math.round(nightVisionNoise * 100)}
            min={0}
            max={50}
            step={1}
            unit="%"
            displayValue={`${Math.round(nightVisionNoise * 100)}%`}
            onChange={(val) => setNightVisionNoise(val / 100)}
          />

          <div className="flex items-center space-x-2 pt-1 border-t border-gray-900 px-1">
            <button
              type="button"
              onClick={() => setNightVisionBloom(!nightVisionBloom)}
              data-testid="nv-toggle-bloom"
              aria-pressed={nightVisionBloom}
              className={`flex-1 py-1 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 ${
                nightVisionBloom
                  ? 'bg-gray-200 text-gray-950 border-gray-200 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800'
              }`}
            >
              BLOOM: {nightVisionBloom ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setNightVisionHexGrid(!nightVisionHexGrid)}
              data-testid="nv-toggle-hexgrid"
              aria-pressed={nightVisionHexGrid}
              className={`flex-1 py-1 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 ${
                nightVisionHexGrid
                  ? 'bg-gray-200 text-gray-950 border-gray-200 font-bold'
                  : 'bg-transparent text-gray-500 border-gray-800'
              }`}
            >
              MCP GRID: {nightVisionHexGrid ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── Receipt Paper Controls ───────────────────────────────────────── */}
      {mode.id === 'receipt' && (
        <div data-testid="receipt-controls" className="space-y-2">
          {/* Paper Tone Swatches */}
          <div className="flex items-center justify-between px-1">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              PAPER TONE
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
                    className={`flex items-center space-x-1 px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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

          {/* Contrast Slider */}
          <Slider
            id="receipt-contrast"
            label="THERMAL CONTRAST"
            value={Math.round(receiptContrast * 100)}
            min={50}
            max={200}
            step={5}
            unit="%"
            displayValue={`${(receiptContrast).toFixed(2)}x`}
            onChange={(val) => setReceiptContrast(val / 100)}
          />

          {/* Tear Amount Slider */}
          <Slider
            id="receipt-tear"
            label="TEAR AMOUNT"
            value={Math.round(receiptTearAmount * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(receiptTearAmount * 100)}%`}
            onChange={(val) => setReceiptTearAmount(val / 100)}
          />

          <div className="flex items-center justify-between px-1 pt-1 border-t border-gray-900">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              ROLL ASPECT
            </span>
            <span className="px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase bg-gray-200 text-gray-950 font-bold border border-gray-200">
              3:7 TALL PRINT
            </span>
          </div>
        </div>
      )}

      {/* ── Depth Map Controls ───────────────────────────────────────────── */}
      {mode.id === 'depth-map' && (
        <div data-testid="depth-map-controls" className="space-y-2 px-1">
          <div className="flex items-center justify-between">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              COLOR RAMP
            </span>
            <div className="flex items-center space-x-1">
              {DEPTH_RAMP_OPTIONS.map((opt) => {
                const isSelected = depthRamp === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDepthRamp(opt.id)}
                    data-testid={`depth-ramp-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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
        </div>
      )}

      {/* ── Blob Tracking Controls ───────────────────────────────────────── */}
      {(mode.id === 'blob-tracking' || mode.id === 'blob_tracking') && (
        <div data-testid="blob-tracker-controls" className="space-y-2 px-1">
          <Slider
            id="blob-sensitivity"
            label="MOTION SENSITIVITY"
            value={blobSensitivity}
            min={10}
            max={60}
            step={1}
            displayValue={`${blobSensitivity}`}
            onChange={(val) => setBlobSensitivity(val)}
          />

          <div className="flex items-center justify-between">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
              MAX TARGETS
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
                    className={`px-2 py-0.5 text-[9px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer ${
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
        </div>
      )}

      {/* ── Datamosh Controls ────────────────────────────────────────────── */}
      {mode.id === 'datamosh' && (
        <div data-testid="datamosh-controls" className="space-y-2 px-1">
          <Slider
            id="datamosh-intensity"
            label="GLITCH INTENSITY"
            value={Math.round(datamoshIntensity * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            displayValue={`${Math.round(datamoshIntensity * 100)}%`}
            onChange={(val) => setDatamoshIntensity(val / 100)}
          />
        </div>
      )}
    </div>
  );
};
