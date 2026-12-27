import { type FC, type ReactNode } from 'react';

export interface PhotoModeSliderProps {
  id: string;
  testId?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue: string;
  onChange: (val: number) => void;
}

export const PhotoModeSlider: FC<PhotoModeSliderProps> = ({
  id,
  testId,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  displayValue,
  onChange,
}) => {
  return (
    <div className="w-full flex flex-col gap-1 py-1 text-[13px]">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-gray-400 font-bold">
          {label}
        </label>
        <span className="text-accent font-bold tabular-nums">
          {displayValue}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        type="range"
        id={id}
        data-testid={testId || id}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full cursor-pointer accent-foreground focus-visible:ring-1 focus-visible:ring-gray-300 h-7"
      />
    </div>
  );
};

export interface PhotoModeToggleProps {
  id: string;
  testId?: string;
  label: string;
  enabled: boolean;
  onToggle: () => void;
  className?: string;
}

export const PhotoModeToggle: FC<PhotoModeToggleProps> = ({
  id,
  testId,
  label,
  enabled,
  onToggle,
  className = '',
}) => {
  return (
    <button
      type="button"
      id={id}
      data-testid={testId || id}
      onClick={onToggle}
      aria-pressed={enabled}
      className={`py-1.5 px-3 text-[13px] border text-center transition-all cursor-pointer ${
 enabled
 ? 'border-foreground bg-gray-900 text-foreground font-bold shadow-sm'
 : 'border-gray-800 bg-transparent text-gray-500 hover:text-gray-400 hover:border-gray-700'
 } ${className} rounded-xl`}
    >
      {label}: {enabled ? 'On' : 'Off'}
    </button>
  );
};

export interface PhotoModeOptionGroupProps {
  label: string;
  children: ReactNode;
}

export const PhotoModeOptionGroup: FC<PhotoModeOptionGroupProps> = ({ label, children }) => {
  return (
    <div className="space-y-1.5 py-1">
      <span className="text-[13px] text-gray-400 font-bold">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
};
