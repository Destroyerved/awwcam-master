import { useEffect, useRef, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { DigicamCollectionList } from './DigicamCollectionList';

export interface DigicamSidebarProps {
  className?: string;
  onClose?: () => void;
}

export const DigicamSidebar: FC<DigicamSidebarProps> = ({ className = '', onClose }) => {
  const { isDigicamSidebarOpen, setDigicamSidebarOpen } = useDigicamStore();
  const sidebarRef = useRef<HTMLDivElement>(null);

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      setDigicamSidebarOpen(false);
    }
  };

  // Keyboard Escape listener
  useEffect(() => {
    if (!isDigicamSidebarOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDigicamSidebarOpen]);

  if (!isDigicamSidebarOpen) return null;

  return (
    <aside
      ref={sidebarRef}
      role="dialog"
      aria-modal="true"
      aria-label="Digicam Camera Collection"
      data-testid="digicam-sidebar"
      className={`fixed right-0 top-0 bottom-0 w-[85vw] max-w-[360px] sm:w-[360px] z-40 bg-[#0A0A0A]/95 backdrop-blur-2xl border-l border-white/10 text-[#F5F5F0] flex flex-col shadow-2xl pointer-events-auto select-none animate-in slide-in-from-right duration-250 ${className}`}
    >
      {/* ── 1. HEADER: DIGICAM / CAMERA COLLECTION ── */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/60">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A] animate-pulse" aria-hidden="true" />
          <div className="flex flex-col">
            <h2 className="font-mono text-xs font-black tracking-widest uppercase text-[#F5F5F0]">
              DIGICAM
            </h2>
            <span className="font-mono text-[8px] tracking-[0.2em] text-gray-400 uppercase">
              CAMERA COLLECTION
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          data-testid="close-digicam-sidebar-btn"
          aria-label="Close Digicam Sidebar"
          className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-white/10 rounded-sm text-gray-400 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* ── 2. VERTICALLY ORGANIZED PROFILE LIST ── */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 hide-scrollbar">
        <p className="font-mono text-[9px] text-gray-400 px-1 pb-1 border-b border-white/5">
          Early-2000s CCD color science &amp; 18 analog/cinema film stocks with halation, bloom, fade and light leaks.
        </p>

        <DigicamCollectionList compact />
      </div>

      {/* ── FOOTER STATUS ── */}
      <div className="p-3 border-t border-white/10 bg-black/60 shrink-0 flex items-center justify-between font-mono text-[8px] text-gray-500 uppercase tracking-widest">
        <span>SENSOR: ACTIVE</span>
        <span>FILM &amp; CCD ENGINE</span>
      </div>

      <style>{`
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </aside>
  );
};
