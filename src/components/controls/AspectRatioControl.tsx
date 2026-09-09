import { type FC } from 'react';
import { AspectRatio } from '../../types/capture';
import { useCaptureStore } from '../../stores/captureStore';

const RATIOS: { value: AspectRatio; label: string }[] = [
  { value: '4:3', label: '4:3' },
  { value: '3:2', label: '3:2' },
  { value: '1:1', label: '1:1' },
  { value: '16:9', label: '16:9' },
];

interface AspectRatioControlProps {
  onClose?: () => void;
}

export const AspectRatioControl: FC<AspectRatioControlProps> = ({ onClose }) => {
  const { aspectRatio, setAspectRatio } = useCaptureStore();

  const handleSelect = (ratio: AspectRatio) => {
    setAspectRatio(ratio);
    onClose?.();
  };

  return (
    <div
      className="bg-gray-950/85 border border-gray-800 backdrop-blur-sm shadow-scrim"
      data-testid="aspect-ratio-control"
      role="radiogroup"
      aria-label="Aspect ratio"
    >
      <div className="px-3 py-2 border-b border-gray-800">
        <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
          FRAME RATIO
        </span>
      </div>

      <div className="flex flex-col">
        {RATIOS.map(({ value, label }) => {
          const isActive = aspectRatio === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => handleSelect(value)}
              data-testid={`ratio-${value.replace(':', '-')}`}
              className={`
                px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase text-left
                border-b border-gray-800/50 last:border-b-0
                transition-fade-120 cursor-pointer
                ${
                  isActive
                    ? 'bg-gray-100 text-gray-950 font-bold'
                    : 'text-gray-400 hover:bg-gray-900 hover:text-gray-100'
                }
              `}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
