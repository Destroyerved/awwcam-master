import { create } from 'zustand';

export type RecordingStatus = 'idle' | 'starting' | 'recording' | 'saving';

/** A finished clip waiting for the user to save or discard it (web and iPhone) */
export interface PendingClip {
  blob: Blob;
  url: string;
  mimeType: string;
  fileName: string;
  durationMs: number;
}

interface RecordingState {
  status: RecordingStatus;
  /** Date.now() when recording began, for the on-screen timer */
  startedAt: number | null;
  /** 0..1 while a clip is being written to the phone's gallery */
  saveProgress: number;
  pendingClip: PendingClip | null;
  /** Short message shown in a toast, e.g. "Video saved to Movies › Awwcam" */
  notice: string | null;

  setStatus: (status: RecordingStatus) => void;
  setStartedAt: (startedAt: number | null) => void;
  setSaveProgress: (progress: number) => void;
  setPendingClip: (clip: PendingClip | null) => void;
  showNotice: (notice: string | null) => void;
}

export const useRecordingStore = create<RecordingState>((set, get) => ({
  status: 'idle',
  startedAt: null,
  saveProgress: 0,
  pendingClip: null,
  notice: null,

  setStatus: (status) => set({ status }),
  setStartedAt: (startedAt) => set({ startedAt }),
  setSaveProgress: (saveProgress) => set({ saveProgress }),
  setPendingClip: (pendingClip) => {
    const previous = get().pendingClip;
    if (previous && previous.url !== pendingClip?.url) URL.revokeObjectURL(previous.url);
    set({ pendingClip });
  },
  showNotice: (notice) => set({ notice }),
}));
