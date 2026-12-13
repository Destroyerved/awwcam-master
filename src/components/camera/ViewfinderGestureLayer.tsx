import {
  useEffect,
  useRef,
  useState,
  type FC,
  type PointerEvent,
  type RefObject,
  type TouchEvent,
  type WheelEvent,
} from 'react';
import { useCameraStore, getZoomRange } from '../../stores/cameraStore';
import { zoomFromPinch } from '../../camera/zoom';
import {
  canAdjustExposure,
  canTapToFocus,
  focusAt,
  formatExposure,
  screenToCameraPoint,
} from '../../camera/focus';
import { useCameraControls } from '../../camera/CameraControlsContext';
import type { CameraViewHandle } from './CameraView';

const DOUBLE_TAP_MS = 300;
const TAP_SLOP_PX = 12;
const RETICLE_MS = 2800;
const SLIDER_PX = 132;

function touchDistance(touches: TouchEvent['touches']): number {
  const a = touches[0];
  const b = touches[1];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

interface Reticle {
  x: number;
  y: number;
  key: number;
}

export interface ViewfinderGestureLayerProps {
  videoRef?: RefObject<CameraViewHandle>;
}

/**
 * Invisible layer over the viewfinder, below the controls:
 * - pinch (or mouse wheel) to zoom
 * - tap to focus and meter there, with a sun slider beside the square for brightness
 * - double tap to switch between the front and back cameras
 */
export const ViewfinderGestureLayer: FC<ViewfinderGestureLayerProps> = ({ videoRef }) => {
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const multiTouchRef = useRef(false);
  const downRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const [reticle, setReticle] = useState<Reticle | null>(null);
  const controls = useCameraControls();
  const capabilities = useCameraStore((state) => state.capabilities);
  const exposure = useCameraStore((state) => state.exposure);
  const focusable = canTapToFocus(capabilities);
  const exposureRange = canAdjustExposure(capabilities) ? capabilities.exposure! : null;

  const range = () => getZoomRange(useCameraStore.getState().capabilities);

  const scheduleHide = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setReticle(null), RETICLE_MS);
  };

  useEffect(
    () => () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    },
    []
  );

  // A new camera (flip, lens change) forgets the old focus point
  useEffect(() => setReticle(null), [controls?.stream]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length >= 2) {
      multiTouchRef.current = true;
      pinchRef.current = { distance: touchDistance(event.touches), zoom: useCameraStore.getState().zoom };
    }
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const pinch = pinchRef.current;
    if (!pinch || event.touches.length !== 2) return;
    const next = zoomFromPinch(pinch.zoom, pinch.distance, touchDistance(event.touches), range());
    useCameraStore.getState().setZoom(Math.round(next * 10) / 10);
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length < 2) pinchRef.current = null;
    // Forget the pinch only once every finger is up, so lifting one finger is not a tap
    if (event.touches.length === 0) window.setTimeout(() => (multiTouchRef.current = false), 0);
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const { zoom, setZoom } = useCameraStore.getState();
    const { min, max } = range();
    const next = Math.min(max, Math.max(min, zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    setZoom(Math.round(next * 10) / 10);
  };

  const focusOnTap = (x: number, y: number) => {
    const camera = useCameraStore.getState();
    if (!canTapToFocus(camera.capabilities) && !canAdjustExposure(camera.capabilities)) return;
    const handle = videoRef?.current;
    const video = handle?.getVideoElement?.();
    const renderer = handle?.getRenderer?.() as { getDigitalZoom?: () => number } | null | undefined;
    const point = screenToCameraPoint(
      { x, y },
      { width: window.innerWidth, height: window.innerHeight },
      { width: video?.videoWidth ?? 0, height: video?.videoHeight ?? 0 },
      {
        digitalZoom: renderer?.getDigitalZoom?.() ?? 1,
        mirrored: camera.facingMode === 'user' && camera.mirrorSelfies,
      }
    );
    void focusAt(controls?.stream?.getVideoTracks()[0], camera.capabilities, point);
    camera.setExposure(0);
    setReticle({ x, y, key: Date.now() });
    scheduleHide();
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    downRef.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const down = downRef.current;
    downRef.current = null;
    if (!down || !event.isPrimary || multiTouchRef.current) return;
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_SLOP_PX) return;

    const last = lastTapRef.current;
    const isDoubleTap =
      last && event.timeStamp - last.at < DOUBLE_TAP_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 48;
    if (isDoubleTap) {
      lastTapRef.current = null;
      setReticle(null);
      void controls?.toggleFacing();
      return;
    }
    lastTapRef.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    focusOnTap(event.clientX, event.clientY);
  };

  // Sun slider: drag up to brighten, down to darken
  const setExposureFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (!exposureRange) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    const raw = exposureRange.min + fraction * (exposureRange.max - exposureRange.min);
    const stepped = Math.round(raw / exposureRange.step) * exposureRange.step;
    useCameraStore.getState().setExposure(stepped);
    scheduleHide();
  };

  const sliderFraction = exposureRange
    ? (exposure - exposureRange.min) / (exposureRange.max - exposureRange.min)
    : 0.5;

  return (
    <div
      data-testid="viewfinder-gesture-layer"
      className="fixed inset-0 z-[1]"
      style={{ touchAction: 'none' }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {reticle && (
        <div
          key={reticle.key}
          className="pointer-events-none absolute"
          style={{ left: reticle.x, top: reticle.y }}
        >
          {focusable && (
            <div
              data-testid="focus-reticle"
              aria-hidden="true"
              className="absolute h-[4.5rem] w-[4.5rem] -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-amber-300 shadow-[0_0_8px_rgba(0,0,0,0.5)] animate-[focus-pop_220ms_ease-out]"
            />
          )}
          {exposureRange && (
            <div
              data-testid="exposure-slider"
              role="slider"
              aria-label="Brightness"
              aria-valuemin={exposureRange.min}
              aria-valuemax={exposureRange.max}
              aria-valuenow={exposure}
              aria-valuetext={`${formatExposure(exposure)} EV`}
              tabIndex={0}
              className="pointer-events-auto absolute left-[3.25rem] flex w-10 -translate-y-1/2 cursor-ns-resize justify-center"
              style={{ height: SLIDER_PX }}
              onPointerDown={(event) => {
                event.stopPropagation();
                event.currentTarget.setPointerCapture?.(event.pointerId);
                setExposureFromPointer(event);
              }}
              onPointerMove={(event) => {
                if (event.buttons > 0 || event.pointerType === 'touch') setExposureFromPointer(event);
              }}
              onPointerUp={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                const step = exposureRange.step * (event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0);
                if (step) {
                  event.preventDefault();
                  useCameraStore.getState().setExposure(exposure + step);
                  scheduleHide();
                }
              }}
            >
              <span className="absolute inset-y-0 w-px bg-amber-300/70" />
              <span
                className="absolute flex h-6 w-6 -translate-y-1/2 items-center justify-center text-amber-300"
                style={{ top: `${(1 - sliderFraction) * 100}%` }}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 drop-shadow" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="12" r="4.5" />
                  <path
                    d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {exposure !== 0 && (
                <span className="absolute -top-6 whitespace-nowrap font-mono text-[10px] font-bold text-amber-300 drop-shadow">
                  {formatExposure(exposure)}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
