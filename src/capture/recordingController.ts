import type { CameraViewHandle } from '../components/camera/CameraView';
import { computeFrameGeometry } from './frameGeometry';
import { computeCropRect } from './captureUtils';
import {
  FilteredVideoRecorder,
  MAX_RECORDING_MS,
  canRecordVideo,
  clipHasPicture,
  formatVideoFilename,
  rememberMp4Failed,
  type CropRect,
} from './videoRecorder';
import { useCaptureStore } from '../stores/captureStore';
import { useCameraStore } from '../stores/cameraStore';
import { useDigicamStore } from '../stores/digicamStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useRecordingStore } from '../stores/recordingStore';
import { formatDateStamp } from '../utils/dateStamp';
import { saveVideoToDevice } from '../utils/fileSaver';
import { isNativeApp } from '../pwa/platform';

interface ActiveRecording {
  recorder: FilteredVideoRecorder;
  handle: CameraViewHandle;
  maxTimer: ReturnType<typeof setTimeout>;
}

let active: ActiveRecording | null = null;

/**
 * The part of the preview canvas inside the capture frame, in canvas pixels. The on-screen
 * frame can be cut off by the screen edges, so the photo's exact aspect ratio is fitted inside
 * it: a video then has the same shape as a photo in that format.
 */
export function recordingCropForCanvas(canvas: HTMLCanvasElement, video: HTMLVideoElement | null): CropRect {
  const viewport = {
    width: canvas.clientWidth || window.innerWidth,
    height: canvas.clientHeight || window.innerHeight,
  };
  const whole = { sx: 0, sy: 0, sw: canvas.width, sh: canvas.height };
  if (!video || !video.videoWidth || !video.videoHeight) return whole;

  const { aspectRatio, customDimensions } = useCaptureStore.getState();
  const frame = computeFrameGeometry(
    viewport,
    { width: video.videoWidth, height: video.videoHeight },
    aspectRatio,
    customDimensions
  );
  if (!frame) return whole;

  const photoCrop = computeCropRect(video.videoWidth, video.videoHeight, aspectRatio, customDimensions);
  const targetAR = photoCrop.sw / photoCrop.sh;
  let width = frame.width;
  let height = frame.height;
  if (width / height > targetAR) width = height * targetAR;
  else height = width / targetAR;
  const left = frame.left + (frame.width - width) / 2;
  const top = frame.top + (frame.height - height) / 2;

  const scaleX = canvas.width / viewport.width;
  const scaleY = canvas.height / viewport.height;
  return { sx: left * scaleX, sy: top * scaleY, sw: width * scaleX, sh: height * scaleY };
}

async function openMicrophone(): Promise<MediaStream | null> {
  if (!useSettingsStore.getState().recordAudio) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch {
    useRecordingStore.getState().showNotice('Recording without sound: the microphone is off for Awwcam');
    return null;
  }
}

/** Starts recording the viewfinder. Resolves false when recording could not start. */
export async function startRecording(handle: CameraViewHandle | null): Promise<boolean> {
  const store = useRecordingStore.getState();
  if (store.status !== 'idle' || !handle) return false;
  const canvas = handle.getCanvas();
  if (!canvas || !canRecordVideo()) {
    store.showNotice('Video recording is not supported in this browser');
    return false;
  }

  store.setStatus('starting');
  const audio = await openMicrophone();
  try {
    const camera = useCameraStore.getState();
    const recorder = new FilteredVideoRecorder({
      crop: recordingCropForCanvas(canvas, handle.getVideoElement()),
      quality: useSettingsStore.getState().videoQuality,
      mirror: camera.facingMode === 'user' && camera.mirrorSelfies,
      audio,
      dateStamp: useDigicamStore.getState().digicamSettings?.dateStamp ? formatDateStamp() : null,
    });
    handle.setFrameListener((frame) => recorder.drawFrame(frame));
    recorder.start();
    active = {
      recorder,
      handle,
      maxTimer: setTimeout(() => void stopRecording(), MAX_RECORDING_MS),
    };
    useRecordingStore.setState({ status: 'recording', startedAt: Date.now() });
    return true;
  } catch (err) {
    audio?.getTracks().forEach((track) => track.stop());
    console.warn('[recording] Could not start:', err);
    useRecordingStore.setState({ status: 'idle', startedAt: null });
    useRecordingStore.getState().showNotice('Could not start recording on this device');
    return false;
  }
}

/**
 * Stops recording and saves the clip: straight into Movies › Awwcam in the Android app, or
 * into a save/discard sheet elsewhere (browsers only allow sharing from a fresh tap).
 */
export async function stopRecording(): Promise<void> {
  const current = active;
  if (!current) return;
  active = null;
  clearTimeout(current.maxTimer);
  current.handle.setFrameListener(null);

  const store = useRecordingStore.getState();
  store.setStatus('saving');
  store.setStartedAt(null);
  try {
    const clip = await current.recorder.stop();
    if (!(await clipHasPicture(clip.blob))) {
      // The phone's encoder dropped the picture: don't save a sound-only file as a video
      if (clip.mimeType.includes('mp4')) rememberMp4Failed();
      store.showNotice('This video came out without picture, so it was not saved. Please try again.');
      return;
    }
    const fileName = formatVideoFilename(clip.mimeType);
    if (isNativeApp()) {
      store.setSaveProgress(0);
      const result = await saveVideoToDevice(clip.blob, fileName, (p) => store.setSaveProgress(p));
      store.showNotice(result.success ? 'Video saved to Movies › Awwcam' : 'Could not save the video');
    } else {
      store.setPendingClip({
        blob: clip.blob,
        url: URL.createObjectURL(clip.blob),
        mimeType: clip.mimeType,
        fileName,
        durationMs: clip.durationMs,
      });
    }
  } catch (err) {
    console.warn('[recording] Could not finish:', err);
    store.showNotice('The recording could not be saved');
  } finally {
    useRecordingStore.setState({ status: 'idle', saveProgress: 0 });
  }
}

export function isRecording(): boolean {
  return active !== null;
}
