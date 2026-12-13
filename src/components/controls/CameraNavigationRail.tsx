import { type FC } from 'react';
import { useUIStore } from '../../stores/uiStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useFrameStore } from '../../stores/frameStore';
import { FiltersIcon } from '../icons/FiltersIcon';

export type SidebarSection = 'none' | 'digicam' | 'filters' | 'photo-mode' | 'adjust' | 'gallery' | 'frames';

export interface CameraNavigationRailProps {
  activeSidebar: SidebarSection;
  onToggleSidebar: (section: SidebarSection) => void;
  className?: string;
  /** 'horizontal' renders the sections as the tab row at the top of the effects sheet */
  orientation?: 'vertical' | 'horizontal';
}

export const CameraNavigationRail: FC<CameraNavigationRailProps> = ({
  activeSidebar,
  onToggleSidebar,
  className = '',
  orientation = 'vertical',
}) => {
  const horizontal = orientation === 'horizontal';
  const sizeClass = horizontal ? 'flex-1 min-w-[3.4rem] h-12' : 'w-11 h-13 sm:w-13 sm:h-15 md:w-14 md:h-16';
  const { hudVisible, activePanel } = useUIStore();
  const { activeDigicamId } = useDigicamStore();
  const { activePhotoModeId, activeFilterId } = useFilterStore();
  const { settings } = useFrameStore();

  const isPhotoModeActive = Boolean(activePhotoModeId && activePhotoModeId !== 'none');
  const isDigicamActive = Boolean(activeDigicamId && activeDigicamId !== 'none');
  const isFilterActive = Boolean(activeFilterId && activeFilterId !== 'none' && activeFilterId !== 'classic');
  const isFrameActive = Boolean(settings.frameId !== 'none' || settings.activeGuideId !== 'none');

  return (
    <nav
      aria-label="Camera Tools Navigation"
      className={
        horizontal
          ? `flex flex-row gap-1 overflow-x-auto hide-scrollbar px-3 py-2 border-b border-white/10 shrink-0 select-none ${className}`
          : `fixed left-2 sm:left-4 md:left-6 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1.5 sm:gap-2 p-1 sm:p-2 bg-black/60 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl pointer-events-auto transition-all duration-200 select-none ${
              activeSidebar !== 'none' ? 'max-sm:hidden' : ''
            } ${className}`
      }
      style={horizontal ? undefined : { opacity: hudVisible ? 1 : 0.15 }}
    >
      {/* ── DIGICAM BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('digicam')}
        data-testid="rail-digicam-btn"
        aria-label="Open Digicam Profiles"
        aria-expanded={activeSidebar === 'digicam'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'digicam'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {isDigicamActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E8492A]"
            aria-hidden="true"
          />
        )}
        {/* Custom Retro Digicam Icon */}
        <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <rect x="2" y="6" width="20" height="14" rx="3" />
          <circle cx="12" cy="13" r="4" />
          <path d="M7 6V4a1 1 0 0 1 1-1h3l1 2h4a1 1 0 0 1 1 1v0" />
          <circle cx="18" cy="9" r="0.75" fill="currentColor" />
        </svg>
        <span className="font-mono text-[7px] sm:text-[9px] tracking-wider font-semibold uppercase leading-none">
          DIGICAM
        </span>
      </button>

      {/* ── 2. FILTERS BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('filters')}
        data-testid="rail-filters-btn"
        aria-label="Open Photographic Filters"
        aria-expanded={activeSidebar === 'filters'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'filters'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {isFilterActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#E8492A]"
            aria-hidden="true"
          />
        )}
        <FiltersIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" />
        <span className="font-mono text-[7px] sm:text-[9px] tracking-wider font-semibold uppercase leading-none">
          FILTERS
        </span>
      </button>

      {/* ── PHOTO MODE BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('photo-mode')}
        data-testid="photo-mode-trigger"
        aria-label="Open Optical Photo Modes"
        aria-expanded={activeSidebar === 'photo-mode'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'photo-mode'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {isPhotoModeActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse"
            aria-hidden="true"
          />
        )}
        {/* Custom Aperture / Optical Sensor Icon */}
        <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3l4 6M20.5 8l-6 4M19 18l-6-4M9 21l-4-6M3.5 16l6-4M5 6l6 4" strokeLinecap="round" />
        </svg>
        <span className="font-mono text-[6.5px] sm:text-[8px] tracking-wider font-semibold uppercase leading-tight text-center">
          PHOTO MODE
        </span>
      </button>

      {/* ── FRAMES BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('frames')}
        data-testid="rail-frames-btn"
        aria-label="Open Frames and Viewfinder Guides"
        aria-expanded={activeSidebar === 'frames'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'frames'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {isFrameActive && (
          <span
            className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400"
            aria-hidden="true"
          />
        )}
        <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="4 2" />
          <rect x="6.5" y="6.5" width="11" height="11" rx="1" />
          <path d="M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2" strokeLinecap="round" />
        </svg>
        <span className="font-mono text-[7px] sm:text-[9px] tracking-wider font-semibold uppercase leading-none">
          FRAMES
        </span>
      </button>

      {/* ── ADJUST BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('adjust')}
        data-testid="adjustment-trigger-btn"
        aria-label="Open Darkroom Adjustments"
        aria-expanded={activeSidebar === 'adjust'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'adjust'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        {/* Custom Darkroom Tuning Sliders Icon */}
        <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <line x1="4" y1="21" x2="4" y2="14" />
          <line x1="4" y1="10" x2="4" y2="3" />
          <line x1="12" y1="21" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12" y2="3" />
          <line x1="20" y1="21" x2="20" y2="16" />
          <line x1="20" y1="12" x2="20" y2="3" />
          <circle cx="4" cy="12" r="2" fill="currentColor" />
          <circle cx="12" cy="10" r="2" fill="currentColor" />
          <circle cx="20" cy="14" r="2" fill="currentColor" />
        </svg>
        <span className="font-mono text-[7px] sm:text-[9px] tracking-wider font-semibold uppercase leading-none">
          ADJUST
        </span>
      </button>

      {/* ── 5. GALLERY BUTTON ── */}
      <button
        type="button"
        onClick={() => onToggleSidebar('gallery')}
        data-testid="rail-gallery-btn"
        aria-label="Open Captured Photos Gallery"
        aria-expanded={activeSidebar === 'gallery' || activePanel === 'gallery'}
        className={`group relative flex flex-col items-center justify-center ${sizeClass} min-h-[38px] rounded-xl transition-all duration-200 cursor-pointer ${
          activeSidebar === 'gallery' || activePanel === 'gallery'
            ? 'bg-white/15 text-white shadow-inner border border-white/20'
            : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
        }`}
      >
        <svg className="w-4.5 h-4.5 sm:w-5 sm:h-5 mb-0.5 sm:mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
        <span className="font-mono text-[7px] sm:text-[9px] tracking-wider font-semibold uppercase leading-none">
          GALLERY
        </span>
      </button>
    </nav>
  );
};
