import { type FC, type RefObject } from 'react';
import type { CameraViewHandle } from '../camera/CameraView';
import { useRecordingStore } from '../../stores/recordingStore';
import { startRecording, stopRecording } from '../../capture/recordingController';

export interface RecordButtonProps {
  videoRef: RefObject<CameraViewHandle>;
  className?: string;
}

/** Video-mode shutter: a red dot that turns into a stop square while recording. */
export const RecordButton: FC<RecordButtonProps> = ({ videoRef, className = '' }) => {
  const status = useRecordingStore((state) => state.status);
  const saveProgress = useRecordingStore((state) => state.saveProgress);
  const recording = status === 'recording';
  const busy = status === 'starting' || status === 'saving';

  const handleClick = () => {
    if (recording) void stopRecording();
    else if (status === 'idle') void startRecording(videoRef.current);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      data-testid="record-button"
      data-status={status}
      aria-label={recording ? 'Stop recording' : status === 'saving' ? 'Saving video' : 'Start recording'}
      className={`relative w-20 h-20 rounded-full flex items-center justify-center select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-background ${
 busy ? 'opacity-80 cursor-wait' : 'cursor-pointer'
 } ${className}`}
    >
      <span className="absolute inset-0 rounded-full bg-chrome" />
      <span className="absolute inset-[6px] rounded-full bg-background" />
      {status === 'saving' && saveProgress > 0 && (
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r="38"
            fill="none"
            className="stroke-accent"
            strokeWidth="3.5"
            strokeDasharray={`${2 * Math.PI * 38 * saveProgress} ${2 * Math.PI * 38}`}
          />
        </svg>
      )}
      <span
        className={`relative bg-gloss transition-all duration-200 ${
 recording ? 'w-8 h-8 rounded-lg' : 'w-[3.75rem] h-[3.75rem] rounded-full'
 } ${busy ? 'animate-pulse' : ''}`}
        style={{ transitionTimingFunction: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }}
      />
    </button>
  );
};
