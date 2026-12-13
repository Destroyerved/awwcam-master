import { type FC } from 'react';
import { useCaptureStore } from '../../stores/captureStore';

interface CountdownOverlayProps {
  className?: string;
}

export const CountdownOverlay: FC<CountdownOverlayProps> = ({ className = '' }) => {
  const { flowState, countdownRemaining } = useCaptureStore();

  if (flowState !== 'counting_down' || countdownRemaining <= 0) {
    return null;
  }

  const isFinalSecond = countdownRemaining === 1;

  return (
    <div
      data-testid="countdown-overlay"
      aria-live="assertive"
      aria-atomic="true"
      className={`
        absolute inset-0 z-30 pointer-events-none
        flex flex-col items-center justify-center
        ${className}
      `}
    >
      {/* Large Tabular Numeral */}
      <div
        key={countdownRemaining}
        data-testid="countdown-numeral"
        className={`
          font-tabular font-mono font-black
          text-8xl sm:text-9xl md:text-[12rem] leading-none
          select-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]
          transition-colors duration-150
          motion-safe:animate-[countdown-pop_0.9s_cubic-bezier(0.16,1,0.3,1)]
          motion-reduce:animate-none
          ${isFinalSecond ? 'text-accent' : 'text-gray-50'}
        `}
      >
        {countdownRemaining}
      </div>

      {/* Subtext indicator */}
      <div className="mt-4 px-3 py-1 bg-gray-950/80 border border-gray-800 backdrop-blur-sm shadow-scrim">
        <span
          className={`hud-label text-xs tracking-hud uppercase ${
            isFinalSecond ? 'text-accent font-bold' : 'text-gray-300'
          }`}
        >
          {isFinalSecond ? 'HOLD STEADY' : 'TAP SHUTTER TO CANCEL'}
        </span>
      </div>
    </div>
  );
};
