import { useState, type FC } from 'react';
import { useCameraStore, getZoomRange } from '../../stores/cameraStore';
import { useCameraControls } from '../../camera/CameraControlsContext';
import { formatZoom, getZoomPresets } from '../../camera/zoom';
import { getLensOptions } from '../../camera/lenses';

/** The preset a zoom level belongs to: the largest preset at or below it (like a phone camera). */
export function activePreset(presets: number[], zoom: number): number {
  let active = presets[0];
  for (const preset of presets) {
    if (zoom + 0.05 >= preset) active = preset;
  }
  return active;
}

export interface ZoomControlProps {
  className?: string;
}

/**
 * Zoom pill: quick zoom steps (0.5 / 1 / 2 / 5 depending on the camera) and, when the phone
 * exposes more than one camera on this side, a lens picker. Pinching the viewfinder zooms freely.
 */
export const ZoomControl: FC<ZoomControlProps> = ({ className = '' }) => {
  const zoom = useCameraStore((state) => state.zoom);
  const setZoom = useCameraStore((state) => state.setZoom);
  const capabilities = useCameraStore((state) => state.capabilities);
  const devices = useCameraStore((state) => state.devices);
  const facingMode = useCameraStore((state) => state.facingMode);
  const activeDeviceId = useCameraStore((state) => state.activeDeviceId);
  const controls = useCameraControls();
  const [lensMenuOpen, setLensMenuOpen] = useState(false);

  const presets = getZoomPresets(getZoomRange(capabilities));
  const current = activePreset(presets, zoom);
  const lenses = getLensOptions(devices, facingMode);
  const canPickLens = lenses.length > 1 && Boolean(controls);

  return (
    // `fixed` from the caller also anchors the lens menu, so only default to `relative`
    <div className={`flex flex-col items-center ${className || 'relative'}`}>
      {lensMenuOpen && canPickLens && (
        <div
          role="menu"
          aria-label="Camera lenses"
          data-testid="lens-menu"
          className="absolute bottom-full mb-2 min-w-[11rem] rounded-2xl border border-white/10 bg-black/85 p-1.5 backdrop-blur-xl shadow-2xl"
        >
          {lenses.map((lens) => {
            const selected = lens.deviceId === activeDeviceId;
            return (
              <button
                key={lens.deviceId}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                data-testid={`lens-option-${lens.deviceId}`}
                onClick={() => {
                  setLensMenuOpen(false);
                  if (!selected) void controls?.switchDevice(lens.deviceId);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                  selected ? 'bg-white/15 text-amber-300' : 'text-white/85 hover:bg-white/10'
                }`}
              >
                {lens.name}
                {selected && <span aria-hidden="true">●</span>}
              </button>
            );
          })}
        </div>
      )}

      <div
        data-testid="zoom-control"
        className="flex items-center gap-0.5 rounded-full bg-black/45 p-1 backdrop-blur-md"
      >
        {canPickLens && (
          <button
            type="button"
            data-testid="lens-picker-btn"
            aria-label="Choose camera lens"
            aria-expanded={lensMenuOpen}
            onClick={() => setLensMenuOpen((open) => !open)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="3.5" />
            </svg>
          </button>
        )}
        {presets.map((preset) => {
          const isActive = preset === current;
          return (
            <button
              key={preset}
              type="button"
              data-testid={`zoom-preset-${preset}`}
              aria-label={`Zoom ${formatZoom(preset)}`}
              aria-pressed={isActive}
              onClick={() => setZoom(preset)}
              className={`flex items-center justify-center rounded-full font-mono font-bold transition-all ${
                isActive
                  ? 'h-9 min-w-[2.25rem] bg-black/60 px-1.5 text-[11px] text-amber-300'
                  : 'h-8 w-8 text-[10px] text-white/80 hover:bg-white/10'
              }`}
            >
              {isActive ? formatZoom(zoom) : formatZoom(preset).replace('×', '')}
            </button>
          );
        })}
      </div>
    </div>
  );
};
