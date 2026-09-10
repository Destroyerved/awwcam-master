import { useEffect, useCallback, type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';

export interface FirstTimeHintProps {
  onDismiss?: () => void;
  className?: string;
}

export const FirstTimeHint: FC<FirstTimeHintProps> = ({ onDismiss, className = '' }) => {
  const { hasSeenFirstTimeHint, setHasSeenFirstTimeHint } = useUIStore();

  const handleDismiss = useCallback(() => {
    setHasSeenFirstTimeHint(true);
    onDismiss?.();
  }, [setHasSeenFirstTimeHint, onDismiss]);

  // Auto-dismiss after 6.5 seconds
  useEffect(() => {
    if (hasSeenFirstTimeHint) return;

    const timer = setTimeout(() => {
      handleDismiss();
    }, 6500);

    return () => clearTimeout(timer);
  }, [hasSeenFirstTimeHint, handleDismiss]);

  if (hasSeenFirstTimeHint) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="First-time guidance"
      data-testid="first-time-hint"
      className={`pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2 bg-gray-950/95 border border-gray-700 text-gray-200 text-xs shadow-scrim-lg backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200 max-w-sm mx-auto ${className}`}
    >
      <div className="flex items-center space-x-2">
        <span className="text-gray-200 font-bold text-xs" aria-hidden="true">
          ✦
        </span>
        <span className="hud-label text-[11px] tracking-hud uppercase font-medium text-gray-200">
          TIP: SWIPE OR TAP BELOW TO SWITCH FILM LOOKS & DARKROOM TONES
        </span>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        data-testid="dismiss-first-time-hint-btn"
        aria-label="Dismiss hint"
        className="text-gray-400 hover:text-white px-1 py-0.5 text-xs font-mono transition-fade-120 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
      >
        ✕
      </button>
    </aside>
  );
};
