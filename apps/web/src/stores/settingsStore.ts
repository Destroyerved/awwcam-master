import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type VideoQuality = '720p' | '1080p';
export type CaptureMode = 'photo' | 'video';

export interface SettingsState {
  /** Open the review/edit screen after every photo instead of saving straight away */
  reviewAfterCapture: boolean;
  /** Android app: also put every photo and video in the phone's gallery (Pictures/Movies › Awwcam) */
  saveToPhoneGallery: boolean;
  videoQuality: VideoQuality;
  recordAudio: boolean;
  /** Photo or video, remembered like a phone camera remembers its last mode */
  captureMode: CaptureMode;

  setReviewAfterCapture: (value: boolean) => void;
  setSaveToPhoneGallery: (value: boolean) => void;
  setVideoQuality: (value: VideoQuality) => void;
  setRecordAudio: (value: boolean) => void;
  setCaptureMode: (mode: CaptureMode) => void;
  resetSettings: () => void;
}

const defaults = {
  reviewAfterCapture: true,
  saveToPhoneGallery: false,
  videoQuality: '1080p' as VideoQuality,
  recordAudio: true,
  captureMode: 'photo' as CaptureMode,
};

/** Camera-app settings, kept in localStorage so they apply from the very first frame. */
export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaults,
      setReviewAfterCapture: (reviewAfterCapture) => set({ reviewAfterCapture }),
      setSaveToPhoneGallery: (saveToPhoneGallery) => set({ saveToPhoneGallery }),
      setVideoQuality: (videoQuality) => set({ videoQuality }),
      setRecordAudio: (recordAudio) => set({ recordAudio }),
      setCaptureMode: (captureMode) => set({ captureMode }),
      resetSettings: () => set(defaults),
    }),
    { name: 'awwcam.settings', version: 1 }
  )
);
