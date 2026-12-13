import { useEffect, useState, type FC } from 'react';
import {
  applyTrackConstraint,
  inspectTrackCapabilities,
  type TrackHardwareCapabilities,
} from '../../capabilities/browserCapabilities';

export interface HardwareCameraControlsProps {
  stream: MediaStream | null;
  className?: string;
}

/**
 * Renders hardware track controls (EV exposure compensation, optical zoom, torch)
 * ONLY when the active browser MediaStreamTrack reports support via getCapabilities().
 * Never fakes Camera2 manual ISO/shutter or RAW DNG on unsupported browsers.
 */
export const HardwareCameraControls: FC<HardwareCameraControlsProps> = ({
  stream,
  className = '',
}) => {
  const [caps, setCaps] = useState<TrackHardwareCapabilities>(() =>
    inspectTrackCapabilities(null)
  );
  const [evValue, setEvValue] = useState<number>(0);
  const [zoomValue, setZoomValue] = useState<number>(1);
  const [torchOn, setTorchOn] = useState<boolean>(false);

  useEffect(() => {
    const track = stream?.getVideoTracks?.()[0] ?? null;
    const inspected = inspectTrackCapabilities(track);
    setCaps(inspected);
    if (inspected.exposureCompensation.supported) {
      setEvValue(inspected.exposureCompensation.current ?? 0);
    }
    if (inspected.zoom.supported) {
      setZoomValue(inspected.zoom.current ?? inspected.zoom.min);
    }
    if (inspected.torch.supported) {
      setTorchOn(Boolean(inspected.torch.current));
    }
  }, [stream]);

  const hasAnyHardwareControl =
    caps.exposureCompensation.supported || caps.zoom.supported || caps.torch.supported;

  if (!hasAnyHardwareControl) {
    return null;
  }

  const activeTrack = stream?.getVideoTracks?.()[0] ?? null;

  const handleEvChange = async (val: number) => {
    setEvValue(val);
    await applyTrackConstraint(activeTrack, { exposureCompensation: val });
  };

  const handleZoomChange = async (val: number) => {
    setZoomValue(val);
    await applyTrackConstraint(activeTrack, { zoom: val });
  };

  const handleTorchToggle = async () => {
    const next = !torchOn;
    const applied = await applyTrackConstraint(activeTrack, { torch: next });
    if (applied) {
      setTorchOn(next);
    }
  };

  return (
    <div
      data-testid="hardware-camera-controls"
      className={`flex flex-wrap items-center gap-2 px-2.5 py-1.5 bg-black/65 backdrop-blur-xl border border-white/10 rounded-xl pointer-events-auto select-none ${className}`}
    >
      {caps.exposureCompensation.supported && (
        <div className="flex items-center gap-1.5 font-mono text-[9px] text-gray-300">
          <span className="uppercase tracking-wider text-gray-400">EV</span>
          <input
            type="range"
            min={caps.exposureCompensation.min}
            max={caps.exposureCompensation.max}
            step={caps.exposureCompensation.step || 0.25}
            value={evValue}
            onChange={(e) => void handleEvChange(parseFloat(e.target.value))}
            data-testid="hardware-ev-slider"
            aria-label="Hardware Exposure Compensation"
            className="w-20 h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
          <span className="text-amber-300 tabular-nums w-8 text-right">
            {evValue > 0 ? `+${evValue.toFixed(1)}` : evValue.toFixed(1)}
          </span>
        </div>
      )}

      {caps.zoom.supported && (
        <div className="flex items-center gap-1.5 font-mono text-[9px] text-gray-300">
          <span className="uppercase tracking-wider text-gray-400">ZOOM</span>
          <input
            type="range"
            min={caps.zoom.min}
            max={caps.zoom.max}
            step={caps.zoom.step || 0.1}
            value={zoomValue}
            onChange={(e) => void handleZoomChange(parseFloat(e.target.value))}
            data-testid="hardware-zoom-slider"
            aria-label="Hardware Camera Zoom"
            className="w-20 h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-[#E8492A]"
          />
          <span className="text-cyan-300 tabular-nums w-8 text-right">
            {zoomValue.toFixed(1)}×
          </span>
        </div>
      )}

      {caps.torch.supported && (
        <button
          type="button"
          onClick={() => void handleTorchToggle()}
          data-testid="hardware-torch-btn"
          aria-pressed={torchOn}
          className={`px-2 py-0.5 rounded font-mono text-[8.5px] uppercase tracking-wider border cursor-pointer ${
            torchOn
              ? 'bg-amber-400 text-black border-amber-400 font-bold'
              : 'bg-black/50 text-gray-300 border-white/15 hover:border-white/30'
          }`}
        >
          TORCH {torchOn ? 'ON' : 'OFF'}
        </button>
      )}
    </div>
  );
};
