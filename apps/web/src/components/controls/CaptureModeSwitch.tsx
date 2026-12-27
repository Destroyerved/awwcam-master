import { type FC } from 'react';
import { useSettingsStore, type CaptureMode } from '../../stores/settingsStore';
import { useRecordingStore } from '../../stores/recordingStore';
import { useCameraStore } from '../../stores/cameraStore';

const MODES: { id: CaptureMode; label: string }[] = [
  { id: 'photo', label: 'Photo' },
  { id: 'video', label: 'Video' },
];

/** Photo and video tabs above the shutter, like a phone camera. */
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
            className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 ${
              selected ? 'bg-blush text-ink' : 'text-gray-300 hover:text-white'
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
};
