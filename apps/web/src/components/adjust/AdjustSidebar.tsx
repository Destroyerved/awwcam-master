import { useEffect, useRef, type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { AdjustPanel } from './AdjustPanel';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface AdjustSidebarProps {
  className?: string;
  onClose?: () => void;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

export const AdjustSidebar: FC<AdjustSidebarProps> = ({
  className = '',
  onClose,
  rendererPush,
}) => {
  const { isAdjustOpen, setAdjustOpen } = useUIStore();
  const sidebarRef = useRef<HTMLDivElement>(null);

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      setAdjustOpen(false);
    }
  };

  useEffect(() => {
    if (!isAdjustOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdjustOpen]);

  if (!isAdjustOpen) return null;

  return (
    <div
      data-testid="adjust-sidebar-backdrop"
      className="fixed inset-0 z-40 flex bg-black/40 backdrop-blur-[2px] transition-opacity duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <aside
        ref={sidebarRef}
        role="dialog"
        aria-modal="true"
        aria-label="Image Adjustments"
        data-testid="adjust-sidebar"
        onClick={(e) => e.stopPropagation()}
        className={`absolute right-0 w-[85vw] max-w-[360px] sm:w-[320px] md:w-[360px] h-full bg-[#0A0A0A]/95 backdrop-blur-2xl border-l border-white/10 text-[#F5F5F0] flex flex-col shadow-2xl z-50 overflow-hidden select-none animate-in slide-in-from-right duration-250 ${className}`}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/60">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
            <div>
              <h2 className="font-mono text-xs tracking-widest uppercase font-bold text-[#F5F5F0]">
                ADJUST
              </h2>
              <span className="font-mono text-[8px] tracking-widest text-gray-400 uppercase">
                IMAGE ENGINE
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            data-testid="close-adjust-sidebar-btn"
            aria-label="Close Adjustment Sidebar"
            className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-white/10 rounded-md text-gray-400 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content: Dedicated Adjust Panel */}
        <div className="flex-1 overflow-y-auto p-4 hide-scrollbar">
          <AdjustPanel rendererPush={rendererPush} />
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
