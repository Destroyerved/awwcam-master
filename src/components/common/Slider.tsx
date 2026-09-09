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

  // Percentage for track highlight
  const percent = Math.min(Math.max(((value - min) / (max - min)) * 100, 0), 100);

  return (
    <div className={`flex flex-col space-y-1.5 w-full select-none ${className}`} data-testid={`slider-group-${id}`}>
      <div className="flex items-center justify-between text-xs">
        <label
          htmlFor={id}
          className="hud-label text-[11px] tracking-hud uppercase text-gray-300 font-semibold cursor-pointer"
        >
          {label}
        </label>
        <span
          className="font-mono font-tabular text-[11px] text-gray-100 font-medium px-1.5 py-0.5 bg-gray-900 border border-gray-800"
          data-testid={`slider-value-${id}`}
        >
          {formattedDisplay}
        </span>
      </div>

      <div className="relative flex items-center h-7 sm:h-6">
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
          className="w-full h-2 sm:h-1.5 bg-gray-800 appearance-none cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300 focus-visible:ring-offset-1 focus-visible:ring-offset-background [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 sm:[&::-webkit-slider-thumb]:w-3.5 sm:[&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:bg-gray-100 [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-gray-900 [&::-webkit-slider-thumb]:hover:bg-white [&::-webkit-slider-thumb]:active:scale-110 [&::-webkit-slider-thumb]:transition-all [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 sm:[&::-moz-range-thumb]:w-3.5 sm:[&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:bg-gray-100 [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-gray-900 [&::-moz-range-thumb]:hover:bg-white [&::-moz-range-thumb]:rounded-none"
          style={{
            background: `linear-gradient(to right, #F5F5F0 0%, #F5F5F0 ${percent}%, #2E2E2A ${percent}%, #2E2E2A 100%)`,
          }}
        />
      </div>
    </div>
  );
};
