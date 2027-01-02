import { useEffect, useRef, type FC } from 'react';
import { SidebarSection } from './CameraNavigationRail';
import { useFilterStore } from '../../stores/filterStore';
import { CameraPicker } from '../digicams/CameraPicker';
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

  let title = 'Camera controls';
  let badge = '';
  if (activeSidebar === 'cameras') {
    title = 'Pick your camera';
    badge = 'Each one takes photos its own way';
  } else if (activeSidebar === 'digicam') {
    title = 'Looks';
    badge = 'Digicams and film';
  } else if (activeSidebar === 'filters') {
    title = 'Filters';
    badge = 'Black and white, tints and duotones';
  } else if (activeSidebar === 'photo-mode') {
    title = 'Effects';
    badge = activeMode ? `${activeMode.name} is on` : 'Night vision, CRT and more';
  } else if (activeSidebar === 'adjust') {
    title = 'Adjust';
    badge = 'Light, color and texture';
  } else if (activeSidebar === 'frames') {
    title = 'Frames & guides';
    badge = 'Borders, grids and guides';
  } else if (activeSidebar === 'gallery') {
    title = 'Gallery';
    badge = 'Your photos';
  }

  return (
    <aside
      ref={sidebarRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={
        activeSidebar === 'cameras'
          ? 'cameras-sidebar'
          : activeSidebar === 'digicam'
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
      className={`fixed z-40 bg-surface text-foreground flex flex-col shadow-2xl pointer-events-auto select-none max-sm:bottom-0 max-sm:inset-x-0 max-sm:top-auto max-sm:w-full max-sm:max-w-none max-sm:max-h-[58vh] max-sm:rounded-t-3xl max-sm:animate-in max-sm:slide-in-from-bottom max-sm:landscape:top-0 max-sm:landscape:bottom-0 max-sm:landscape:right-0 max-sm:landscape:left-auto max-sm:landscape:w-[280px] max-sm:landscape:max-h-none max-sm:landscape: max-sm:landscape:slide-in-from-right ${
        // Keeps its size when a shelf has only a few cameras
        activeSidebar === 'cameras' ? 'max-sm:portrait:h-[58vh]' : ''
      } sm:top-0 sm:bottom-0 sm:right-0 sm:left-auto sm:w-[320px] md:w-[340px] lg:w-[360px] sm:max-h-none sm: sm:animate-in sm:slide-in-from-right duration-250 ${className}`}
    >
      {/* Mobile Sheet Grab Handle */}
      <div className="sm:hidden landscape:hidden w-10 h-1 bg-white/25 rounded-full mx-auto mt-2 -mb-1 shrink-0" aria-hidden="true" />

      {/* ── SIDEBAR HEADER ── */}
      <div className="flex shrink-0 items-center justify-between py-3 pl-5 pr-3">
        <div>
          <h2 className="font-display text-lg font-bold leading-tight text-foreground">{title}</h2>
          <p className="mt-0.5 text-[13px] text-gray-400">{badge}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid={
            activeSidebar === 'cameras'
              ? 'close-cameras-sidebar-btn'
              : activeSidebar === 'digicam'
              ? 'close-digicam-sidebar-btn'
              : activeSidebar === 'filters'
              ? 'close-filters-sidebar-btn'
              : activeSidebar === 'photo-mode'
              ? 'close-photo-mode-sidebar-btn'
              : activeSidebar === 'adjust'
              ? 'close-adjust-sidebar-btn'
              : 'close-gallery-sidebar-btn'
          }
          aria-label="Close"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-800 text-sm text-gray-300 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* ── SIDEBAR CONTENT CONTAINER ── */}
      <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 hide-scrollbar">
        {/* ── SECTION: OLD CAMERAS ── */}
        {activeSidebar === 'cameras' && <CameraPicker />}

        {/* ── SECTION 1: DIGICAM PROFILES ── */}
        {activeSidebar === 'digicam' && (
          <div data-testid="sidebar-digicam-view" className="space-y-3">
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
