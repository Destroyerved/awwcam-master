import { type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';

export interface AdjustmentTriggerProps {
  className?: string;
}

export const AdjustmentTrigger: FC<AdjustmentTriggerProps> = ({ className = '' }) => {
  const { toggleAdjustOpen, isAdjustOpen } = useUIStore();

  return (
    <button
      type="button"
      onClick={toggleAdjustOpen}
      data-testid="adjustment-trigger-btn"
      aria-label="Open Adjustments"
      aria-expanded={isAdjustOpen}
      className={`px-1.5 py-3 sm:px-2 sm:py-4 flex flex-col items-center justify-center font-mono text-[9px] sm:text-[10px] tracking-hud uppercase border transition-all cursor-pointer ${
        isAdjustOpen
          ? 'bg-[#F5F5F0] text-black border-[#F5F5F0] font-black'
          : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900'
      } ${className}`}
      style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
    >
      ADJUST
    </button>
  );
};
