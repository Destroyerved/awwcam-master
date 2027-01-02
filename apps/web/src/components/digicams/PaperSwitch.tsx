import type { FC } from 'react';
import { paperOfCamera } from '../../frames/cameraPaper';
import { useDigicamStore } from '../../stores/digicamStore';

/** Turns the paper of the camera in use on or off. Shows nothing for cameras without paper. */
export const PaperSwitch: FC<{ className?: string }> = ({ className = '' }) => {
  const camera = useDigicamStore((state) => state.activeDigicam);
  const isOn = useDigicamStore((state) => state.cameraPaper);
  const setIsOn = useDigicamStore((state) => state.setCameraPaper);
  if (!paperOfCamera(camera)) return null;

  return (
    <div className={`flex min-h-[1.75rem] items-center justify-between gap-3 ${className}`}>
      <span className="text-[13px] text-gray-300">White paper border</span>
      <button
        type="button"
        role="switch"
        data-testid="camera-paper-switch"
        aria-checked={isOn}
        aria-label="White paper border"
        onClick={() => setIsOn(!isOn)}
        className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
          isOn ? 'bg-accent-deep' : 'bg-gray-700'
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white transition-transform ${isOn ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  );
};
