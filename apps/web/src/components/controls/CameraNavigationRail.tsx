import type { CSSProperties, FC, ReactNode } from 'react';
import { useUIStore, type ActiveSidebar } from '../../stores/uiStore';
import { useDigicamStore } from '../../stores/digicamStore';
import { useFilterStore } from '../../stores/filterStore';
import { useFrameStore } from '../../stores/frameStore';
import { DEFAULT_FILTER_ID } from '../../filters/registry';
import { useViewfinderStore } from '../../stores/viewfinderStore';

export type SidebarSection = ActiveSidebar;

export interface CameraNavigationRailProps {
  activeSidebar: SidebarSection;
  onToggleSidebar: (section: SidebarSection) => void;
  className?: string;
  /** 'horizontal' renders the sections as the tab row at the top of the effects sheet */
  orientation?: 'vertical' | 'horizontal';
}

type Tool = Exclude<SidebarSection, 'none'>;

const TOOLS: { id: Tool; label: string; name: string; testId: string; icon: ReactNode }[] = [
  {
    id: 'cameras',
    label: 'Cameras',
    name: 'Cameras: digicams, instant, film and more',
    testId: 'rail-cameras-btn',
    icon: (
      <>
        <rect x="2" y="6" width="20" height="14" rx="4" />
        <circle cx="12" cy="13" r="4" />
        <path d="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5V6" />
      </>
    ),
  },
  {
    id: 'digicam',
    label: 'Looks',
    name: 'Looks: digicams and film',
    testId: 'rail-digicam-btn',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M7.5 4v16M16.5 4v16M3 9.3h4.5M3 14.7h4.5M16.5 9.3H21M16.5 14.7H21" />
      </>
    ),
  },
  {
    id: 'filters',
    label: 'Filters',
    name: 'Filters: color filters',
    testId: 'rail-filters-btn',
    icon: (
      <>
        <circle cx="12" cy="8.5" r="5.5" />
        <circle cx="8" cy="15" r="5.5" />
        <circle cx="16" cy="15" r="5.5" />
      </>
    ),
  },
  {
    id: 'photo-mode',
    label: 'Effects',
    name: 'Effects: night vision, CRT and more',
    testId: 'photo-mode-trigger',
    icon: (
      <>
        <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
        <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
      </>
    ),
  },
  {
    id: 'frames',
    label: 'Frames',
    name: 'Frames: borders and guides',
    testId: 'rail-frames-btn',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <rect x="7" y="6.5" width="10" height="9" rx="1" />
      </>
    ),
  },
  {
    id: 'adjust',
    label: 'Adjust',
    name: 'Adjust: light, color and texture',
    testId: 'adjustment-trigger-btn',
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" />
      </>
    ),
  },
  {
    id: 'gallery',
    label: 'Gallery',
    name: 'Gallery: your photos',
    testId: 'rail-gallery-btn',
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </>
    ),
  },
];

/** On a phone the look strip and the last photo already open these. */
const ELSEWHERE_ON_PHONES: Tool[] = ['cameras', 'digicam', 'gallery'];

/** The creative tools: beside the picture, or as tabs along the top of an open sheet on a phone. */
export const CameraNavigationRail: FC<CameraNavigationRailProps> = ({
  activeSidebar,
  onToggleSidebar,
  className = '',
  orientation = 'vertical',
}) => {
  const horizontal = orientation === 'horizontal';
  const activePanel = useUIStore((state) => state.activePanel);
  const picture = useViewfinderStore((state) => state.picture);
  const { activePhotoModeId, activeFilterId } = useFilterStore();
  const { settings } = useFrameStore();
  const hasCamera = useDigicamStore((state) => Boolean(state.activeDigicam.camera));

  const inUse: Partial<Record<Tool, boolean>> = {
    cameras: hasCamera,
    filters: Boolean(activeFilterId) && activeFilterId !== DEFAULT_FILTER_ID,
    'photo-mode': Boolean(activePhotoModeId && activePhotoModeId !== 'none'),
    frames: settings.frameId !== 'none' || settings.activeGuideId !== 'none',
  };

  return (
    <nav
      aria-label="Camera tools"
      className={
        horizontal
          ? `hide-scrollbar flex shrink-0 gap-1 overflow-x-auto px-3 pb-2 pt-1 select-none ${className}`
          : `pointer-events-auto fixed z-30 flex select-none flex-col gap-1 short:gap-0 max-sm:right-[calc(var(--picture-right)+0.375rem)] max-sm:top-[calc(var(--picture-top)+0.5rem)] sm:left-3 sm:top-1/2 sm:-translate-y-1/2 short:left-1 md:left-5 ${
              activeSidebar !== 'none' ? 'max-sm:hidden' : ''
            } ${className}`
      }
      style={
        horizontal
          ? undefined
          : ({
              '--picture-top': `${picture?.top ?? 64}px`,
              // On paper the picture ends before the screen does
              '--picture-right': picture ? `calc(100vw - ${picture.left + picture.width}px)` : '0px',
            } as CSSProperties)
      }
    >
      {TOOLS.map(({ id, label, name, testId, icon }) => {
        const isOpen = activeSidebar === id || (id === 'gallery' && activePanel === 'gallery');
        return (
          <button
            key={id}
            type="button"
            onClick={() => onToggleSidebar(id)}
            data-testid={testId}
            aria-label={name}
            aria-expanded={isOpen}
            className={`relative flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
              horizontal
                ? `h-10 gap-1.5 rounded-full px-4 ${isOpen ? 'bg-blush text-ink' : 'text-gray-300 hover:text-white'}`
                : `h-14 w-14 flex-col gap-1 rounded-2xl short:h-11 ${isOpen ? 'bg-blush text-ink' : 'text-white max-sm:drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)] sm:text-gray-300 sm:hover:bg-white/10 sm:hover:text-white'} ${
                    ELSEWHERE_ON_PHONES.includes(id) ? 'max-sm:hidden' : ''
                  }`
            }`}
          >
            {!horizontal && (
              <svg
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {icon}
              </svg>
            )}
            <span className={horizontal ? 'text-sm font-semibold' : 'text-[11px] font-semibold leading-none'}>{label}</span>
            {inUse[id] && !isOpen && (
              <span
                className={`absolute h-2 w-2 rounded-full bg-accent ${horizontal ? 'right-2 top-1.5' : 'right-3 top-1.5'}`}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
};
