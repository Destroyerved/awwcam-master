import type { FC } from 'react';

interface IconProps {
  className?: string;
}

/** The bolt alone when the flash is on, with an A for automatic, struck through when it is off. */
export const FlashIcon: FC<IconProps & { state: 'on' | 'off' | 'auto' }> = ({ className, state }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12.5 2 5 13.2h5L8.8 22 17 10h-5.4z" fill="currentColor" />
    {state === 'off' && (
      <path d="M4 3l16 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    )}
    {state === 'auto' && (
      <path d="M15.6 21l2.7-7 2.7 7M16.5 18.8h3.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    )}
  </svg>
);

export const TimerIcon: FC<IconProps> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 13.5V9.5M10 2.5h4M18.2 6.8l1.3-1.3" />
  </svg>
);
