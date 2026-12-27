import { useEffect, useMemo, useRef, type FC } from 'react';
import { ALL_FILM_PROFILES } from '../../digicams/registry';
import { favoritesFirst, lookName, lookPicture } from '../../digicams/looks';
import { useDigicamStore } from '../../stores/digicamStore';
import { useUIStore } from '../../stores/uiStore';

const TILE = 'relative block h-14 w-14 overflow-hidden rounded-2xl transition-transform duration-150 group-active:scale-95';
const NAME = 'mt-1 block w-[4.25rem] truncate text-center text-[11px] leading-tight';

/** Every look as a small picture. Tap one to use it, tap it again to fine-tune it. */
export const LookStrip: FC<{ className?: string }> = ({ className = '' }) => {
  const activeId = useDigicamStore((state) => state.activeDigicamId);
  const setActiveId = useDigicamStore((state) => state.setActiveDigicamId);
  const favoriteIds = useDigicamStore((state) => state.favoriteProfileIds);
  const customLooks = useDigicamStore((state) => state.customProfiles);
  const setActiveSidebar = useUIStore((state) => state.setActiveSidebar);
  const activeTile = useRef<HTMLButtonElement>(null);

  const looks = useMemo(
    () => favoritesFirst([...ALL_FILM_PROFILES, ...customLooks], favoriteIds),
    [customLooks, favoriteIds]
  );

  // Swiping the picture changes the look too, so the strip follows along
  useEffect(() => {
    activeTile.current?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeId]);

  return (
    <div data-testid="look-strip" role="group" aria-label="Looks" className={`flex w-full items-start ${className}`}>
      <button
        type="button"
        data-testid="look-strip-all"
        onClick={() => setActiveSidebar('digicam')}
        className="group flex shrink-0 cursor-pointer flex-col items-center rounded-2xl pl-2 pr-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className={`${TILE} flex items-center justify-center bg-gray-800 text-blush`}>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
            <rect x="4" y="4" width="7" height="7" rx="2" />
            <rect x="13" y="4" width="7" height="7" rx="2" />
            <rect x="4" y="13" width="7" height="7" rx="2" />
            <rect x="13" y="13" width="7" height="7" rx="2" />
          </svg>
        </span>
        <span className={`${NAME} text-gray-300`}>All looks</span>
      </button>

      <div className="hide-scrollbar flex min-w-0 gap-1 overflow-x-auto px-1">
        {looks.map((look) => {
          const isActive = look.id === activeId;
          const name = lookName(look);
          return (
            <button
              key={look.id}
              ref={isActive ? activeTile : undefined}
              type="button"
              data-testid={`look-tile-${look.id}`}
              aria-label={isActive ? `${name}, in use. Open its settings` : name}
              aria-pressed={isActive}
              onClick={() => (isActive ? setActiveSidebar('digicam') : setActiveId(look.id))}
              className="group flex shrink-0 cursor-pointer flex-col items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className={`${TILE} ${isActive ? 'ring-[3px] ring-inset ring-accent' : ''}`}>
                <img
                  src={lookPicture(look)}
                  alt=""
                  draggable={false}
                  className={`h-full w-full object-cover ${isActive ? 'scale-[0.86] rounded-xl brightness-75' : ''}`}
                />
                {isActive && (
                  <svg
                    viewBox="0 0 24 24"
                    className="absolute inset-0 m-auto h-5 w-5 text-white"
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
