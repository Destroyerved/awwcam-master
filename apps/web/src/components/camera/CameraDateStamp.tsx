import { useEffect, useRef, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFrameStore } from '../../stores/frameStore';
import { drawDateStamp, formatDateStamp } from '../../utils/dateStamp';

export interface CameraDateStampProps {
  /** Size of the picture on screen. The date sits in its corner just like on the photo. */
  width: number;
  height: number;
  className?: string;
}

/** The date in the corner of the viewfinder, where it will be on the photo or video. */
export const CameraDateStamp: FC<CameraDateStampProps> = ({ width, height, className = '' }) => {
  const isOn = useDigicamStore((state) => state.digicamSettings?.dateStamp);
  const color = useDigicamStore((state) => state.activeDigicam.camera?.stampColor);
  // The Digicam Date frame shows a date of its own
  const hasDateFrame = useFrameStore((state) => state.settings.frameId === 'digicam_date');
  const canvas = useRef<HTMLCanvasElement>(null);
  const today = formatDateStamp();
  const isShown = isOn && !hasDateFrame;

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    const density = Math.min(window.devicePixelRatio || 1, 3);
    element.width = Math.round(width * density);
    element.height = Math.round(height * density);
    drawDateStamp(ctx, element.width, element.height, today, color);
  }, [isShown, width, height, today, color]);

  if (!isShown) return null;

  return (
    <canvas
      ref={canvas}
      data-testid="camera-date-stamp"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full select-none ${className}`}
    />
  );
};
