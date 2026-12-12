import { Fragment, useEffect, useRef, type FC } from 'react';
import { useDigicamStore } from '../../stores/digicamStore';
import { DIGICAM_REGISTRY } from '../../digicams/registry';
import { DigicamMark } from './DigicamMarks';
import { DigicamPreview } from './DigicamPreviews';
import { DigicamSettingsPanel } from './DigicamSettingsPanel';

export interface DigicamSidebarProps {
  className?: string;
  onClose?: () => void;
}

export const DigicamSidebar: FC<DigicamSidebarProps> = ({ className = '', onClose }) => {
  const {
    isDigicamSidebarOpen,
    setDigicamSidebarOpen,
    activeDigicamId,
    setActiveDigicamId,
  } = useDigicamStore();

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
      <div
        data-testid="digicam-profile-list"
        className="flex-1 overflow-y-auto p-3 space-y-2 hide-scrollbar"
      >
        <p className="font-mono text-[9px] text-gray-400 px-1 pb-1 border-b border-white/5">
          Early-2000s CCD color science, plus film stocks with halation, fade and light leaks.
        </p>

        <div className="space-y-1.5">
          {DIGICAM_REGISTRY.map((profile, index) => {
            const isSelected = activeDigicamId === profile.id;
            const displayName = profile.title || `${profile.code || '00'} — ${profile.name}`;
            const isFirstFilm =
              profile.category === 'film' && DIGICAM_REGISTRY[index - 1]?.category !== 'film';

            return (
              <Fragment key={profile.id}>
              {isFirstFilm && (
                <p
                  data-testid="digicam-film-section-label"
                  className="pt-3 pb-1 px-1 font-mono text-[9px] font-bold tracking-widest uppercase text-[#E8492A]"
                >
                  FILM STOCKS
                </p>
              )}
              <div
                data-testid={`digicam-card-container-${profile.id}`}
                className={`rounded-sm border transition-all duration-150 overflow-hidden ${
                  isSelected
                    ? 'bg-neutral-900/80 border-[#E8492A]/60 shadow-lg'
                    : 'bg-black/40 border-white/5 hover:border-white/20 hover:bg-neutral-900/40'
                }`}
              >
                {/* Profile Header Button */}
                <button
                  type="button"
                  onClick={() => setActiveDigicamId(profile.id)}
                  data-testid={`digicam-card-${profile.id}`}
                  aria-pressed={isSelected}
                  aria-label={`Select ${displayName}`}
                  className="w-full p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
                >
                  {/* Small Representative Preview */}
                  <DigicamPreview id={profile.id} isSelected={isSelected} />

                  {/* Profile Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      {/* Original Awwcam Camera Mark */}
                      <DigicamMark id={profile.id} isSelected={isSelected} className="w-4 h-4" />
                      <h3
                        className={`font-mono text-[11px] font-bold tracking-wider truncate uppercase ${
                          isSelected ? 'text-[#F5F5F0]' : 'text-gray-300 group-hover:text-white'
                        }`}
                      >
                        {displayName}
                      </h3>
                    </div>

                    <p className="font-mono text-[8px] text-gray-400 line-clamp-1 leading-tight">
                      {profile.description}
                    </p>
                  </div>

                  {/* Selected Indicator */}
                  <div className="shrink-0 flex items-center pr-1">
                    {isSelected ? (
                      <span
                        data-testid={`digicam-selected-indicator-${profile.id}`}
                        className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A]"
                        aria-label="Selected"
                      />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 group-hover:bg-neutral-700" />
                    )}
                  </div>
                </button>

                {/* ── 3. CONTEXTUAL SETTINGS AREA (Expands below selected profile) ── */}
                {isSelected && (
                  <DigicamSettingsPanel profile={profile} />
                )}
              </div>
              </Fragment>
            );
          })}
        </div>
      </div>

      {/* ── FOOTER STATUS ── */}
      <div className="p-3 border-t border-white/10 bg-black/60 shrink-0 flex items-center justify-between font-mono text-[8px] text-gray-500 uppercase tracking-widest">
        <span>SENSOR: ACTIVE</span>
        <span>CCD EMULATION ENGINE</span>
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
