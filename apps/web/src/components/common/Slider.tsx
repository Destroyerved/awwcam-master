import { type ChangeEvent, type FC, type KeyboardEvent } from 'react';

export interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue?: string;
  onChange: (value: number) => void;
  /** Called when the user begins a pointer-drag on the slider thumb */
  onDragStart?: () => void;
  /** Called when the user releases a pointer-drag on the slider thumb */
  onDragEnd?: () => void;
  className?: string;
}

export const Slider: FC<SliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  displayValue,
  onChange,
  onDragStart,
  onDragEnd,
  className = '',
}) => {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    onChange(parseFloat(e.target.value));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      const largeStep = (max - min) / 5;
      onChange(Math.min(value + largeStep, max));
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      const largeStep = (max - min) / 5;
      onChange(Math.max(value - largeStep, min));
    }
  };

  const formattedDisplay =
    displayValue !== undefined
      ? displayValue
      : unit === '%'
      ? `${Math.round(value)}%`
      : value > 0 && min < 0
      ? `+${value}${unit}`
      : `${value}${unit}`;

  return (
    <div className={`w-full select-none ${className}`} data-testid={`slider-group-${id}`}>
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={id} className="cursor-pointer text-gray-300">
          {label}
        </label>
        <span className="font-semibold tabular-nums text-foreground" data-testid={`slider-value-${id}`}>
          {formattedDisplay}
        </span>
      </div>

      <input
        id={id}
        type="range"
        role="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPointerDown={onDragStart}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={formattedDisplay}
        className="block h-9 w-full"
      />
    </div>
  );
};
