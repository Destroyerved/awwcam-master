import { Fragment, useEffect, useRef, type FC } from 'react';
import { CameraNavigationRail, SidebarSection } from './CameraNavigationRail';
import { useUIStore, type ActiveSidebar } from '../../stores/uiStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { DIGICAM_REGISTRY } from '../../digicams/registry';
import { DigicamMark } from '../digicams/DigicamMarks';
import { DigicamPreview } from '../digicams/DigicamPreviews';
import { DigicamSettingsPanel } from '../digicams/DigicamSettingsPanel';
import { PhotoModeList, PhotoModeControls } from '../photoModes';
import { getPhotoModeById } from '../../photoModes';
import { AdjustPanel } from '../adjust';
import { FiltersPanel } from '../filters';
import { GallerySidebarPanel } from '../gallery';
import { FrameSelectorPanel } from '../frames/FrameSelectorPanel';
import type { ToneParameters } from '../../rendering/WebGL2Renderer';

export interface CameraSidebarContainerProps {
  activeSidebar: SidebarSection;
  onClose: () => void;
  rendererPush?: (params: Partial<ToneParameters>, durationMs?: number) => void;
  className?: string;
}

export const CameraSidebarContainer: FC<CameraSidebarContainerProps> = ({
  activeSidebar,
  onClose,
  rendererPush,
  className = '',
}) => {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const { activeDigicamId, setActiveDigicamId } = useDigicamStore();
  const {
    activePhotoModeId,
  } = useFilterStore();

  const isModeActive = Boolean(activePhotoModeId && activePhotoModeId !== 'none');
  const activeMode = isModeActive ? getPhotoModeById(activePhotoModeId) : null;

  // Global Escape handler
  useEffect(() => {
    if (activeSidebar === 'none') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSidebar, onClose]);

  if (activeSidebar === 'none') return null;

  let title = 'CAMERA CONTROLS';
  let badge = '';
  if (activeSidebar === 'digicam') {
    title = 'DIGICAM';
    badge = 'CAMERA COLLECTION';
  } else if (activeSidebar === 'filters') {
    title = 'FILTERS';
    badge = 'PREDEFINED LOOKS';
  } else if (activeSidebar === 'photo-mode') {
    title = 'PHOTO MODE';
    badge = isModeActive ? `[${activeMode?.shortLabel || activeMode?.name}]` : 'OPTICAL SENSORS';
  } else if (activeSidebar === 'adjust') {
    title = 'ADJUST';
    badge = 'IMAGE ENGINE';
  } else if (activeSidebar === 'frames') {
    title = 'FRAMES & GUIDES';
    badge = 'VIEWFINDER SYSTEM';
  } else if (activeSidebar === 'gallery') {
    title = 'GALLERY';
    badge = 'DARKROOM ARCHIVE';
  }

  return (
    <aside
      ref={sidebarRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={
        activeSidebar === 'digicam'
          ? 'digicam-sidebar'
          : activeSidebar === 'filters'
          ? 'filters-sidebar'
          : activeSidebar === 'photo-mode'
          ? 'photo-mode-sidebar'
          : activeSidebar === 'adjust'
          ? 'adjust-sidebar'
          : activeSidebar === 'frames'
          ? 'frames-sidebar'
          : activeSidebar === 'gallery'
          ? 'gallery-sidebar'
          : 'camera-sidebar-container'
      }
      className={`fixed z-40 bg-black/85 backdrop-blur-2xl text-[#F5F5F0] flex flex-col shadow-2xl pointer-events-auto select-none max-sm:bottom-0 max-sm:inset-x-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:max-h-[58vh] max-sm:rounded-t-2xl max-sm:border-t max-sm:border-l-0 max-sm:border-white/15 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:landscape:top-0 max-sm:landscape:bottom-0 max-sm:landscape:right-0 max-sm:landscape:left-auto max-sm:landscape:w-[280px] max-sm:landscape:max-h-none max-sm:landscape:rounded-none max-sm:landscape:border-l max-sm:landscape:border-t-0 max-sm:landscape:slide-in-from-right sm:top-0 sm:bottom-0 sm:right-0 sm:left-auto sm:w-[320px] md:w-[340px] lg:w-[360px] sm:max-h-none sm:rounded-none sm:border-l sm:border-t-0 sm:border-white/10 sm:animate-in sm:slide-in-from-right duration-250 ${className}`}
    >
      {/* Mobile Sheet Grab Handle */}
      <div className="sm:hidden landscape:hidden w-10 h-1 bg-white/25 rounded-full mx-auto mt-2 -mb-1 shrink-0" aria-hidden="true" />

      {/* ── SIDEBAR HEADER ── */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/40">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E8492A]" />
          <div>
            <h2 className="font-mono text-xs tracking-widest uppercase font-bold text-[#F5F5F0]">
              {title}
            </h2>
            <span className="font-mono text-[8px] tracking-widest text-gray-400 uppercase">
              {badge}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid={
            activeSidebar === 'digicam'
              ? 'close-digicam-sidebar-btn'
              : activeSidebar === 'filters'
              ? 'close-filters-sidebar-btn'
              : activeSidebar === 'photo-mode'
              ? 'close-photo-mode-sidebar-btn'
              : activeSidebar === 'adjust'
              ? 'close-adjust-sidebar-btn'
              : 'close-gallery-sidebar-btn'
          }
          aria-label="Close Sidebar"
          className="w-7 h-7 flex items-center justify-center font-mono text-xs border border-white/10 rounded-md text-gray-400 hover:text-white hover:border-white/30 hover:bg-white/5 transition-colors cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* ── SECTION TABS: camera, filters, photo modes, frames, adjust, gallery ── */}
      <CameraNavigationRail
        orientation="horizontal"
        activeSidebar={activeSidebar as SidebarSection}
        onToggleSidebar={(section) => useUIStore.getState().setActiveSidebar(section as ActiveSidebar)}
      />

      {/* ── SIDEBAR CONTENT CONTAINER ── */}
      <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 hide-scrollbar">
        {/* ── SECTION 1: DIGICAM PROFILES ── */}
        {activeSidebar === 'digicam' && (
          <div data-testid="sidebar-digicam-view" className="space-y-3">
            <p className="font-mono text-[9px] text-gray-400 leading-relaxed border-b border-white/5 pb-2">
              Early-2000s CCD color science, plus film stocks with halation, fade and light leaks.
            </p>

            <div data-testid="digicam-profile-list" className="space-y-2">
              {DIGICAM_REGISTRY.map((camera, index) => {
                const isSelected = activeDigicamId === camera.id;
                const displayName = camera.title || `${camera.code || '00'} — ${camera.name}`;
                const isFirstFilm =
                  camera.category === 'film' && DIGICAM_REGISTRY[index - 1]?.category !== 'film';

                return (
                  <Fragment key={camera.id}>
                  {isFirstFilm && (
                    <p
                      data-testid="digicam-film-section-label"
                      className="pt-3 pb-1 px-1 font-mono text-[9px] font-bold tracking-widest uppercase text-[#E8492A]"
                    >
                      FILM STOCKS
                    </p>
                  )}
                  <div
                    data-testid={`digicam-card-container-${camera.id}`}
                    className={`rounded-sm border transition-all duration-150 overflow-hidden ${
                      isSelected
                        ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-lg'
                        : 'bg-black/40 border-white/5 hover:border-white/20 hover:bg-neutral-900/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveDigicamId(camera.id)}
                      data-testid={`digicam-card-${camera.id}`}
                      aria-pressed={isSelected}
                      aria-label={`Select ${displayName}`}
                      className="w-full p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
                    >
                      {/* Small Representative Preview */}
                      <DigicamPreview id={camera.id} isSelected={isSelected} />

                      {/* Profile Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {/* Original Awwcam Camera Mark */}
                          <DigicamMark id={camera.id} isSelected={isSelected} className="w-4 h-4" />
                          <h3
                            className={`font-mono text-[11px] font-bold tracking-wider truncate uppercase ${
                              isSelected ? 'text-[#F5F5F0]' : 'text-gray-300 group-hover:text-white'
                            }`}
                          >
                            {displayName}
                          </h3>
                        </div>

                        <p className="font-mono text-[8px] text-gray-400 line-clamp-1 leading-tight">
                          {camera.description}
                        </p>
                      </div>

                      {/* Selected Indicator */}
                      <div className="shrink-0 flex items-center pr-1">
                        {isSelected ? (
                          <span
                            data-testid={`digicam-selected-indicator-${camera.id}`}
                            className="w-2 h-2 rounded-full bg-[#E8492A] shadow-[0_0_8px_#E8492A]"
                            aria-label="Selected"
                          />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-800 group-hover:bg-neutral-700" />
                        )}
                      </div>
                    </button>

                    {/* Contextual Settings Area below selected profile */}
                    {isSelected && (
                      <DigicamSettingsPanel profile={camera} />
                    )}
                  </div>
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* ── SECTION: FILTERS ── */}
        {activeSidebar === 'filters' && (
          <div data-testid="sidebar-filters-view" className="space-y-4">
            <FiltersPanel rendererPush={rendererPush} />
          </div>
        )}

        {/* ── SECTION 2: PHOTO MODES ── */}
        {activeSidebar === 'photo-mode' && (
          <div data-testid="sidebar-photo-mode-view" className="space-y-4">
            <p className="font-mono text-[9px] text-gray-400 leading-relaxed border-b border-white/5 pb-2">
              Optical engine simulation and computer vision processing. Operates independently from Digicam, Look, Palette, and Tone.
            </p>

            {/* Mode Selector Carousel/List */}
            <PhotoModeList />

            {/* Contextual Mode Fine-Tuning Controls */}
            {isModeActive && (
              <div className="pt-2 border-t border-white/10">
                <PhotoModeControls />
              </div>
            )}
          </div>
        )}

        {/* ── SECTION 3: IMAGE ADJUSTMENTS ── */}
        {activeSidebar === 'adjust' && (
          <div data-testid="sidebar-adjust-view" className="space-y-4">
            <AdjustPanel rendererPush={rendererPush} />
          </div>
        )}

        {/* ── SECTION 4: FRAMES & GUIDES ── */}
        {activeSidebar === 'frames' && (
          <div data-testid="sidebar-frames-view" className="h-full">
            <FrameSelectorPanel />
          </div>
        )}

        {/* ── SECTION 5: GALLERY ARCHIVE ── */}
        {activeSidebar === 'gallery' && (
          <div data-testid="sidebar-gallery-view" className="space-y-4">
            <GallerySidebarPanel />
          </div>
        )}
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
