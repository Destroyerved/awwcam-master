import { FC } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { useCaptureStore } from '../../stores/captureStore';
import { useUIStore } from '../../stores/uiStore';
import { useFullscreen } from '../../hooks/useFullscreen';
import { getPhotoModeById } from '../../photoModes';
import {
  CRT_PHOSPHOR_OPTIONS,
  type CrtPhosphorType,
} from '../../photoModes/crt';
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
import { PALETTE_REGISTRY } from '../../filters/tints/registry';
import { Slider } from '../common/Slider';
import { AspectRatio } from '../../types';

export interface CameraSettingsSheetProps {
  onClose: () => void;
  rendererPush?: (params: Record<string, number>, durationMs?: number) => void;
  className?: string;
}

const ASPECT_RATIOS: AspectRatio[] = ['16:9', '4:3', '1:1', '3:2', '3:7', '9:21'];
const TIMER_OPTIONS = [0, 3, 10] as const;

export const CameraSettingsSheet: FC<CameraSettingsSheetProps> = ({
  onClose,
  rendererPush,
  className = '',
}) => {
  const {
    activePhotoModeId,
    activePaletteId,
    setActivePaletteId,
    adjustmentOverrides,
    setAdjustmentOverride,
    // Photo mode settings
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

  const { aspectRatio, setAspectRatio, timerMode, setTimerMode } = useCaptureStore();
  const { soundEnabled, toggleSound } = useUIStore();
  const { isFullscreen, isSupported: isFsSupported, toggleFullscreen } = useFullscreen();

  const exposure = adjustmentOverrides?.exposure ?? 0;
  const contrast = adjustmentOverrides?.contrast ?? 1;
  const grain = adjustmentOverrides?.grain ?? 0;
  const vignette = adjustmentOverrides?.vignette ?? 0;

  const isMode = activePhotoModeId && activePhotoModeId !== 'none';
  const isCrt = activePhotoModeId === 'crt';
  const isNightVision = activePhotoModeId === 'night-vision' || activePhotoModeId === 'night_vision';
  const isDepthMap = activePhotoModeId === 'depth-map';
  const isBlobTracking = activePhotoModeId === 'blob-tracking' || activePhotoModeId === 'blob_tracking';
  const isDatamosh = activePhotoModeId === 'datamosh';

  const mode = getPhotoModeById(activePhotoModeId);

  return (
    <div
      data-testid="camera-settings-sheet"
      className={`fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/60 transition-opacity ${className}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full sm:w-96 max-h-[85vh] sm:max-h-full sm:h-full bg-[#0A0A0A] border-t sm:border-t-0 sm:border-l border-gray-800 text-[#F5F5F0] flex flex-col shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-800 flex items-center justify-between sticky top-0 bg-[#0A0A0A] z-10">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-[#E8492A] rounded-full" />
            <h2 className="font-mono text-xs tracking-widest uppercase font-bold text-[#F5F5F0]">
              {isMode ? `${mode.name} SETTINGS` : 'CAMERA ADJUSTMENTS'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-settings-sheet-btn"
            aria-label="Close Settings"
            className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-gray-800 text-gray-400 hover:text-white hover:border-gray-600 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Settings Body */}
        <div className="p-4 sm:p-6 space-y-6 flex-1">
          {/* ── MODE-SPECIFIC PARAMETERS ─────────────────────────────── */}
          {isMode && (
            <div className="space-y-4">
              <div className="font-mono text-[10px] tracking-hud uppercase text-gray-400 border-b border-gray-800 pb-1">
                SENSOR PARAMETERS
              </div>

              {/* CRT Controls */}
              {isCrt && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] text-gray-400 uppercase">
                      PHOSPHOR TYPE
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {CRT_PHOSPHOR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCrtPhosphor(opt.id as CrtPhosphorType)}
                          className={`py-1.5 px-2 font-mono text-[10px] uppercase border flex items-center justify-center gap-1.5 ${
                            crtPhosphor === opt.id
                              ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                              : 'border-gray-800 text-gray-400 hover:border-gray-700'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: opt.dotColor }}
                          />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <Slider
                    id="sheet-crt-scanlines"
                    label="SCANLINE DENSITY"
                    value={Math.round(crtScanlineDensity * 100)}
                    min={20}
                    max={200}
                    step={5}
                    unit="%"
                    displayValue={`${Math.round(crtScanlineDensity * 100)}%`}
                    onChange={(val) => setCrtScanlineDensity(val / 100)}
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCrtEnableBloom(!crtEnableBloom)}
                      className={`py-2 px-2 font-mono text-[10px] uppercase border text-center ${
                        crtEnableBloom
                          ? 'border-gray-400 bg-gray-900 text-white font-bold'
                          : 'border-gray-800 text-gray-500'
                      }`}
                    >
                      BLOOM: {crtEnableBloom ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCrtEnableAberration(!crtEnableAberration)}
                      className={`py-2 px-2 font-mono text-[10px] uppercase border text-center ${
                        crtEnableAberration
                          ? 'border-gray-400 bg-gray-900 text-white font-bold'
                          : 'border-gray-800 text-gray-500'
                      }`}
                    >
                      RGB SPLIT: {crtEnableAberration ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              )}

              {/* Night Vision Controls */}
              {isNightVision && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] text-gray-400 uppercase">
                      PHOSPHOR SPECTRUM
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {NIGHT_VISION_PHOSPHOR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNightVisionPhosphor(opt.id as NightVisionPhosphorType)}
                          className={`py-1.5 px-2 font-mono text-[10px] uppercase border flex items-center justify-center gap-1.5 ${
                            nightVisionPhosphor === opt.id
                              ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                              : 'border-gray-800 text-gray-400 hover:border-gray-700'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: opt.dotColor }}
                          />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] text-gray-400 uppercase">
                      OPTIC MASK
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {NIGHT_VISION_MASK_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNightVisionMask(opt.id as NightVisionMaskType)}
                          className={`py-1.5 px-2 font-mono text-[10px] uppercase border text-center ${
                            nightVisionMask === opt.id
                              ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                              : 'border-gray-800 text-gray-400 hover:border-gray-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Slider
                    id="sheet-nv-gain"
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
                    id="sheet-nv-noise"
                    label="TUBE NOISE / SCINTILLATION"
                    value={Math.round((nightVisionNoise / 0.4) * 100)}
                    min={0}
                    max={100}
                    step={1}
                    unit="%"
                    displayValue={`${Math.round((nightVisionNoise / 0.4) * 100)}%`}
                    onChange={(val) => setNightVisionNoise((val / 100) * 0.4)}
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setNightVisionBloom(!nightVisionBloom)}
                      className={`py-2 px-2 font-mono text-[10px] uppercase border text-center ${
                        nightVisionBloom
                          ? 'border-gray-400 bg-gray-900 text-white font-bold'
                          : 'border-gray-800 text-gray-500'
                      }`}
                    >
                      BLOOM: {nightVisionBloom ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNightVisionHexGrid(!nightVisionHexGrid)}
                      className={`py-2 px-2 font-mono text-[10px] uppercase border text-center ${
                        nightVisionHexGrid
                          ? 'border-gray-400 bg-gray-900 text-white font-bold'
                          : 'border-gray-800 text-gray-500'
                      }`}
                    >
                      MCP MESH: {nightVisionHexGrid ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              )}

              {/* Depth Map Controls */}
              {isDepthMap && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] text-gray-400 uppercase">
                      DEPTH PALETTE RAMP
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {DEPTH_RAMP_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDepthRamp(opt.id as DepthRampType)}
                          className={`py-1.5 px-2 font-mono text-[10px] uppercase border flex items-center justify-center gap-1.5 ${
                            depthRamp === opt.id
                              ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                              : 'border-gray-800 text-gray-400 hover:border-gray-700'
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: opt.dotColor }}
                          />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Blob Tracker Controls */}
              {isBlobTracking && (
                <div className="space-y-4">
                  <Slider
                    id="sheet-blob-sens"
                    label="MOTION SENSITIVITY"
                    value={blobSensitivity}
                    min={10}
                    max={60}
                    step={1}
                    displayValue={`${blobSensitivity}`}
                    onChange={(val) => setBlobSensitivity(val)}
                  />

                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] text-gray-400 uppercase">
                      MAX TARGETS
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {BLOB_TARGET_LIMITS.map((limit) => (
                        <button
                          key={limit}
                          type="button"
                          onClick={() => setBlobMaxTargets(limit)}
                          className={`py-1.5 px-2 font-mono text-[10px] uppercase border text-center ${
                            blobMaxTargets === limit
                              ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                              : 'border-gray-800 text-gray-400 hover:border-gray-700'
                          }`}
                        >
                          {limit}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Data Mosh Controls */}
              {isDatamosh && (
                <div className="space-y-4">
                  <Slider
                    id="sheet-datamosh-intensity"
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
            </div>
          )}

          {/* ── TONAL & LOOK ADJUSTMENTS ──────────────────────────────── */}
          {(!isMode || isCrt || isNightVision) && (
            <div className="space-y-4">
              <div className="font-mono text-[10px] tracking-hud uppercase text-gray-400 border-b border-gray-800 pb-1">
                TONAL PROFILE
              </div>

              {/* Color Grading Palette */}
              <div className="space-y-1.5">
                <span className="font-mono text-[10px] text-gray-400 uppercase">
                  COLOR GRADING / TINT
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {PALETTE_REGISTRY.slice(0, 9).map((p) => {
                    const isSelected = activePaletteId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActivePaletteId(p.id)}
                        className={`py-1.5 px-2 font-mono text-[10px] uppercase border flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                            : 'border-gray-800 text-gray-400 hover:border-gray-700'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: p.midtoneHex || p.highlightHex || '#888' }}
                        />
                        <span className="truncate">{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sliders */}
              <Slider
                id="sheet-exposure"
                label="EXPOSURE"
                value={Math.round(exposure * 100)}
                min={-100}
                max={100}
                step={1}
                unit="EV"
                displayValue={`${exposure > 0 ? '+' : ''}${exposure.toFixed(2)}`}
                onChange={(val) => {
                  const ev = val / 100;
                  setAdjustmentOverride('exposure', ev);
                  rendererPush?.({ exposure: ev });
                }}
              />

              <Slider
                id="sheet-contrast"
                label="CONTRAST"
                value={Math.round(contrast * 100)}
                min={50}
                max={200}
                step={1}
                unit="%"
                displayValue={`${Math.round(contrast * 100)}%`}
                onChange={(val) => {
                  const c = val / 100;
                  setAdjustmentOverride('contrast', c);
                  rendererPush?.({ contrast: c });
                }}
              />

              <Slider
                id="sheet-grain"
                label="FILM GRAIN"
                value={Math.round(grain * 100)}
                min={0}
                max={100}
                step={1}
                unit="%"
                displayValue={`${Math.round(grain * 100)}%`}
                onChange={(val) => {
                  const g = val / 100;
                  setAdjustmentOverride('grain', g);
                  rendererPush?.({ grain: g });
                }}
              />

              <Slider
                id="sheet-vignette"
                label="EDGE VIGNETTE"
                value={Math.round(vignette * 100)}
                min={0}
                max={100}
                step={1}
                unit="%"
                displayValue={`${Math.round(vignette * 100)}%`}
                onChange={(val) => {
                  const v = val / 100;
                  setAdjustmentOverride('vignette', v);
                  rendererPush?.({ vignette: v });
                }}
              />
            </div>
          )}

          {/* ── CAPTURE & HARDWARE CONTROLS ──────────────────────────── */}
          <div className="space-y-4">
            <div className="font-mono text-[10px] tracking-hud uppercase text-gray-400 border-b border-gray-800 pb-1">
              HARDWARE & CAPTURE
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-1.5">
              <span className="font-mono text-[10px] text-gray-400 uppercase">
                FRAME ASPECT RATIO
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-1.5 px-2 font-mono text-[10px] uppercase border text-center ${
                      aspectRatio === ratio
                        ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                        : 'border-gray-800 text-gray-400 hover:border-gray-700'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            {/* Timer Mode */}
            <div className="space-y-1.5">
              <span className="font-mono text-[10px] text-gray-400 uppercase">
                CAPTURE TIMER
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {TIMER_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTimerMode(sec)}
                    className={`py-1.5 px-2 font-mono text-[10px] uppercase border text-center ${
                      timerMode === sec
                        ? 'border-[#F5F5F0] bg-gray-900 text-[#F5F5F0] font-bold'
                        : 'border-gray-800 text-gray-400 hover:border-gray-700'
                    }`}
                  >
                    {sec === 0 ? 'OFF' : `${sec} SEC`}
                  </button>
                ))}
              </div>
            </div>

            {/* Sound and Fullscreen Toggles */}
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={toggleSound}
                className={`py-2 px-3 font-mono text-[10px] tracking-hud uppercase border text-center ${
                  soundEnabled
                    ? 'border-gray-400 bg-gray-900 text-white font-bold'
                    : 'border-gray-800 text-gray-400 hover:border-gray-700'
                }`}
              >
                SOUND: {soundEnabled ? 'ON' : 'OFF'}
              </button>

              {isFsSupported && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className={`py-2 px-3 font-mono text-[10px] tracking-hud uppercase border text-center ${
                    isFullscreen
                      ? 'border-gray-400 bg-gray-900 text-white font-bold'
                      : 'border-gray-800 text-gray-400 hover:border-gray-700'
                  }`}
                >
                  {isFullscreen ? 'EXIT FS' : 'FULLSCREEN'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
