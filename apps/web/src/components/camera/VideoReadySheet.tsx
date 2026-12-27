import { useState, type FC } from 'react';
import { useRecordingStore } from '../../stores/recordingStore';
import { saveVideoToDevice } from '../../utils/fileSaver';
import { formatRecordingTime } from '../../capture/videoRecorder';

/**
 * After recording in a browser: play the clip back and save it (share sheet on iPhone, where
 * "Save Video" puts it in Photos; a download elsewhere) or throw it away. The Android app saves
 * clips by itself, so this never shows there.
 */
export const VideoReadySheet: FC = () => {
  const clip = useRecordingStore((state) => state.pendingClip);
  const setPendingClip = useRecordingStore((state) => state.setPendingClip);
  const showNotice = useRecordingStore((state) => state.showNotice);
  const [saving, setSaving] = useState(false);

  if (!clip) return null;

  const handleSave = async () => {
    setSaving(true);
    const result = await saveVideoToDevice(clip.blob, clip.fileName);
    setSaving(false);
    if (result.success && !result.cancelled) {
      showNotice(result.method === 'downloaded' ? 'Video downloaded' : 'Video saved');
      setPendingClip(null);
    } else if (!result.success) {
      showNotice('Could not save the video');
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Video ready"
      data-testid="video-ready-sheet"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-white/10 bg-neutral-950 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between text-xs text-white/70">
          <span>Video ready</span>
          <span>{formatRecordingTime(clip.durationMs)}</span>
        </div>
        <video
          src={clip.url}
          controls
          playsInline
          autoPlay
          loop
          muted
          className="max-h-[55vh] w-full rounded-2xl bg-black object-contain"
        />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="video-discard-btn"
            onClick={() => setPendingClip(null)}
            className="rounded-full border border-white/15 py-3 text-xs font-bold text-white/80 hover:bg-white/10"
          >
            Discard
          </button>
          <button
            type="button"
            data-testid="video-save-btn"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-full bg-accent py-3 text-xs font-bold text-black hover:bg-accent disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save video'}
          </button>
        </div>
      </div>
    </div>
  );
};
