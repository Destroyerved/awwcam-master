import { type FC, useEffect, useRef } from 'react';
import { useFilterStore } from '../../stores/filterStore';
import { useUIStore } from '../../stores/uiStore';
import { getPhotoModeById } from '../../photoModes';
import { PhotoModeList } from './PhotoModeList';
import { PhotoModeControls } from './PhotoModeControls';

export interface PhotoModeSidebarProps {
  className?: string;
}

export const PhotoModeSidebar: FC<PhotoModeSidebarProps> = ({ className = '' }) => {
  const isOpen = useUIStore((state) => state.isPhotoModeSidebarOpen);
  const setOpen = useUIStore((state) => state.setPhotoModeSidebarOpen);
  const activePhotoModeId = useFilterStore((state) => state.activePhotoModeId);

  const sidebarRef = useRef<HTMLDivElement>(null);
  const mode = getPhotoModeById(activePhotoModeId);
  const isModeActive = activePhotoModeId && activePhotoModeId !== 'none';

  // Handle Escape key to close
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, setOpen]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="photo-mode-sidebar-backdrop"
      className="fixed inset-0 z-40 flex bg-black/40 backdrop-blur-[2px] transition-opacity duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setOpen(false);
        }
      }}
    >
      {/* ── SIDEBAR DRAWER (Slides in from LEFT on desktop / bottom-side on mobile) ── */}
      <aside
        ref={sidebarRef}
        role="dialog"
        aria-modal="true"
        aria-label="Photo Mode Instrument Sidebar"
        data-testid="photo-mode-sidebar"
        onClick={(e) => e.stopPropagation()}
        className={`w-[85vw] max-w-[360px] sm:w-[320px] md:w-[360px] h-full bg-[#0A0A0A] border-r border-gray-800 text-[#F5F5F0] flex flex-col shadow-2xl z-50 overflow-hidden select-none animate-in slide-in-from-left duration-250 ${className}`}
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-800 flex items-center justify-between shrink-0 bg-[#0A0A0A]">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
            <h2 className="font-mono text-xs tracking-widest uppercase font-bold text-[#F5F5F0]">
              PHOTO MODE
            </h2>
            {isModeActive && (
              <span className="font-mono text-[9px] text-[#E8492A] uppercase tracking-widest pl-1">
                [{mode.shortLabel || mode.name}]
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            data-testid="close-photo-mode-sidebar-btn"
            aria-label="Close Photo Mode Sidebar"
            className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-gray-800 text-gray-400 hover:text-white hover:border-gray-600 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Modes & Contextual Controls */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 hide-scrollbar">
          {/* Section description */}
          <p className="font-mono text-[10px] text-gray-400 leading-relaxed">
            Select an optical engine or visual sensor mode. Operates independently from Look, Palette, and Tone.
          </p>

          {/* Mode List */}
          <PhotoModeList />

          {/* Contextual Parameters when a mode is selected */}
          {isModeActive && <PhotoModeControls />}
        </div>

        {/* Footer State Summary */}
        <div className="p-3 border-t border-gray-900 bg-black/60 text-center shrink-0">
          <span className="font-mono text-[9px] tracking-widest text-gray-500 uppercase">
            ACTIVE: {isModeActive ? mode.name : 'PASSTHROUGH (NONE)'}
          </span>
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
