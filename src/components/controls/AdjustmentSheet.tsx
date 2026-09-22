import { type FC, useEffect, useRef } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { PrimaryImageControls } from './PrimaryImageControls';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface AdjustmentSheetProps {
  className?: string;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const AdjustmentSheet: FC<AdjustmentSheetProps> = ({ className = '', rendererPush }) => {
  const { isAdjustOpen, setAdjustOpen } = useUIStore();
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAdjustOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setAdjustOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdjustOpen, setAdjustOpen]);

  if (!isAdjustOpen) return null;

  return (
    <div
      data-testid="adjustment-sheet-backdrop"
      className="fixed inset-0 z-40 flex bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 justify-start"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setAdjustOpen(false);
        }
      }}
    >
      <aside
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Image Adjustments"
        data-testid="adjustment-sheet"
        onClick={(e) => e.stopPropagation()}
        className={`w-[85vw] max-w-[360px] sm:w-[320px] md:w-[360px] h-full bg-[#0A0A0A] border-r border-gray-800 text-[#F5F5F0] flex flex-col shadow-2xl z-50 overflow-hidden select-none animate-in slide-in-from-left duration-250 ${className}`}
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-800 flex items-center justify-between shrink-0 bg-[#0A0A0A]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
            <h2 className="font-mono text-xs tracking-widest uppercase font-bold text-[#F5F5F0]">
              ADJUSTMENTS
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setAdjustOpen(false)}
            data-testid="close-adjustment-sheet-btn"
            aria-label="Close Adjustments Sheet"
            className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-gray-800 text-gray-400 hover:text-white hover:border-gray-600 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 hide-scrollbar">
          <p className="font-mono text-[10px] text-gray-400 leading-relaxed">
            Modify the foundational Look, Tone, and Palette mapping.
          </p>
          
          <PrimaryImageControls rendererPush={rendererPush} />
        </div>
      </aside>

      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
};
