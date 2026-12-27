import type { CameraDeviceInfo, CameraFacingMode } from '../types/camera';
import tableUrl from './demo/table.webp';
import streetUrl from './demo/street.webp';

/**
 * The demo camera: two computer-made scenes that behave like the back and front camera of a phone.
 * It lets people try Awwcam without a camera, and without giving permission to use theirs.
 */
export const DEMO_CAMERAS: ReadonlyArray<CameraDeviceInfo & { facingMode: CameraFacingMode; scene: string }> = [
  { deviceId: 'demo-table', label: 'Demo: table by the window', facingMode: 'environment', scene: tableUrl },
  { deviceId: 'demo-street', label: 'Demo: street at night', facingMode: 'user', scene: streetUrl },
];

export function isDemoCamera(deviceId: string | null | undefined): boolean {
  return DEMO_CAMERAS.some((camera) => camera.deviceId === deviceId);
}

export function demoCameraFor(facing: CameraFacingMode) {
  return DEMO_CAMERAS.find((camera) => camera.facingMode === facing) ?? DEMO_CAMERAS[0];
}

/** True for links to the demo, such as `?demo=1`. */
export function isDemoRequested(search = typeof window === 'undefined' ? '' : window.location.search): boolean {
  const params = new URLSearchParams(search);
  return params.get('demo') === '1' || params.get('sensor') === 'demo';
}

/** Phones held upright deliver upright frames, so the demo does too. */
export function demoFrameSize(): { width: number; height: number } {
  const upright = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
  return upright ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

const scenes = new Map<string, HTMLImageElement>();

function sceneOf(deviceId: string): HTMLImageElement {
  const camera = DEMO_CAMERAS.find((candidate) => candidate.deviceId === deviceId) ?? DEMO_CAMERAS[0];
  let scene = scenes.get(camera.deviceId);
  if (!scene) {
    scene = new Image();
    scene.decoding = 'async';
    scene.src = camera.scene;
    scenes.set(camera.deviceId, scene);
  }
  return scene;
}

/** Settles when the scene can be drawn, so nobody takes a photo of an empty frame. */
export async function loadDemoScene(deviceId: string): Promise<void> {
  await sceneOf(deviceId).decode?.().catch(() => undefined);
}

export function isDemoSceneReady(deviceId: string): boolean {
  const scene = sceneOf(deviceId);
  return typeof scene.decode !== 'function' || (scene.complete && scene.naturalWidth > 0);
}

export interface SourceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Part of the scene that the camera sees at a moment, moving a little like a camera held by hand. */
export function demoView(
  scene: { width: number; height: number },
  frame: { width: number; height: number },
  seconds: number
): SourceRect {
  const closeness = 1.07 + 0.012 * Math.sin(seconds * 0.31);
  const scale = Math.min(scene.width / frame.width, scene.height / frame.height) / closeness;
  const width = frame.width * scale;
  const height = frame.height * scale;
  const reach = Math.min(width, height) * 0.011;
  const dx = reach * (Math.sin(seconds * 0.53) + 0.45 * Math.sin(seconds * 1.37 + 1.1));
  const dy = reach * (Math.sin(seconds * 0.41 + 2.0) + 0.45 * Math.sin(seconds * 1.13));
  return { x: (scene.width - width) / 2 + dx, y: (scene.height - height) / 2 + dy, width, height };
}

/** A live camera stream of one of the demo scenes. */
export function createDemoStream(deviceId: string, size = demoFrameSize()): MediaStream {
  if (typeof document === 'undefined') return {} as MediaStream;
  const camera = DEMO_CAMERAS.find((candidate) => candidate.deviceId === deviceId) ?? DEMO_CAMERAS[0];

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  const scene = sceneOf(camera.deviceId);

  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const startedAt = performance.now();
  let active = true;

  const draw = () => {
    if (!active || !ctx) return;
    if (scene.complete && scene.naturalWidth > 0) {
      const seconds = still ? 0 : (performance.now() - startedAt) / 1000;
      const view = demoView({ width: scene.naturalWidth, height: scene.naturalHeight }, size, seconds);
      ctx.drawImage(scene, view.x, view.y, view.width, view.height, 0, 0, size.width, size.height);
    } else {
      ctx.fillStyle = '#26302F';
      ctx.fillRect(0, 0, size.width, size.height);
    }
    requestAnimationFrame(draw);
  };
  draw();

  if (typeof canvas.captureStream !== 'function') return new MediaStream();

  const stream = canvas.captureStream(30);
  const track = stream.getVideoTracks()[0];
  if (track) {
    const readSettings = track.getSettings?.bind(track);
    track.getSettings = () => ({
      ...readSettings?.(),
      width: size.width,
      height: size.height,
      aspectRatio: size.width / size.height,
      frameRate: 30,
      deviceId: camera.deviceId,
      facingMode: camera.facingMode,
    });
    const stop = track.stop?.bind(track);
    track.stop = () => {
      active = false;
      stop?.();
    };
  }
  return stream;
}
