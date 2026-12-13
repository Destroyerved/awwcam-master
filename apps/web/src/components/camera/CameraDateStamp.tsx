import { type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';

export interface CameraDateStampProps {
  className?: string;
}

export const CameraDateStamp: FC<CameraDateStampProps> = ({ className = '' }) => {
  const { digicamSettings } = useDigicamStore();

  if (!digicamSettings?.dateStamp) return null;

  const today = new Date();
  const yy = String(today.getFullYear()).slice(-2);
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const dateFormatted = `'${yy} ${mm} ${dd}`;

  return (
    <div
      data-testid="camera-date-stamp"
      aria-hidden="true"
      className={`fixed bottom-[calc(env(safe-area-inset-bottom)+7.5rem)] right-5 sm:bottom-[calc(env(safe-area-inset-bottom)+8.5rem)] sm:right-8 z-20 pointer-events-none select-none ${className}`}
    >
      <div className="font-mono text-sm sm:text-base font-bold text-[#FF8500] tracking-[0.2em] drop-shadow-[0_0_4px_rgba(255,133,0,0.8)] opacity-90">
        {dateFormatted}
      </div>
    </div>
  );
};
