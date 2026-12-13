import { type FC } from 'react';
import { useSettingsStore, type CaptureMode } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { useCameraStore } from '../../stores/cameraStore';

const MODES: { id: CaptureMode; label: string }[] = [
  { id: 'photo', label: 'PHOTO' },
  { id: 'video', label: 'VIDEO' },
];

/** PHOTO / VIDEO tabs under the shutter, like a phone camera. */
export const CaptureModeSwitch: FC<{ className?: string }> = ({ className = '' }) => {
  const captureMode = useSettingsStore((state) => state.captureMode);
  const setCaptureMode = useSettingsStore((state) => state.setCaptureMode);
  const locked = useRecordingStore((state) => state.status !== 'idle');

  return (
    <div role="tablist" aria-label="Capture mode" className={`flex items-center gap-1 ${className}`}>
      {MODES.map((mode) => {
        const selected = captureMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={locked && !selected}
            data-testid={`capture-mode-${mode.id}`}
            onClick={() => {
              setCaptureMode(mode.id);
              // The video light is a video-mode control; photos use the flash setting
              if (mode.id === 'photo') useCameraStore.getState().setTorchOn(false);
            }}
            className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold tracking-[0.18em] transition-colors disabled:opacity-40 ${
              selected ? 'bg-white/15 text-amber-300' : 'text-white/70 hover:text-white'
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
};
