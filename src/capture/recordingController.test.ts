import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { installVideoRecordingFakes } from './videoRecorder.test';
import type { CameraViewHandle } from '../components/camera/CameraView';
import { useRecordingStore } from '../stores/recordingStore';
import { useSettingsStore } from '../stores/settingsStore';

const saveVideoToDevice = vi.fn();
let native = false;
vi.mock('../utils/fileSaver', () => ({ saveVideoToDevice: (...args: unknown[]) => saveVideoToDevice(...args) }));
vi.mock('../pwa/platform', () => ({ isNativeApp: () => native }));

import { startRecording, stopRecording, recordingCropForCanvas } from './recordingController';

function makeHandle() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 2340;
  const video = document.createElement('video');
  Object.defineProperty(video, 'videoWidth', { value: 1920 });
  Object.defineProperty(video, 'videoHeight', { value: 1080 });
  const setFrameListener = vi.fn();
  const handle = {
    getCanvas: () => canvas,
    getVideoElement: () => video,
    setFrameListener,
  } as unknown as CameraViewHandle;
  return { handle, canvas, setFrameListener };
}

describe('recordingController', () => {
  beforeEach(() => {
    installVideoRecordingFakes();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:clip'), revokeObjectURL: vi.fn() }));
    useSettingsStore.setState({ recordAudio: false, videoQuality: '1080p' });
    useRecordingStore.setState({ status: 'idle', startedAt: null, pendingClip: null, notice: null });
    saveVideoToDevice.mockReset();
    native = false;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hooks into every preview frame while recording, then offers the clip in the browser', async () => {
    const { handle, setFrameListener } = makeHandle();

    expect(await startRecording(handle)).toBe(true);
    expect(useRecordingStore.getState().status).toBe('recording');
    expect(setFrameListener).toHaveBeenLastCalledWith(expect.any(Function));
    // The preview renders a frame
    setFrameListener.mock.lastCall![0](document.createElement('canvas'));

    await stopRecording();
    expect(setFrameListener).toHaveBeenLastCalledWith(null);
    const state = useRecordingStore.getState();
    expect(state.status).toBe('idle');
    expect(state.pendingClip).toMatchObject({ url: 'blob:clip', fileName: expect.stringMatching(/^awwcam-\d+\.mp4$/) });
    expect(saveVideoToDevice).not.toHaveBeenCalled();
  });

  it('saves straight to the phone gallery in the Android app', async () => {
    native = true;
    saveVideoToDevice.mockResolvedValue({ success: true, method: 'saved_to_gallery' });
    const { handle } = makeHandle();

    await startRecording(handle);
    (handle.setFrameListener as ReturnType<typeof vi.fn>).mock.lastCall![0](document.createElement('canvas'));
    await stopRecording();

    expect(saveVideoToDevice).toHaveBeenCalledWith(expect.any(Blob), expect.stringMatching(/\.mp4$/), expect.any(Function));
    expect(useRecordingStore.getState().pendingClip).toBeNull();
    expect(useRecordingStore.getState().notice).toBe('Video saved to Movies › Awwcam');
  });

  it('does not save a clip that came out without picture, and avoids MP4 next time', async () => {
    native = true;
    const { FakeMediaRecorder } = await import('./videoRecorder.test');
    FakeMediaRecorder.payload = 'ftypisom moov trak mdia hdlr soun mdat';
    FakeMediaRecorder.isTypeSupported.mockImplementation(() => true);
    const { handle } = makeHandle();

    await startRecording(handle);
    (handle.setFrameListener as ReturnType<typeof vi.fn>).mock.lastCall![0](document.createElement('canvas'));
    await stopRecording();

    expect(saveVideoToDevice).not.toHaveBeenCalled();
    expect(useRecordingStore.getState().status).toBe('idle');
    expect(useRecordingStore.getState().notice).toMatch(/without picture/);
    expect(localStorage.getItem('awwcam.video.mp4Failed')).toBe('1');
    FakeMediaRecorder.isTypeSupported.mockImplementation((type: string) => type === 'video/mp4');
  });

  it('records sound only when allowed and keeps going silently when the microphone is blocked', async () => {
    useSettingsStore.setState({ recordAudio: true });
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });

    expect(await startRecording(makeHandle().handle)).toBe(true);
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(useRecordingStore.getState().notice).toMatch(/without sound/);
    await stopRecording();
  });

  it('records only what is inside the capture frame', () => {
    const { canvas } = makeHandle();
    Object.defineProperty(canvas, 'clientWidth', { value: 360 });
    Object.defineProperty(canvas, 'clientHeight', { value: 780 });
    const video = document.createElement('video');
    Object.defineProperty(video, 'videoWidth', { value: 1080 });
    Object.defineProperty(video, 'videoHeight', { value: 1920 });

    const crop = recordingCropForCanvas(canvas, video);
    // A 4:3 photo frame on a tall screen: full width, exactly 4:3, centered vertically
    expect(crop.sx).toBe(0);
    expect(crop.sw).toBe(1080);
    expect(crop.sw / crop.sh).toBeCloseTo(4 / 3, 3);
    expect(Math.abs(crop.sy - (2340 - crop.sh) / 2)).toBeLessThan(3);
  });
});
