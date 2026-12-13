import { useEffect, useRef, type FC } from 'react';
import { SidebarSection } from './CameraNavigationRail';
import { useFilterStore } from '../../stores/filterStore';
import { DigicamCollectionList } from '../digicams/DigicamCollectionList';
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

      {/* ── SIDEBAR CONTENT CONTAINER ── */}
      <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 hide-scrollbar">
        {/* ── SECTION 1: DIGICAM PROFILES ── */}
        {activeSidebar === 'digicam' && (
          <div data-testid="sidebar-digicam-view" className="space-y-3">
            <p className="font-mono text-[9px] text-gray-400 leading-relaxed border-b border-white/5 pb-2">
              Early-2000s CCD color science &amp; 18 film stocks with halation, bloom, fade and light leaks.
            </p>

            <DigicamCollectionList />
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
