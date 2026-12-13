import { useEffect, useRef, type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { FiltersPanel } from './FiltersPanel';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface FiltersSidebarProps {
  className?: string;
  onClose?: () => void;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
}

/**
 * Dedicated FILTERS Sidebar Component.
 *
 * Desktop width: 300–340px (`w-[85vw] max-w-[340px] sm:w-[320px] md:w-[340px]`).
 * Renders the vertical list of photographic presets.
 */
export const FiltersSidebar: FC<FiltersSidebarProps> = ({
  className = '',
  onClose,
  rendererPush,
}) => {
  const isOpen = useUIStore((state) => state.isFiltersSidebarOpen);
  const setOpen = useUIStore((state) => state.setFiltersSidebarOpen);
  const sidebarRef = useRef<HTMLDivElement>(null);

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      setOpen(false);
    }
  };

  // Keyboard Escape listener
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="filters-sidebar-backdrop"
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
        aria-label="Photographic Filters"
        data-testid="filters-sidebar"
        onClick={(e) => e.stopPropagation()}
        className={`absolute right-0 w-[85vw] max-w-[340px] sm:w-[320px] md:w-[340px] h-full bg-[#0A0A0A]/95 backdrop-blur-2xl border-l border-white/10 text-[#F5F5F0] flex flex-col shadow-2xl z-50 overflow-hidden select-none animate-in slide-in-from-right duration-250 ${className}`}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/60">
          <div className="flex items-center gap-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-pulse" aria-hidden="true" />
            <div>
              <h2 className="font-mono text-xs font-black tracking-widest uppercase text-[#F5F5F0]">
                FILTERS
              </h2>
              <span className="font-mono text-[8px] tracking-[0.2em] text-gray-400 uppercase">
                PREDEFINED LOOKS
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            data-testid="close-filters-sidebar-btn"
            aria-label="Close Filters Sidebar"
            className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-white/10 rounded-md text-gray-400 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 hide-scrollbar">
          <FiltersPanel rendererPush={rendererPush} />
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
