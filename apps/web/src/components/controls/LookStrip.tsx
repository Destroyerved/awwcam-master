import { useEffect, useMemo, useRef, type FC, type ReactNode } from 'react';
import { ALL_FILM_PROFILES, CAMERAS } from '../../digicams/registry';
import { favoritesFirst, lookName, lookPicture } from '../../digicams/looks';
import { useDigicamStore } from '../../stores/digicamStore';
import { useUIStore } from '../../stores/uiStore';
import { CameraModel } from '../digicams/CameraPicker';

const TILE = 'relative block h-14 w-14 overflow-hidden rounded-2xl transition-transform duration-150 group-active:scale-95';
const NAME = 'mt-1 block w-[4.25rem] truncate text-center text-[11px] leading-tight';
const BUTTON =
  'group flex shrink-0 cursor-pointer flex-col items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent';

/**
 * Quick change for the look: old cameras while you use one, all looks otherwise. Tap a picture to use
 * it, tap it again to fine-tune it. The two tiles in front open everything there is.
 */
export const LookStrip: FC<{ className?: string }> = ({ className = '' }) => {
  const activeId = useDigicamStore((state) => state.activeDigicamId);
  const hasCamera = useDigicamStore((state) => Boolean(state.activeDigicam.camera));
  const setActiveId = useDigicamStore((state) => state.setActiveDigicamId);
  const favoriteIds = useDigicamStore((state) => state.favoriteProfileIds);
  const customLooks = useDigicamStore((state) => state.customProfiles);
  const setActiveSidebar = useUIStore((state) => state.setActiveSidebar);
  const activeTile = useRef<HTMLButtonElement>(null);

  const choices = useMemo(
    () => favoritesFirst(hasCamera ? CAMERAS : [...ALL_FILM_PROFILES, ...customLooks], favoriteIds),
    [hasCamera, customLooks, favoriteIds]
  );
  const openSettings = () => setActiveSidebar(hasCamera ? 'cameras' : 'digicam');

  // Swiping the picture changes the look too, so the strip follows along
  useEffect(() => {
    activeTile.current?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeId]);

  return (
    <div
      data-testid="look-strip"
      role="group"
      aria-label={hasCamera ? 'Cameras' : 'Looks'}
      className={`flex w-full items-start ${className}`}
    >
      <div className="flex shrink-0 border-r border-white/10 pl-1.5 pr-1">
        <OpenTile label="Cameras" testId="look-strip-cameras" isOn={hasCamera} onClick={() => setActiveSidebar('cameras')}>
          <CameraModel camera={CAMERAS[0]} className="h-full w-full p-1" />
        </OpenTile>
        <OpenTile label="Looks" testId="look-strip-all" isOn={!hasCamera} onClick={() => setActiveSidebar('digicam')}>
          <span className="flex h-full w-full items-center justify-center text-blush">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
              <rect x="4" y="4" width="7" height="7" rx="2" />
              <rect x="13" y="4" width="7" height="7" rx="2" />
              <rect x="4" y="13" width="7" height="7" rx="2" />
              <rect x="13" y="13" width="7" height="7" rx="2" />
            </svg>
          </span>
        </OpenTile>
      </div>

      <div className="hide-scrollbar flex min-w-0 gap-1 overflow-x-auto px-1">
        {choices.map((look) => {
          const isActive = look.id === activeId;
          const name = lookName(look);
          const dimmed = isActive ? 'scale-[0.86] brightness-75' : '';
          return (
            <button
              key={look.id}
              ref={isActive ? activeTile : undefined}
              type="button"
              data-testid={`look-tile-${look.id}`}
              aria-label={isActive ? `${name}, in use. Open its settings` : name}
              aria-pressed={isActive}
              onClick={() => (isActive ? openSettings() : setActiveId(look.id))}
              className={BUTTON}
            >
              <span className={`${TILE} ${look.camera ? 'bg-gray-800' : ''} ${isActive ? 'ring-[3px] ring-inset ring-accent' : ''}`}>
                {look.camera ? (
                  <CameraModel camera={look} className={`h-full w-full p-1 ${dimmed}`} />
                ) : (
                  <img
                    src={lookPicture(look)}
                    alt=""
                    draggable={false}
                    className={`h-full w-full object-cover ${dimmed} ${isActive ? 'rounded-xl' : ''}`}
                  />
                )}
                {isActive && (
                  <svg
                    viewBox="0 0 24 24"
                    className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M4 7h9M18 7h2M4 17h2M11 17h9" />
                    <circle cx="15.5" cy="7" r="2.3" />
                    <circle cx="8.5" cy="17" r="2.3" />
                  </svg>
                )}
              </span>
              <span className={`${NAME} ${isActive ? '!w-auto px-0.5 font-bold text-white' : 'text-gray-300'}`}>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface OpenTileProps {
  label: string;
  testId: string;
  /** What you are shooting with belongs to this tile */
  isOn: boolean;
  onClick: () => void;
  children: ReactNode;
}

const OpenTile: FC<OpenTileProps> = ({ label, testId, isOn, onClick, children }) => (
  <button type="button" data-testid={testId} aria-label={`All ${label.toLowerCase()}`} onClick={onClick} className={BUTTON}>
    <span className={`${TILE} bg-gray-800`}>{children}</span>
    <span className={`${NAME} !w-[3.9rem] ${isOn ? 'font-bold text-blush' : 'text-gray-300'}`}>{label}</span>
  </button>
);
