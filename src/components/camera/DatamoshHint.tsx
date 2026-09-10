import { useEffect, useCallback, type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { useFilterStore } from '../../stores/filterStore';

export interface DatamoshHintProps {
  onDismiss?: () => void;
  className?: string;
}

export const DatamoshHint: FC<DatamoshHintProps> = ({ onDismiss, className = '' }) => {
  const { hasSeenDatamoshHint, setHasSeenDatamoshHint } = useUIStore();
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  const isDatamoshActive = activePhotoModeId === 'datamosh';

  const handleDismiss = useCallback(() => {
    setHasSeenDatamoshHint(true);
    onDismiss?.();
  }, [setHasSeenDatamoshHint, onDismiss]);

  // Auto-dismiss after 6.5 seconds when active
  useEffect(() => {
    if (hasSeenDatamoshHint || !isDatamoshActive) return;

    const timer = setTimeout(() => {
      handleDismiss();
    }, 6500);

    return () => clearTimeout(timer);
  }, [hasSeenDatamoshHint, isDatamoshActive, handleDismiss]);

  if (hasSeenDatamoshHint || !isDatamoshActive) {
    return null;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-label="Datamosh guidance"
      data-testid="datamosh-hint"
      className={`pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2 bg-gray-950/95 border border-gray-700 text-gray-200 text-xs shadow-scrim-lg backdrop-blur-md animate-in fade-in slide-in-from-bottom-2 duration-200 max-w-sm mx-auto ${className}`}
    >
      <div className="flex items-center space-x-2">
        <span className="text-[#E8492A] font-bold text-xs" aria-hidden="true">
          ✦
        </span>
        <span className="hud-label text-[11px] tracking-hud uppercase font-medium text-gray-200">
          TIP: MOVE TO GENERATE CORRUPTION
        </span>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        data-testid="dismiss-datamosh-hint-btn"
        aria-label="Dismiss datamosh hint"
        className="text-gray-400 hover:text-white px-1 py-0.5 text-xs font-mono transition-fade-120 cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-gray-300"
      >
        ✕
      </button>
    </aside>
  );
};
