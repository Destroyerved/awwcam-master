import { useEffect, useCallback, type FC } from 'react';
import { isDemoCamera } from '../../capture/demoCamera';
import { useCameraStore } from '../../stores/cameraStore';
import { useUIStore } from '../../stores/uiStore';

export interface FirstTimeHintProps {
  onDismiss?: () => void;
  className?: string;
}

export const FirstTimeHint: FC<FirstTimeHintProps> = ({ onDismiss, className = '' }) => {
  const { hasSeenFirstTimeHint, setHasSeenFirstTimeHint } = useUIStore();
  // The demo has a message of its own in this place, so this one goes below it
  const showsDemo = useCameraStore((state) => isDemoCamera(state.activeDeviceId));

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
      className={`pointer-events-auto mx-auto flex w-fit items-center gap-1 rounded-full bg-blush py-1 pl-4 pr-1 text-sm font-semibold text-ink shadow-xl duration-200 animate-in fade-in ${
        showsDemo ? 'mt-12' : ''
      } ${className}`}
    >
      <span>Swipe the picture to change the look</span>
      <button
        type="button"
        onClick={handleDismiss}
        data-testid="dismiss-first-time-hint-btn"
        aria-label="Dismiss hint"
        className="cursor-pointer rounded-full px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        ✕
      </button>
    </aside>
  );
};
