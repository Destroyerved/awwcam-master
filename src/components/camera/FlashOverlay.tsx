import { useState, useEffect, type FC } from 'react';

const FLASH_EVENT = 'awwcam:flash';

/**
 * Triggers the full-frame flash pulse immediately.
 * Synchronous with the frame grab.
 */
export function triggerFlash(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FLASH_EVENT));
  }
}

export const FlashOverlay: FC = () => {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let timer: number | null = null;

    const handleFlash = () => {
      // Clear any prior timer if re-triggered
      if (timer) window.clearTimeout(timer);

      setActive(true);

      timer = window.setTimeout(() => {
        setActive(false);
        timer = null;
      }, 60);
    };

    window.addEventListener(FLASH_EVENT, handleFlash);
    return () => {
      window.removeEventListener(FLASH_EVENT, handleFlash);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  if (!active) return null;

  return (
    <div
      data-testid="flash-overlay"
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none bg-white motion-reduce:opacity-0 motion-safe:animate-[flash-pulse_60ms_linear_forwards]"
    />
  );
};
