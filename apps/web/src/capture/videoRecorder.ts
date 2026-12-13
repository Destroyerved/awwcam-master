import type { VideoQuality } from '../stores/settingsStore';

/** Longest clip, like the cap on a phone's quick video: keeps files a sensible size */
export const MAX_RECORDING_MS = 3 * 60 * 1000;
const FRAME_RATE = 30;
/** How long to wait for the encoder to flush the last chunk before giving up on it */
const STOP_TIMEOUT_MS = 8000;

const MIME_CANDIDATES = [
  // MP4 first: plays everywhere, and it is what iPhones and recent Chrome record
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export function canRecordVideo(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function'
  );
}

const MP4_FAILED_KEY = 'awwcam.video.mp4Failed';

/**
 * Some phones accept MP4 recording but can't encode its H.264 picture, and hand back a clip with
 * sound only. After that happens once, this install records WebM instead.
 */
export function rememberMp4Failed(): void {
  try {
    localStorage.setItem(MP4_FAILED_KEY, '1');
  } catch {
    // Private mode: try MP4 again next time
  }
}

function mp4Failed(): boolean {
  try {
    return localStorage.getItem(MP4_FAILED_KEY) === '1';
  } catch {
    return false;
  }
}

/** The best format this browser can record, or '' to let it choose. */
export function pickVideoMimeType(
  isTypeSupported: (type: string) => boolean = (t) => MediaRecorder.isTypeSupported(t),
  avoidMp4: boolean = mp4Failed()
): string {
  const supported = (type: string) => {
    try {
      return isTypeSupported(type);
    } catch {
      return false;
    }
  };
  if (avoidMp4) {
    const other = MIME_CANDIDATES.find((type) => !type.startsWith('video/mp4') && supported(type));
    if (other) return other;
  }
  return MIME_CANDIDATES.find(supported) ?? '';
}

const VIDEO_TRACK_MARKERS = ['vide', 'V_VP8', 'V_VP9', 'V_AV1', 'V_MPEG4'];
const PROBE_BYTES = 256 * 1024;

async function readLatin1(blob: Blob): Promise<string> {
  const buffer =
    typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as ArrayBuffer);
          reader.onerror = () => reject(reader.error);
          reader.readAsArrayBuffer(blob);
        });
  let text = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return text;
}

/**
 * True when the clip declares a video track: an MP4 'vide' track or a WebM VP8/VP9/AV1 track.
 * Reads only the start and end of the file, where MP4 and WebM keep their track list.
 */
export async function clipHasPicture(blob: Blob): Promise<boolean> {
  if (blob.size === 0) return false;
  const head = await readLatin1(blob.slice(0, PROBE_BYTES));
  const tail = blob.size > PROBE_BYTES ? await readLatin1(blob.slice(-PROBE_BYTES)) : '';
  return VIDEO_TRACK_MARKERS.some((marker) => head.includes(marker) || tail.includes(marker));
}

export function videoExtension(mimeType: string): 'mp4' | 'webm' {
  return mimeType.includes('webm') ? 'webm' : 'mp4';
}

export function formatVideoFilename(mimeType: string, timestamp = Date.now()): string {
  return `awwcam-${timestamp}.${videoExtension(mimeType)}`;
}

export function videoBitrate(quality: VideoQuality): number {
  return quality === '1080p' ? 8_000_000 : 4_000_000;
}

/**
 * Output size for a crop: the short side becomes 720 or 1080 pixels (never upscaled past the
 * crop itself), with even dimensions as video encoders require.
 */
export function computeRecordSize(
  crop: { sw: number; sh: number },
  quality: VideoQuality
): { width: number; height: number } {
  const target = quality === '1080p' ? 1080 : 720;
  const scale = Math.min(1, target / Math.min(crop.sw, crop.sh));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(crop.sw), height: even(crop.sh) };
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** Recording elapsed time as m:ss */
export function formatRecordingTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export interface FilteredVideoRecorderOptions {
  /** Part of the preview canvas to record, in canvas pixels */
  crop: CropRect;
  quality: VideoQuality;
  /** Flip horizontally, to match a mirrored selfie preview */
  mirror: boolean;
  /** Microphone stream to include, or null for a silent clip */
  audio: MediaStream | null;
  /** Burn this text into the corner, like the on-screen date imprint */
  dateStamp?: string | null;
}

