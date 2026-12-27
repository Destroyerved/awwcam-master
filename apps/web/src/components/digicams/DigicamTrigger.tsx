import { type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';

export interface DigicamTriggerProps {
  className?: string;
}

export const DigicamTrigger: FC<DigicamTriggerProps> = ({ className = '' }) => {
  const { toggleDigicamSidebar } = useDigicamStore();

  return (
    <button
      type="button"
      onClick={toggleDigicamSidebar}
      data-testid="digicam-trigger"
      aria-label="Select Digicam Mode"
      className={`flex items-center space-x-1.5 px-3 py-2 min-h-[44px] bg-black/80 border border-gray-800 text-gray-200 text-[13px] hover:bg-gray-900 hover:text-white hover:border-gray-600 active:bg-gray-800 transition-all cursor-pointer ${className} rounded-xl`}
    >
      <span className="text-accent font-bold">Looks</span>
    </button>
  );
};
