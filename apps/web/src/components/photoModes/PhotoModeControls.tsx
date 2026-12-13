import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';
import {
  CRT_PHOSPHOR_OPTIONS,
  type CrtPhosphorType,
  CRT_DEFAULTS,
} from '../../photoModes/crt';
import {
  ONE_BIT_PALETTE_OPTIONS,
  ONE_BIT_MATRIX_OPTIONS,
  type OneBitMatrixType,
  type OneBitPaletteType,
  ONE_BIT_DEFAULTS,
} from '../../photoModes/oneBit';
import {
  NIGHT_VISION_PHOSPHOR_OPTIONS,
  NIGHT_VISION_MASK_OPTIONS,
  type NightVisionPhosphorType,
  type NightVisionMaskType,
} from '../../photoModes/nightVision';
import {
  DEPTH_RAMP_OPTIONS,
  type DepthRampType,
} from '../../photoModes/depthMap';
import { BLOB_TARGET_LIMITS } from '../../photoModes/blobTracker';
import {
  RECEIPT_PAPER_OPTIONS,
  type ReceiptPaperTone,
} from '../../photoModes/receiptPaper';
import { PhotoModeSlider, PhotoModeToggle, PhotoModeOptionGroup } from './PhotoModeControl';

export interface PhotoModeControlsProps {
  className?: string;
}

