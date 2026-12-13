import { type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { formatDateStamp } from '../../utils/dateStamp';

export interface CameraDateStampProps {
  className?: string;
  /** 'frame': in the corner of the capture frame (where it lands on the photo); 'screen': above the controls */
  placement?: 'frame' | 'screen';
}

export const CameraDateStamp: FC<CameraDateStampProps> = ({ className = '', placement = 'screen' }) => {
  const { digicamSettings } = useDigicamStore();

  if (!digicamSettings?.dateStamp) return null;

  const dateFormatted = formatDateStamp();

  return (
    <div
      data-testid="camera-date-stamp"
      aria-hidden="true"
      className={`${
        placement === 'frame'
          ? 'absolute bottom-2 right-3'
          : 'fixed bottom-[calc(env(safe-area-inset-bottom)+10rem)] right-5 sm:bottom-[calc(env(safe-area-inset-bottom)+11rem)] sm:right-8'
      } z-20 pointer-events-none select-none ${className}`}
    >
      <div className="font-mono text-sm sm:text-base font-bold text-[#FF8500] tracking-[0.2em] drop-shadow-[0_0_4px_rgba(255,133,0,0.8)] opacity-90">
        {dateFormatted}
      </div>
    </div>
  );
};
