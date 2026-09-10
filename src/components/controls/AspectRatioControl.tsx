import { type FC } from 'react';
import { AspectRatio } from '../../types/capture';
import { useCaptureStore } from '../../stores/captureStore';
import { useFilterStore } from '../../stores/filterStore';

const STANDARD_RATIOS: { value: AspectRatio; label: string }[] = [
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
  const { activePhotoModeId } = useFilterStore();

  const isReceiptMode = activePhotoModeId === 'receipt' || activePhotoModeId === 'receipt-paper';

  const handleSelect = (ratio: AspectRatio) => {
    if (isReceiptMode) return;
    setAspectRatio(ratio);
    onClose?.();
  };

  const ratios = isReceiptMode
    ? [{ value: '3:7' as AspectRatio, label: '3:7 (RECEIPT ROLL)' }]
    : STANDARD_RATIOS;

  return (
    <div
      className="bg-gray-950/85 border border-gray-800 backdrop-blur-sm shadow-scrim"
      data-testid="aspect-ratio-control"
      role="radiogroup"
      aria-label="Aspect ratio"
    >
      <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between">
        <span className="hud-label text-[10px] tracking-hud uppercase text-gray-400">
          FRAME RATIO
        </span>
        {isReceiptMode && (
          <span className="hud-label text-[9px] tracking-hud uppercase text-amber-400 font-mono">
            [MODE LOCKED]
          </span>
        )}
      </div>

      <div className="flex flex-col">
        {ratios.map(({ value, label }) => {
          const isActive = aspectRatio === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={isReceiptMode}
              onClick={() => handleSelect(value)}
              data-testid={`ratio-${value.replace(':', '-')}`}
              className={`
                px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] flex items-center hud-label text-xs tracking-hud uppercase text-left
                border-b border-gray-800/50 last:border-b-0
                transition-fade-120
                ${
                  isReceiptMode
                    ? 'bg-gray-200 text-gray-950 font-bold cursor-default'
                    : isActive
                    ? 'bg-gray-100 text-gray-950 font-bold cursor-pointer'
                    : 'text-gray-400 hover:bg-gray-900 hover:text-gray-100 cursor-pointer'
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