export const PhotoModeControls: FC<PhotoModeControlsProps> = ({ className = '' }) => {
  const {
    activePhotoModeId,
    // CRT
    crtPhosphor,
    setCrtPhosphor,
    crtIntensity,
    setCrtIntensity,
    crtBarrelDistortion,
    setCrtBarrelDistortion,
    crtScanlineDensity,
    setCrtScanlineDensity,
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
    // 1-BIT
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
    // NIGHT VISION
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
    // RECEIPT
    receiptPaperTone,
    setReceiptPaperTone,
    receiptContrast,
    setReceiptContrast,
    receiptTearAmount,
    setReceiptTearAmount,
    receiptDither,
    setReceiptDither,
    receiptStamp,
    setReceiptStamp,
    // DEPTH
    depthRamp,
    setDepthRamp,
    depthStrength,
    setDepthStrength,
    depthEdge,
    setDepthEdge,
    depthInvert,
    setDepthInvert,
    // BLOB
    blobSensitivity,
    setBlobSensitivity,
    blobMaxTargets,
    setBlobMaxTargets,
    blobShowReticle,
    setBlobShowReticle,
    blobShowTrails,
    setBlobShowTrails,
    // DATA MOSH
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
  } = useFilterStore();

  if (!activePhotoModeId || activePhotoModeId === 'none') {
    return null;
  }

  const mode = getPhotoModeById(activePhotoModeId);

  const handleReset = () => {
    if (activePhotoModeId === 'crt') {
      setCrtIntensity(CRT_DEFAULTS.intensity);
      setCrtBarrelDistortion(CRT_DEFAULTS.barrelDistortion);
      setCrtScanlineStrength(CRT_DEFAULTS.scanlineStrength);
      setCrtScanlineDensity(CRT_DEFAULTS.scanlineDensity);
      setCrtAberration(CRT_DEFAULTS.chromaticAberration);
      setCrtBloom(CRT_DEFAULTS.bloom);
      setCrtJitter(CRT_DEFAULTS.jitter);
      setCrtPhosphor('green');
      setCrtEnableBloom(true);
      setCrtEnableAberration(true);
    } else if (activePhotoModeId === '1-bit') {
      setOneBitThreshold(ONE_BIT_DEFAULTS.threshold);
      setOneBitContrast(ONE_BIT_DEFAULTS.contrast);
      setOneBitDitherSize(ONE_BIT_DEFAULTS.ditherSize);
      setOneBitMatrix('8x8');
      setOneBitPalette('mono');
      setOneBitIntensity(1.0);
    } else if (activePhotoModeId === 'night-vision') {
      setNightVisionGain(0.75);
      setNightVisionNoise(0.18);
      setNightVisionBloom(true);
      setNightVisionHexGrid(true);
      setNightVisionPhosphor('green');
      setNightVisionMask('circle');
    } else if (activePhotoModeId === 'receipt') {
      setReceiptContrast(1.2);
      setReceiptPaperTone('cream');
      setReceiptTearAmount(0.3);
      setReceiptDither(1);
      setReceiptStamp(true);
    } else if (activePhotoModeId === 'depth-map') {
      setDepthStrength(1.0);
      setDepthEdge(0.4);
      setDepthInvert(false);
      setDepthRamp('turbo');
    } else if (activePhotoModeId === 'blob-tracking') {
      setBlobSensitivity(25);
      setBlobMaxTargets(5);
      setBlobShowReticle(true);
      setBlobShowTrails(true);
    } else if (activePhotoModeId === 'datamosh') {
      setDatamoshIntensity(0.5);
      setDatamoshMotion(0.6);
      setDatamoshBands(0.4);
      setDatamoshChannels(true);
      setDatamoshPersistence(0.7);
    }
  };

  return (
    <div
      data-testid="photo-mode-controls"
      className={`space-y-4 pt-3 border-t border-gray-800 ${className}`}
    >
      <div className="flex items-center justify-between border-b border-gray-800/80 pb-2">
        <span className="font-mono text-[10px] tracking-hud uppercase text-[#E8492A] font-bold">
          {mode.name} PARAMETERS
        </span>
        <button
          type="button"
          onClick={handleReset}
          data-testid="reset-photo-mode-params-btn"
          className="font-mono text-[9px] text-gray-400 hover:text-white uppercase tracking-widest border border-gray-800 px-2 py-0.5 hover:border-gray-600 transition-colors cursor-pointer"
        >
          <span data-testid="mode-reset-btn">RESET</span>
        </button>
      </div>

      {/* ── 1. CRT CONTROLS ────────────────────────────────────────── */}
      {activePhotoModeId === 'crt' && (
        <div data-testid="crt-controls" className="space-y-3">
          <PhotoModeOptionGroup label="PHOSPHOR EMISSION">
            {CRT_PHOSPHOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`crt-phosphor-${opt.id}`}
                onClick={() => setCrtPhosphor(opt.id as CrtPhosphorType)}
                className={`py-1 px-2.5 font-mono text-[9px] uppercase border flex items-center gap-1.5 transition-all ${
                  crtPhosphor === opt.id
                    ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                    : 'border-gray-800 text-gray-400 hover:border-gray-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: opt.dotColor }} />
                <span>{opt.label}</span>
              </button>
            ))}
          </PhotoModeOptionGroup>

          <PhotoModeSlider
            id="opt-crt-intensity"
            label="INTENSITY"
            value={Math.round(crtIntensity * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(crtIntensity * 100)}%`}
            onChange={(val) => setCrtIntensity(val / 100)}
          />

          <PhotoModeSlider
            id="opt-crt-barrel"
            label="BARREL"
            value={Math.round(crtBarrelDistortion * 500)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(crtBarrelDistortion * 500)}%`}
            onChange={(val) => setCrtBarrelDistortion(val / 500)}
          />

          <PhotoModeSlider
            id="opt-crt-scanlines"
            label="SCANLINES"
            value={Math.round(crtScanlineDensity * 100)}
            min={20}
            max={200}
            step={5}
            unit="%"
            displayValue={`${Math.round(crtScanlineDensity * 100)}%`}
            onChange={(val) => setCrtScanlineDensity(val / 100)}
          />

          <PhotoModeSlider
            id="opt-crt-chroma"
            label="CHROMA"
            value={Math.round(crtAberration * 5000)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(crtAberration * 5000)}%`}
            onChange={(val) => setCrtAberration(val / 5000)}
          />

          <PhotoModeSlider
            id="opt-crt-bloom"
            label="BLOOM"
            value={Math.round(crtBloom * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(crtBloom * 100)}%`}
            onChange={(val) => setCrtBloom(val / 100)}
          />

          <PhotoModeSlider
            id="opt-crt-jitter"
            label="JITTER"
            value={Math.round(crtJitter * 2000)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(crtJitter * 2000)}%`}
            onChange={(val) => setCrtJitter(val / 2000)}
          />

          <div className="grid grid-cols-2 gap-2 pt-1">
            <PhotoModeToggle
              id="toggle-crt-bloom"
              testId="crt-toggle-bloom"
              label="PHOSPHOR GLOW"
              enabled={crtEnableBloom}
              onToggle={() => setCrtEnableBloom(!crtEnableBloom)}
            />
            <PhotoModeToggle
              id="toggle-crt-aberration"
              testId="crt-toggle-aberration"
              label="RGB SPLIT"
              enabled={crtEnableAberration}
              onToggle={() => setCrtEnableAberration(!crtEnableAberration)}
            />
          </div>
        </div>
      )}

      {/* ── 2. 1-BIT CONTROLS ──────────────────────────────────────── */}
      {activePhotoModeId === '1-bit' && (
        <div data-testid="onebit-controls" className="space-y-3">
          <PhotoModeOptionGroup label="PATTERN">
            {ONE_BIT_MATRIX_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`onebit-matrix-${opt.id}`}
                onClick={() => setOneBitMatrix(opt.id as OneBitMatrixType)}
                className={`py-1 px-3 font-mono text-[9px] uppercase border transition-all ${
                  oneBitMatrix === opt.id
                    ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                    : 'border-gray-800 text-gray-400 hover:border-gray-700'
                }`}
              >
                BAYER {opt.label}
              </button>
            ))}
          </PhotoModeOptionGroup>

          <PhotoModeOptionGroup label="PALETTE TONE">
            {ONE_BIT_PALETTE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`onebit-palette-${opt.id}`}
                onClick={() => setOneBitPalette(opt.id as OneBitPaletteType)}
                className={`py-1 px-2.5 font-mono text-[9px] uppercase border flex items-center gap-1.5 transition-all ${
                  oneBitPalette === opt.id
                    ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                    : 'border-gray-800 text-gray-400 hover:border-gray-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: opt.paperHex }} />
                <span>{opt.label}</span>
              </button>
            ))}
          </PhotoModeOptionGroup>

          <PhotoModeSlider
            id="opt-1bit-threshold"
            label="THRESHOLD"
            value={Math.round(oneBitThreshold * 100)}
            min={10}
            max={90}
            unit="%"
            displayValue={`${Math.round(oneBitThreshold * 100)}%`}
            onChange={(val) => setOneBitThreshold(val / 100)}
          />

          <PhotoModeSlider
            id="opt-1bit-size"
            label="DITHER"
            value={oneBitDitherSize}
            min={1}
            max={6}
            step={1}
            displayValue={`${oneBitDitherSize}X`}
            onChange={(val) => setOneBitDitherSize(val)}
          />

          <PhotoModeSlider
            id="opt-1bit-contrast"
            label="CONTRAST"
            value={Math.round(oneBitContrast * 50)}
            min={25}
            max={100}
            unit="%"
            displayValue={`${Math.round(oneBitContrast * 50)}%`}
            onChange={(val) => setOneBitContrast(val / 50)}
          />

          <PhotoModeSlider
            id="opt-1bit-intensity"
            label="INTENSITY"
            value={Math.round(oneBitIntensity * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(oneBitIntensity * 100)}%`}
            onChange={(val) => setOneBitIntensity(val / 100)}
          />
        </div>
      )}

      {/* ── 3. NIGHT VISION CONTROLS ───────────────────────────────── */}
      {activePhotoModeId === 'night-vision' && (
        <div data-testid="night-vision-controls" className="space-y-3">
          <div data-testid="nv-controls" className="space-y-3">
            <PhotoModeOptionGroup label="PHOSPHOR SPECTRUM">
              {NIGHT_VISION_PHOSPHOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`nv-phosphor-${opt.id}`}
                  onClick={() => setNightVisionPhosphor(opt.id as NightVisionPhosphorType)}
                  className={`py-1 px-2.5 font-mono text-[9px] uppercase border flex items-center gap-1.5 transition-all ${
                    nightVisionPhosphor === opt.id
                      ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                      : 'border-gray-800 text-gray-400 hover:border-gray-700'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: opt.dotColor }} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </PhotoModeOptionGroup>

            <PhotoModeOptionGroup label="MASK">
              {NIGHT_VISION_MASK_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`nv-mask-${opt.id}`}
                  onClick={() => setNightVisionMask(opt.id as NightVisionMaskType)}
                  className={`py-1 px-3 font-mono text-[9px] uppercase border transition-all ${
                    nightVisionMask === opt.id
                      ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                      : 'border-gray-800 text-gray-400 hover:border-gray-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </PhotoModeOptionGroup>

            <PhotoModeSlider
              id="opt-nv-gain"
              label="GAIN"
              value={Math.round(nightVisionGain * 100)}
              min={0}
              max={100}
              unit="%"
              displayValue={`${Math.round(nightVisionGain * 100)}%`}
              onChange={(val) => setNightVisionGain(val / 100)}
            />

            <PhotoModeSlider
              id="opt-nv-noise"
              label="GRAIN"
              value={Math.round((nightVisionNoise / 0.4) * 100)}
              min={0}
              max={100}
              unit="%"
              displayValue={`${Math.round((nightVisionNoise / 0.4) * 100)}%`}
              onChange={(val) => setNightVisionNoise((val / 100) * 0.4)}
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <PhotoModeToggle
                id="toggle-nv-bloom"
                label="BLOOM"
                enabled={nightVisionBloom}
                onToggle={() => setNightVisionBloom(!nightVisionBloom)}
              />
              <PhotoModeToggle
                id="toggle-nv-hexgrid"
                label="HUD"
                enabled={nightVisionHexGrid}
                onToggle={() => setNightVisionHexGrid(!nightVisionHexGrid)}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── 4. RECEIPT PAPER CONTROLS ──────────────────────────────── */}
      {activePhotoModeId === 'receipt' && (
        <div data-testid="receipt-controls" className="space-y-3">
          <span className="sr-only">3:7 TALL PRINT</span>
          <PhotoModeOptionGroup label="PAPER">
            {RECEIPT_PAPER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`receipt-tone-${opt.id}`}
                onClick={() => setReceiptPaperTone(opt.id as ReceiptPaperTone)}
                className={`py-1 px-2.5 font-mono text-[9px] uppercase border flex items-center gap-1.5 transition-all ${
                  receiptPaperTone === opt.id
                    ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                    : 'border-gray-800 text-gray-400 hover:border-gray-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: opt.hex }} />
                <span>{opt.label}</span>
              </button>
            ))}
          </PhotoModeOptionGroup>

          <PhotoModeSlider
            id="opt-receipt-contrast"
            label="INK"
            value={Math.round(receiptContrast * 50)}
            min={25}
            max={100}
            unit="%"
            displayValue={`${Math.round(receiptContrast * 50)}%`}
            onChange={(val) => setReceiptContrast(val / 50)}
          />

          <PhotoModeSlider
            id="opt-receipt-dither"
            label="DITHER"
            value={receiptDither}
            min={1}
            max={4}
            step={1}
            displayValue={`${receiptDither}X`}
            onChange={(val) => setReceiptDither(val)}
          />

          <PhotoModeSlider
            id="opt-receipt-tear"
            label="TEAR"
            value={Math.round(receiptTearAmount * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(receiptTearAmount * 100)}%`}
            onChange={(val) => setReceiptTearAmount(val / 100)}
          />

          <div className="pt-1">
            <PhotoModeToggle
              id="toggle-receipt-stamp"
              label="STAMP"
              enabled={receiptStamp}
              onToggle={() => setReceiptStamp(!receiptStamp)}
            />
          </div>
        </div>
      )}

      {/* ── 5. DEPTH MAP CONTROLS ──────────────────────────────────── */}
      {activePhotoModeId === 'depth-map' && (
        <div data-testid="depth-map-controls" className="space-y-3">
          <div data-testid="depth-controls" className="space-y-3">
            <PhotoModeOptionGroup label="RAMP">
              {DEPTH_RAMP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`depth-ramp-${opt.id}`}
                  onClick={() => setDepthRamp(opt.id as DepthRampType)}
                  className={`py-1 px-2.5 font-mono text-[9px] uppercase border flex items-center gap-1.5 transition-all ${
                    depthRamp === opt.id
                      ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                      : 'border-gray-800 text-gray-400 hover:border-gray-700'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: opt.dotColor }} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </PhotoModeOptionGroup>

            <PhotoModeSlider
              id="opt-depth-strength"
              label="DEPTH"
              value={Math.round(depthStrength * 100)}
              min={0}
              max={100}
              unit="%"
              displayValue={`${Math.round(depthStrength * 100)}%`}
              onChange={(val) => setDepthStrength(val / 100)}
            />

            <PhotoModeSlider
              id="opt-depth-edge"
              label="EDGE"
              value={Math.round(depthEdge * 100)}
              min={0}
              max={100}
              unit="%"
              displayValue={`${Math.round(depthEdge * 100)}%`}
              onChange={(val) => setDepthEdge(val / 100)}
            />

            <PhotoModeToggle
              id="toggle-depth-invert"
              label="INVERT"
              enabled={depthInvert}
              onToggle={() => setDepthInvert(!depthInvert)}
            />
          </div>
        </div>
      )}

      {/* ── 6. BLOB TRACKING CONTROLS ──────────────────────────────── */}
      {activePhotoModeId === 'blob-tracking' && (
        <div data-testid="blob-tracker-controls" className="space-y-3">
          <div data-testid="blob-controls" className="space-y-3">
            <PhotoModeSlider
              id="opt-blob-sens"
              label="SENSITIVITY"
              value={blobSensitivity}
              min={10}
              max={60}
              step={1}
              displayValue={`${blobSensitivity}`}
              onChange={(val) => setBlobSensitivity(val)}
            />

            <PhotoModeOptionGroup label="TRACKING">
              {BLOB_TARGET_LIMITS.map((limit) => (
                <button
                  key={limit}
                  type="button"
                  data-testid={`blob-targets-${limit}`}
                  onClick={() => setBlobMaxTargets(limit)}
                  className={`py-1 px-3 font-mono text-[9px] uppercase border transition-all ${
                    blobMaxTargets === limit
                      ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                      : 'border-gray-800 text-gray-400 hover:border-gray-700'
                  }`}
                >
                  {limit} TARGETS
                </button>
              ))}
            </PhotoModeOptionGroup>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <PhotoModeToggle
                id="toggle-blob-reticle"
                label="RETICLE"
                enabled={blobShowReticle}
                onToggle={() => setBlobShowReticle(!blobShowReticle)}
              />
              <PhotoModeToggle
                id="toggle-blob-trails"
                label="TRAILS"
                enabled={blobShowTrails}
                onToggle={() => setBlobShowTrails(!blobShowTrails)}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── 7. DATA MOSH CONTROLS ──────────────────────────────────── */}
      {activePhotoModeId === 'datamosh' && (
        <div data-testid="datamosh-controls" className="space-y-3">
          <PhotoModeSlider
            id="opt-datamosh-intensity"
            label="DISTORTION"
            value={Math.round(datamoshIntensity * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(datamoshIntensity * 100)}%`}
            onChange={(val) => setDatamoshIntensity(val / 100)}
          />

          <PhotoModeSlider
            id="opt-datamosh-motion"
            label="MOTION"
            value={Math.round(datamoshMotion * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(datamoshMotion * 100)}%`}
            onChange={(val) => setDatamoshMotion(val / 100)}
          />

          <PhotoModeSlider
            id="opt-datamosh-bands"
            label="BANDS"
            value={Math.round(datamoshBands * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(datamoshBands * 100)}%`}
            onChange={(val) => setDatamoshBands(val / 100)}
          />

          <PhotoModeSlider
            id="opt-datamosh-persistence"
            label="PERSISTENCE"
            value={Math.round(datamoshPersistence * 100)}
            min={0}
            max={100}
            unit="%"
            displayValue={`${Math.round(datamoshPersistence * 100)}%`}
            onChange={(val) => setDatamoshPersistence(val / 100)}
          />

          <PhotoModeToggle
            id="toggle-datamosh-channels"
            label="CHANNELS"
            enabled={datamoshChannels}
            onToggle={() => setDatamoshChannels(!datamoshChannels)}
          />
        </div>
      )}
    </div>
  );
};
