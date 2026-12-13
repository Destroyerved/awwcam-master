import { type FC, type KeyboardEvent } from 'react';
import { useCaptureStore } from '../../stores/captureStore';
import { TimerMode } from '../../types/capture';

interface TimerControlProps {
  onClose?: () => void;
  className?: string;
}

const TIMER_OPTIONS: { label: string; value: TimerMode }[] = [
  { label: 'OFF', value: 0 },
  { label: '3S', value: 3 },
  { label: '5S', value: 5 },
  { label: '10S', value: 10 },
];

export const TimerControl: FC<TimerControlProps> = ({ onClose, className = '' }) => {
  const { timerMode, setTimerMode } = useCaptureStore();

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TIMER_OPTIONS.findIndex((opt) => opt.value === timerMode);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % TIMER_OPTIONS.length;
      setTimerMode(TIMER_OPTIONS[nextIndex].value);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + TIMER_OPTIONS.length) % TIMER_OPTIONS.length;
      setTimerMode(TIMER_OPTIONS[prevIndex].value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Self-timer delay"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="timer-control"
      className={`
        inline-flex items-center
        bg-gray-950/90 border border-gray-800
        p-1 backdrop-blur-sm shadow-scrim
        outline-none focus-visible:ring-1 focus-visible:ring-gray-400
        select-none rounded-none
        ${className}
      `}
    >
      <div className="flex items-center space-x-1">
        {TIMER_OPTIONS.map((option) => {
          const isActive = timerMode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isActive}
              data-testid={`timer-btn-${option.value}`}
              onClick={() => {
                setTimerMode(option.value);
                onClose?.();
              }}
              className={`
                px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-[36px] flex items-center justify-center
                hud-label text-xs tracking-hud uppercase
                border transition-fade-120
                cursor-pointer rounded-none
                ${
                  isActive
                    ? 'bg-gray-100 text-gray-950 border-gray-100 font-bold'
                    : 'bg-transparent text-gray-400 hover:text-gray-200 border-transparent hover:border-gray-800'
                }
              `}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close timer selector"
          className="ml-2 px-1.5 py-1 text-gray-400 hover:text-gray-200 text-xs border border-transparent hover:border-gray-800 transition-fade-120 cursor-pointer rounded-none"
        >
          ✕
        </button>
      )}
    </div>
  );
};
