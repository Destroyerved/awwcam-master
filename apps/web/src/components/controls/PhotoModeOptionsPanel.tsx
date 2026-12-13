import { type FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { getPhotoModeById } from '../../photoModes';
import {
  CRT_PHOSPHOR_OPTIONS,
  CrtPhosphorType,
} from '../../photoModes/crt';
import {
  NIGHT_VISION_PHOSPHOR_OPTIONS,
  NIGHT_VISION_MASK_OPTIONS,
  NightVisionPhosphorType,
  NightVisionMaskType,
} from '../../photoModes/nightVision';
import {
  DEPTH_RAMP_OPTIONS,
  DepthRampType,
} from '../../photoModes/depthMap';
import { BLOB_TARGET_LIMITS } from '../../photoModes/blobTracker';
import { Slider } from '../common/Slider';

export interface PhotoModeOptionsPanelProps {
  onClose?: () => void;
  className?: string;
}

export const PhotoModeOptionsPanel: FC<PhotoModeOptionsPanelProps> = ({
  onClose,
  className = '',
}) => {
  const {
    activePhotoModeId,
    crtPhosphor,
    setCrtPhosphor,
    crtScanlineDensity,
    setCrtScanlineDensity,
    crtEnableBloom,
    setCrtEnableBloom,
    crtEnableAberration,
    setCrtEnableAberration,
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
  } = useFilterStore();

  const mode = getPhotoModeById(activePhotoModeId);
  const title = `${mode.label} OPTIONS`;

  const isNightVision = activePhotoModeId === 'night-vision' || activePhotoModeId === 'night_vision';
  const isCrt = activePhotoModeId === 'crt';
  const isDepthMap = activePhotoModeId === 'depth-map';
  const isBlobTracking = activePhotoModeId === 'blob-tracking' || activePhotoModeId === 'blob_tracking';
  const isDatamosh = activePhotoModeId === 'datamosh';

  return (
    <section
      aria-label={title}
      data-testid="photo-mode-options-panel"
      className={`bg-gray-950/95 border border-gray-800 p-3.5 sm:p-4 backdrop-blur-md max-w-[calc(100vw-2rem)] sm:max-w-sm w-full flex flex-col space-y-3.5 sm:space-y-4 shadow-scrim-lg text-foreground ${className}`}
    >
      {/* Header with Title and Close Action */}
      <div className="flex items-center justify-between border-b border-gray-800 pb-2">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-accent inline-block" />
          <h3 className="hud-label text-xs tracking-hud-wide text-gray-100 font-bold uppercase">
            {title}
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            data-testid="close-photo-mode-options-btn"
            aria-label="Close photo mode options"
            className="text-gray-400 hover:text-white text-xs px-1.5 py-0.5 border border-transparent hover:border-gray-700 transition-fade-120 cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>

      {/* Description */}
      <p className="text-[11px] font-mono text-gray-400 leading-relaxed">
        {mode.description}
      </p>

      {/* ── NIGHT VISION CONTROLS ─────────────────────────────────────── */}
      {isNightVision && (
        <div data-testid="nv-options-section" className="space-y-3.5">
          {/* Phosphor Swatches */}
          <div className="space-y-1.5">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-bold">
              PHOSPHOR SPECTRUM
            </span>
            <div className="flex items-center space-x-2">
              {NIGHT_VISION_PHOSPHOR_OPTIONS.map((opt) => {
                const isSelected = nightVisionPhosphor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNightVisionPhosphor(opt.id as NightVisionPhosphorType)}
                    data-testid={`panel-nv-phosphor-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1.5 px-2.5 py-1.5 text-[10px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer flex-1 justify-center ${
                      isSelected
                        ? 'bg-gray-200 text-gray-950 font-bold border-gray-200'
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Goggle Mask Mode */}
          <div className="space-y-1.5">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-bold">
              GOGGLE OPTIC MASK
            </span>
            <div className="flex items-center space-x-2">
              {NIGHT_VISION_MASK_OPTIONS.map((opt) => {
                const isSelected = nightVisionMask === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNightVisionMask(opt.id as NightVisionMaskType)}
                    data-testid={`panel-nv-mask-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`px-2.5 py-1.5 text-[10px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer flex-1 text-center ${
                      isSelected
                        ? 'bg-gray-200 text-gray-950 font-bold border-gray-200'
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gain & Noise Sliders */}
          <div className="space-y-3 pt-1 border-t border-gray-900">
            <Slider
              id="opt-nv-gain"
              label="AMPLIFICATION GAIN"
              value={Math.round(nightVisionGain * 100)}
              min={0}
              max={100}
              step={1}
              unit="%"
              displayValue={`${Math.round(nightVisionGain * 100)}%`}
              onChange={(val) => setNightVisionGain(val / 100)}
            />

            <Slider
              id="opt-nv-noise"
              label="TUBE STATIC / SCINTILLATION"
              value={Math.round((nightVisionNoise / 0.4) * 100)}
              min={0}
              max={100}
              step={1}
              unit="%"
              displayValue={`${Math.round((nightVisionNoise / 0.4) * 100)}%`}
              onChange={(val) => setNightVisionNoise((val / 100) * 0.4)}
            />
          </div>

          {/* Toggles: Bloom & MCP Hex Grid */}
          <div className="flex items-center justify-between pt-1 border-t border-gray-900 gap-2">
            <button
              type="button"
              onClick={() => setNightVisionBloom(!nightVisionBloom)}
              data-testid="toggle-nv-bloom"
              className={`flex-1 py-1.5 px-2 text-[10px] font-hud tracking-hud uppercase border text-center cursor-pointer transition-fade-120 ${
                nightVisionBloom
                  ? 'bg-gray-800 text-gray-100 border-gray-600 font-bold'
                  : 'bg-gray-900/60 text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              BLOOM: {nightVisionBloom ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setNightVisionHexGrid(!nightVisionHexGrid)}
              data-testid="toggle-nv-hexgrid"
              className={`flex-1 py-1.5 px-2 text-[10px] font-hud tracking-hud uppercase border text-center cursor-pointer transition-fade-120 ${
                nightVisionHexGrid
                  ? 'bg-gray-800 text-gray-100 border-gray-600 font-bold'
                  : 'bg-gray-900/60 text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              MCP MESH: {nightVisionHexGrid ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── CRT CONTROLS ──────────────────────────────────────────────── */}
      {isCrt && (
        <div data-testid="crt-options-section" className="space-y-3.5">
          {/* Phosphor Swatches */}
          <div className="space-y-1.5">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-bold">
              PHOSPHOR COATING
            </span>
            <div className="flex items-center space-x-2">
              {CRT_PHOSPHOR_OPTIONS.map((opt) => {
                const isSelected = crtPhosphor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCrtPhosphor(opt.id as CrtPhosphorType)}
                    data-testid={`panel-crt-phosphor-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1.5 px-2.5 py-1.5 text-[10px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer flex-1 justify-center ${
                      isSelected
                        ? 'bg-gray-200 text-gray-950 font-bold border-gray-200'
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scanline Density Slider */}
          <div className="pt-1 border-t border-gray-900">
            <Slider
              id="opt-crt-scanlines"
              label="SCANLINE DENSITY"
              value={Math.round(crtScanlineDensity * 100)}
              min={20}
              max={200}
              step={5}
              unit="%"
              displayValue={`${Math.round(crtScanlineDensity * 100)}%`}
              onChange={(val) => setCrtScanlineDensity(val / 100)}
            />
          </div>

          {/* Toggles: Bloom & Chromatic Aberration */}
          <div className="flex items-center justify-between pt-1 border-t border-gray-900 gap-2">
            <button
              type="button"
              onClick={() => setCrtEnableBloom(!crtEnableBloom)}
              data-testid="toggle-crt-bloom"
              className={`flex-1 py-1.5 px-2 text-[10px] font-hud tracking-hud uppercase border text-center cursor-pointer transition-fade-120 ${
                crtEnableBloom
                  ? 'bg-gray-800 text-gray-100 border-gray-600 font-bold'
                  : 'bg-gray-900/60 text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              BLOOM: {crtEnableBloom ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setCrtEnableAberration(!crtEnableAberration)}
              data-testid="toggle-crt-aberration"
              className={`flex-1 py-1.5 px-2 text-[10px] font-hud tracking-hud uppercase border text-center cursor-pointer transition-fade-120 ${
                crtEnableAberration
                  ? 'bg-gray-800 text-gray-100 border-gray-600 font-bold'
                  : 'bg-gray-900/60 text-gray-500 border-gray-800 hover:text-gray-400'
              }`}
            >
              RGB SPLIT: {crtEnableAberration ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* ── DEPTH MAP CONTROLS ────────────────────────────────────────── */}
      {isDepthMap && (
        <div data-testid="depth-map-options-section" className="space-y-3.5">
          <div className="space-y-1.5">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-bold">
              DEPTH COLOR PALETTE
            </span>
            <div className="flex items-center space-x-2">
              {DEPTH_RAMP_OPTIONS.map((opt) => {
                const isSelected = depthRamp === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDepthRamp(opt.id as DepthRampType)}
                    data-testid={`panel-depth-ramp-${opt.id}`}
                    aria-pressed={isSelected}
                    className={`flex items-center space-x-1.5 px-2.5 py-1.5 text-[10px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer flex-1 justify-center ${
                      isSelected
                        ? 'bg-gray-200 text-gray-950 font-bold border-gray-200'
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: opt.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── BLOB TRACKER CONTROLS ─────────────────────────────────────── */}
      {isBlobTracking && (
        <div data-testid="blob-options-section" className="space-y-3.5">
          <Slider
            id="opt-blob-sens"
            label="MOTION SENSITIVITY"
            value={blobSensitivity}
            min={10}
            max={60}
            step={1}
            displayValue={`${blobSensitivity}`}
            onChange={(val) => setBlobSensitivity(val)}
          />

          <div className="space-y-1.5 pt-1 border-t border-gray-900">
            <span className="hud-label text-[10px] tracking-hud uppercase text-gray-300 font-bold">
              MAX TARGET REGIONS
            </span>
            <div className="flex items-center space-x-2">
              {BLOB_TARGET_LIMITS.map((limit) => {
                const isSelected = blobMaxTargets === limit;
                return (
                  <button
                    key={limit}
                    type="button"
                    onClick={() => setBlobMaxTargets(limit)}
                    data-testid={`panel-blob-limit-${limit}`}
                    aria-pressed={isSelected}
                    className={`px-2.5 py-1.5 text-[10px] font-hud tracking-hud uppercase border transition-fade-120 cursor-pointer flex-1 text-center ${
                      isSelected
                        ? 'bg-gray-200 text-gray-950 font-bold border-gray-200'
                        : 'bg-gray-900/80 border-gray-800 text-gray-300 hover:border-gray-700'
                    }`}
                  >
                    {limit} TARGETS
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── DATAMOSH CONTROLS ─────────────────────────────────────────── */}
      {isDatamosh && (
        <div data-testid="datamosh-options-section" className="space-y-3.5">
          <Slider
            id="opt-datamosh-intensity"
            label="GLITCH CORRUPTION INTENSITY"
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
    </section>
  );
};
