import type { FC } from 'react';

export const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';
export const CHIP = `h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-full bg-gray-800 px-4 text-sm font-semibold text-gray-200 transition-colors hover:bg-gray-700 disabled:opacity-60 ${FOCUS}`;
export const CHIP_ON = '!bg-blush !text-ink';
export const ACTION = `h-14 cursor-pointer rounded-full text-base font-bold transition-[filter,background-color] disabled:opacity-75 ${FOCUS}`;

const TOOL_ICONS = {
  compare: 'M12 3v18M8 7H4v10h4M16 7h4v10h-4',
  edit: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  frame: 'M4 4h16v16H4zM8 8h8v8H8z',
  texture: 'M5 5h.01M12 5h.01M19 5h.01M8.5 8.5h.01M15.5 8.5h.01M5 12h.01M12 12h.01M19 12h.01M8.5 15.5h.01M15.5 15.5h.01M5 19h.01M12 19h.01M19 19h.01',
  versions: 'M8 8h12v12H8zM16 8V4H4v12h4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.500 9.7l5.900-.8z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 11v5M12 7.800h.01',
  original: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500',
  studio: 'M3 5h18v11H3zM8 20h8M12 16v4',
  cloud: 'M7 18a4 4 0 0 1-.5-8 5.500 5.500 0 0 1 10.700-1A4.500 4.500 0 0 1 17 18z',
} as const;

export interface ToolProps {
  testId: string;
  label: string;
  ariaLabel: string;
  icon: keyof typeof TOOL_ICONS;
  isOn?: boolean;
  isUsed?: boolean;
  disabled?: boolean;
  className?: string;
  onClick: () => void;
}

/** Round icon button with its name below, for the things you can do with a photo */
export const Tool: FC<ToolProps> = ({ testId, label, ariaLabel, icon, isOn = false, isUsed = false, disabled = false, className = '', onClick }) => (
  <button
    type="button"
    onClick={onClick}
    data-testid={testId}
    aria-label={ariaLabel}
    aria-pressed={isOn}
    disabled={disabled}
    className={`flex min-w-14 cursor-pointer flex-col items-center gap-1 rounded-2xl p-1 text-xs font-semibold ${FOCUS} ${isOn ? 'text-blush' : 'text-gray-300 hover:text-white'} disabled:opacity-50 ${className}`}
  >
    <span
      className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${isOn ? 'bg-blush text-ink' : 'bg-gray-800'}`}
    >
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={icon === 'texture' ? 2.8 : 1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={TOOL_ICONS[icon]} fill={icon === 'star' && isOn ? 'currentColor' : 'none'} />
      </svg>
      {isUsed && !isOn && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-accent" />}
    </span>
    {label}
  </button>
);
