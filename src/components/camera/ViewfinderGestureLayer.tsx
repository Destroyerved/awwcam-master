import { useRef, type FC, type TouchEvent, type WheelEvent } from 'react';
import { useCameraStore, getZoomRange } from '../../stores/cameraStore';
import { zoomFromPinch } from '../../camera/zoom';

function touchDistance(touches: TouchEvent['touches']): number {
  const a = touches[0];
  const b = touches[1];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/**
 * Invisible layer over the viewfinder (below the controls) that turns a two-finger pinch, or a
 * mouse wheel on desktop, into zoom.
 */
export const ViewfinderGestureLayer: FC = () => {
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);

  const range = () => getZoomRange(useCameraStore.getState().capabilities);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length === 2) {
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
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const { zoom, setZoom } = useCameraStore.getState();
    const { min, max } = range();
    const next = Math.min(max, Math.max(min, zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    setZoom(Math.round(next * 10) / 10);
  };

  return (
    <div
      data-testid="viewfinder-gesture-layer"
      aria-hidden="true"
      className="fixed inset-0 z-[1]"
      style={{ touchAction: 'none' }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onWheel={handleWheel}
    />
  );
};
