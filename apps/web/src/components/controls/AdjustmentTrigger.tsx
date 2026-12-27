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
      className={`px-1.5 py-3 sm:px-2 sm:py-4 flex flex-col items-center justify-center text-[13px] sm:text-[13px] border transition-all cursor-pointer ${
 isAdjustOpen
 ? 'bg-foreground text-black border-foreground font-black'
 : 'bg-black/80 border-gray-800 text-gray-300 hover:text-white hover:border-gray-600 hover:bg-gray-900'
 } ${className} rounded-xl`}
      style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
    >
      Adjust
    </button>
  );
};
