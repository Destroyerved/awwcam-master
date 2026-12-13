import { useEffect, useState, type FC } from 'react';
import { useRecordingStore } from '../../stores/recordingStore';
import { formatRecordingTime, MAX_RECORDING_MS } from '../../capture/videoRecorder';

/** Red dot and running time at the top of the screen while recording. */
export const RecordingIndicator: FC = () => {
  const startedAt = useRecordingStore((state) => state.startedAt);
  const status = useRecordingStore((state) => state.status);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  if (status === 'saving') {
    return (
      <div className="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] left-1/2 -translate-x-1/2 z-40 rounded-full bg-black/60 px-3 py-1 font-mono text-xs font-bold tracking-widest text-white/90 backdrop-blur-md">
        SAVING VIDEO…
      </div>
    );
  }
  if (!startedAt) return null;

  const elapsed = Math.max(0, now - startedAt);
  return (
    <div
      data-testid="recording-indicator"
      role="timer"
      aria-label={`Recording ${formatRecordingTime(elapsed)}`}
      className="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-red-600/90 px-3 py-1 font-mono text-sm font-bold tabular-nums text-white shadow-lg"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      {formatRecordingTime(elapsed)}
      <span className="text-white/60">/ {formatRecordingTime(MAX_RECORDING_MS)}</span>
    </div>
  );
};