/**
 * Records what the viewfinder shows, filters included: each rendered preview frame is copied
 * (cropped to the capture frame) into a canvas whose stream goes to a MediaRecorder.
 */
export class FilteredVideoRecorder {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly recorder: MediaRecorder;
  private readonly chunks: Blob[] = [];
  private readonly mimeType: string;
  private startedAt = 0;
  private lastFrameAt = 0;
  /** start() was called; the encoder itself starts on the first real frame */
  private armed = false;
  private stopping: Promise<RecordedClip> | null = null;

  constructor(private readonly options: FilteredVideoRecorderOptions) {
    const size = computeRecordSize(options.crop, options.quality);
    this.canvas = document.createElement('canvas');
    this.canvas.width = size.width;
    this.canvas.height = size.height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Video recording is not supported on this device');
    this.ctx = ctx;

    const stream = this.canvas.captureStream(FRAME_RATE);
    options.audio?.getAudioTracks().forEach((track) => stream.addTrack(track));

    this.mimeType = pickVideoMimeType();
    this.recorder = new MediaRecorder(stream, {
      ...(this.mimeType ? { mimeType: this.mimeType } : {}),
      videoBitsPerSecond: videoBitrate(options.quality),
      audioBitsPerSecond: 128_000,
    });
    this.recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) this.chunks.push(event.data);
    };
  }

  get size(): { width: number; height: number } {
    return { width: this.canvas.width, height: this.canvas.height };
  }

  /** Starts recording; the clip begins with the next preview frame, so it never opens black. */
  start(): void {
    this.startedAt = performance.now();
    this.armed = true;
  }

  elapsedMs(): number {
    return this.startedAt ? performance.now() - this.startedAt : 0;
  }

  /** Call with the preview canvas right after each frame renders. */
  drawFrame(source: HTMLCanvasElement): void {
    if (!this.armed) return;
    const now = performance.now();
    if (now - this.lastFrameAt < 1000 / FRAME_RATE - 4) return;
    this.lastFrameAt = now;

    const { ctx, canvas } = this;
    const { crop, mirror, dateStamp } = this.options;
    ctx.save();
    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (dateStamp) {
      const fontSize = Math.round(canvas.height * 0.045);
      ctx.save();
      ctx.font = `bold ${fontSize}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#FF8500';
      ctx.shadowColor = 'rgba(255,133,0,0.8)';
      ctx.shadowBlur = fontSize * 0.3;
      ctx.fillText(dateStamp, canvas.width - fontSize, canvas.height - fontSize * 0.8);
      ctx.restore();
    }

    if (this.recorder.state === 'inactive') {
      // Hand over data every second so a crash loses at most a moment
      this.recorder.start(1000);
    }
  }

  /** Finishes the clip. Safe to call more than once. */
  stop(): Promise<RecordedClip> {
    if (this.stopping) return this.stopping;
    this.armed = false;
    const durationMs = this.elapsedMs();
    this.stopping = new Promise<RecordedClip>((resolve, reject) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        this.releaseAudio();
        const type = this.recorder.mimeType || this.mimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type });
        if (blob.size === 0) reject(new Error('The recording came out empty'));
        else resolve({ blob, mimeType: type, durationMs });
      };
      if (this.recorder.state === 'inactive') {
        finish();
        return;
      }
      // A stuck encoder may never report back: keep what was handed over so far
      const fallback = setTimeout(finish, STOP_TIMEOUT_MS);
      this.recorder.onstop = () => {
        clearTimeout(fallback);
        finish();
      };
      this.recorder.onerror = () => {
        this.releaseAudio();
        reject(new Error('Recording failed'));
      };
      this.recorder.stop();
    });
    return this.stopping;
  }

  /** Stops and throws the clip away. */
  cancel(): void {
    this.armed = false;
    if (this.recorder.state !== 'inactive') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.releaseAudio();
  }

  private releaseAudio(): void {
    this.options.audio?.getTracks().forEach((track) => track.stop());
  }
}
