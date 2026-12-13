import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  FilteredVideoRecorder,
  computeRecordSize,
  formatRecordingTime,
  formatVideoFilename,
  pickVideoMimeType,
  clipHasPicture,
  rememberMp4Failed,
} from './videoRecorder';

/** Minimal MediaRecorder: emits one chunk on stop, like a real recorder flushing its buffer. */
export class FakeMediaRecorder {
  static isTypeSupported = vi.fn((type: string) => type === 'video/mp4');
  static instances: FakeMediaRecorder[] = [];
  /** What the clip contains: an MP4 header with a video and a sound track by default */
  static payload = 'ftypisom moov trak mdia hdlr vide trak mdia hdlr soun mdat frames';
  state: 'inactive' | 'recording' = 'inactive';
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public stream: MediaStream, public options: MediaRecorderOptions = {}) {
    this.mimeType = options.mimeType ?? '';
    FakeMediaRecorder.instances.push(this);
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob([FakeMediaRecorder.payload], { type: this.mimeType }) });
    this.onstop?.();
  }
}

export function installVideoRecordingFakes() {
  FakeMediaRecorder.instances = [];
  FakeMediaRecorder.payload = 'ftypisom moov trak mdia hdlr vide trak mdia hdlr soun mdat frames';
  localStorage.removeItem('awwcam.video.mp4Failed');
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  const addTrack = vi.fn();
  HTMLCanvasElement.prototype.captureStream = vi.fn(
    () => ({ addTrack, getTracks: () => [] }) as unknown as MediaStream
  );
  return { addTrack };
}

describe('video recording helpers', () => {
  it('prefers MP4 and falls back to WebM', () => {
    expect(pickVideoMimeType((t) => t.startsWith('video/mp4'))).toBe('video/mp4;codecs=avc1.42E01E,mp4a.40.2');
    expect(pickVideoMimeType((t) => t === 'video/webm;codecs=vp8,opus')).toBe('video/webm;codecs=vp8,opus');
    expect(pickVideoMimeType(() => false)).toBe('');
  });

  it('switches to WebM for good once MP4 came out without picture', () => {
    localStorage.removeItem('awwcam.video.mp4Failed');
    const all = () => true;
    expect(pickVideoMimeType(all)).toMatch(/^video\/mp4/);
    rememberMp4Failed();
    expect(pickVideoMimeType(all)).toBe('video/webm;codecs=vp9,opus');
    // MP4 is still used when it is the only format
    expect(pickVideoMimeType((t) => t.startsWith('video/mp4'))).toMatch(/^video\/mp4/);
    localStorage.removeItem('awwcam.video.mp4Failed');
  });

  it('tells a clip with picture from a sound-only one', async () => {
    expect(await clipHasPicture(new Blob(['ftypisom moov trak hdlr vide trak hdlr soun mdat']))).toBe(true);
    expect(await clipHasPicture(new Blob(['\x1aE\xdf\xa3 webm Tracks V_VP8 A_OPUS']))).toBe(true);
    expect(await clipHasPicture(new Blob(['ftypisom moov trak hdlr soun mdat']))).toBe(false);
    expect(await clipHasPicture(new Blob([]))).toBe(false);
    // An MP4 with its track list at the end of a long file
    const filler = 'x'.repeat(300 * 1024);
    expect(await clipHasPicture(new Blob(['ftypisom mdat', filler, 'moov trak hdlr vide']))).toBe(true);
  });

  it('sizes clips to 720p / 1080p on the short side with even dimensions, never upscaling', () => {
    expect(computeRecordSize({ sw: 1440, sh: 1920 }, '1080p')).toEqual({ width: 1080, height: 1440 });
    expect(computeRecordSize({ sw: 1440, sh: 1920 }, '720p')).toEqual({ width: 720, height: 960 });
    expect(computeRecordSize({ sw: 601, sh: 801 }, '1080p')).toEqual({ width: 602, height: 802 });
  });

  it('formats times and file names', () => {
    expect(formatRecordingTime(65_400)).toBe('1:05');
    expect(formatVideoFilename('video/webm;codecs=vp9', 42)).toBe('awwcam-42.webm');
    expect(formatVideoFilename('video/mp4', 42)).toBe('awwcam-42.mp4');
  });
});

describe('FilteredVideoRecorder', () => {
  let fakes: ReturnType<typeof installVideoRecordingFakes>;

  beforeEach(() => {
    fakes = installVideoRecordingFakes();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('records the cropped preview with sound and returns the clip', async () => {
    const micTrack = { stop: vi.fn() } as unknown as MediaStreamTrack;
    const audio = { getAudioTracks: () => [micTrack], getTracks: () => [micTrack] } as unknown as MediaStream;
    const recorder = new FilteredVideoRecorder({
      crop: { sx: 0, sy: 100, sw: 1080, sh: 1440 },
      quality: '720p',
      mirror: true,
      audio,
    });

    expect(recorder.size).toEqual({ width: 720, height: 960 });
    expect(fakes.addTrack).toHaveBeenCalledWith(micTrack);
    const media = FakeMediaRecorder.instances[0];
    expect(media.options).toMatchObject({ mimeType: 'video/mp4', videoBitsPerSecond: 4_000_000 });

    recorder.start();
    // The encoder waits for the first real frame, so clips never open on a black frame
    expect(media.state).toBe('inactive');

    const source = document.createElement('canvas');
    recorder.drawFrame(source);
    expect(media.state).toBe('recording');

    const clip = await recorder.stop();
    expect(clip.blob.size).toBeGreaterThan(0);
    expect(clip.mimeType).toBe('video/mp4');
    expect(micTrack.stop).toHaveBeenCalled();
    // A second stop returns the same clip instead of failing
    await expect(recorder.stop()).resolves.toBe(clip);
  });

  it('keeps what was recorded when the encoder never reports that it stopped', async () => {
    vi.useFakeTimers();
    try {
      const recorder = new FilteredVideoRecorder({ crop: { sx: 0, sy: 0, sw: 1080, sh: 1440 }, quality: '720p', mirror: false, audio: null });
      const media = FakeMediaRecorder.instances[0];
      recorder.start();
      recorder.drawFrame(document.createElement('canvas'));
      // One chunk arrives, then the encoder hangs
      media.ondataavailable?.({ data: new Blob([FakeMediaRecorder.payload]) });
      media.stop = () => {};

      const stopped = recorder.stop();
      await vi.advanceTimersByTimeAsync(8000);
      const clip = await stopped;
      expect(clip.blob.size).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
