import { useMemo, useState, type FC } from 'react';
import { CAMERA_GROUPS, type CameraGroup } from '@awwcam/film-profiles';
import { CAMERAS } from '../../digicams/registry';
import { cameraPicture, cameraShot, favoritesFirst, lookName } from '../../digicams/looks';
import type { DigicamProfile } from '../../digicams/types';
import { useDigicamStore } from '../../stores/digicamStore';
import { DigicamSettingsPanel } from './DigicamSettingsPanel';
import { PaperSwitch } from './PaperSwitch';

const GROUP_LABELS: Record<CameraGroup, string> = {
  digicam: 'Digicams',
  instant: 'Instant',
  dslr: 'DSLR',
  film: 'Film',
  vintage: 'Vintage',
  video: 'Video',
};

type Shelf = 'all' | 'faves' | CameraGroup;

const SHELVES: { id: Shelf; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'faves', label: 'Faves' },
  ...CAMERA_GROUPS.map((group) => ({ id: group, label: GROUP_LABELS[group] })),
];

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-accent';

/** A model of the camera in its own light. */
export const CameraModel: FC<{ camera: DigicamProfile; className?: string }> = ({ camera, className = '' }) => (
  <span
    className={`flex items-center justify-center ${className}`}
    style={{ background: `radial-gradient(circle at 50% 42%, ${camera.camera?.glow ?? '#FFB3C7'}66, transparent 72%)` }}
  >
    <img src={cameraPicture(camera)} alt="" loading="lazy" draggable={false} className="h-full w-full object-contain" />
  </span>
);

/**
 * A shelf of old cameras. Each card shows the camera and a photo it took. For a saved photo the date is
 * left out of the settings, because that photo has its own.
 */
export const CameraPicker: FC<{ forSavedPhoto?: boolean }> = ({ forSavedPhoto = false }) => {
  const activeId = useDigicamStore((state) => state.activeDigicamId);
  const activeProfile = useDigicamStore((state) => state.activeDigicam);
  const setActiveId = useDigicamStore((state) => state.setActiveDigicamId);
  const favoriteIds = useDigicamStore((state) => state.favoriteProfileIds);
  const toggleFavorite = useDigicamStore((state) => state.toggleFavoriteProfile);
  const [shelf, setShelf] = useState<Shelf>('all');
  // The order from when it was opened, so that a card doesn't jump away when its heart is tapped
  const [cameras] = useState(() => favoritesFirst(CAMERAS, favoriteIds));

  const visible = useMemo(() => {
    if (shelf === 'all') return cameras;
    if (shelf === 'faves') return cameras.filter(({ id }) => favoriteIds.includes(id));
    return cameras.filter(({ camera }) => camera?.group === shelf);
  }, [cameras, favoriteIds, shelf]);

  return (
    <div data-testid="camera-picker" className="space-y-3">
      <div role="group" aria-label="Kinds of cameras" className="hide-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
        {SHELVES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            data-testid={`camera-shelf-${id}`}
            aria-pressed={shelf === id}
            onClick={() => setShelf(id)}
            className={`h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition-colors ${FOCUS} ${
              shelf === id ? 'bg-blush text-ink' : 'bg-gray-800 text-gray-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeProfile.camera && <CameraInUse camera={activeProfile} withDate={!forSavedPhoto} />}

      {visible.length === 0 && (
        <p className="px-4 py-8 text-center text-sm leading-relaxed text-gray-400">
          Nothing here yet. Tap the heart on a camera you love and it moves to the front, too.
        </p>
      )}

      <ul className="grid grid-cols-2 gap-2.5">
        {visible.map((camera) => (
          <CameraCard
            key={camera.id}
            camera={camera}
            isActive={camera.id === activeId}
            isFavorite={favoriteIds.includes(camera.id)}
            onPick={() => setActiveId(camera.id)}
            onToggleFavorite={() => toggleFavorite(camera.id)}
          />
        ))}
      </ul>
    </div>
  );
};

interface CameraCardProps {
  camera: DigicamProfile;
  isActive: boolean;
  isFavorite: boolean;
  onPick: () => void;
  onToggleFavorite: () => void;
}

const CameraCard: FC<CameraCardProps> = ({ camera, isActive, isFavorite, onPick, onToggleFavorite }) => {
  const name = lookName(camera);
  return (
    <li className="relative">
      <button
        type="button"
        data-testid={`camera-card-${camera.id}`}
        aria-pressed={isActive}
        aria-label={`${name}, ${camera.camera?.year}, ${camera.camera?.kind}`}
        onClick={onPick}
        className={`flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-gray-800 text-left transition-transform active:scale-[0.97] ${FOCUS} ${
          isActive ? 'shadow-[inset_0_0_0_3px_theme(colors.accent.DEFAULT)]' : ''
        }`}
      >
        <span className="relative block aspect-[1.06] w-full">
          <CameraModel camera={camera} className="absolute inset-0 p-2.5" />
          <img
            src={cameraShot(camera)}
            alt=""
            loading="lazy"
            draggable={false}
            className="absolute bottom-2 left-2.5 h-[3.1rem] w-11 -rotate-[7deg] rounded-[3px] border-2 border-white object-cover shadow-scrim-lg"
          />
        </span>
        <span className="block min-h-[4.25rem] px-3 pb-2.5 pt-2">
          <span className="block truncate text-sm font-bold text-foreground">{name}</span>
          <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-400">
            {camera.camera?.year} · {camera.camera?.kind}
          </span>
        </span>
      </button>
      <button
        type="button"
        data-testid={`camera-fave-${camera.id}`}
        aria-pressed={isFavorite}
        aria-label={isFavorite ? `Remove ${name} from faves` : `Add ${name} to faves`}
        onClick={onToggleFavorite}
        className={`absolute right-0 top-0 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full ${FOCUS} ${
          isFavorite ? 'text-accent' : 'text-white/80 hover:text-white'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 drop-shadow-scrim"
          fill={isFavorite ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20.5 4.2 12.9a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1z" />
        </svg>
      </button>
    </li>
  );
};

/** The camera you are shooting with, and what can be set on it. */
const CameraInUse: FC<{ camera: DigicamProfile; withDate: boolean }> = ({ camera, withDate }) => {
  const putAway = useDigicamStore((state) => state.putCameraAway);
  const strength = useDigicamStore((state) => state.digicamSettings.filmStrength ?? 1);
  const setSetting = useDigicamStore((state) => state.setDigicamSetting);
  const [isTuning, setIsTuning] = useState(false);

  return (
    <section data-testid="camera-in-use" aria-label="Camera in use" className="rounded-2xl bg-gray-800/60 p-3">
      <div className="flex items-center gap-3">
        <CameraModel camera={camera} className="h-14 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-foreground">{lookName(camera)}</p>
          <p className="line-clamp-2 text-xs leading-snug text-gray-400">{camera.description}</p>
        </div>
        <button
          type="button"
          data-testid="camera-put-away"
          onClick={putAway}
          className={`h-9 shrink-0 cursor-pointer rounded-full bg-gray-700 px-3.5 text-[13px] font-semibold text-white ${FOCUS}`}
        >
          Put away
        </button>
      </div>

      <PaperSwitch className="mt-2" />

      <div className="mt-2 flex items-center justify-between text-[13px]">
        <span className="text-gray-300">Strength</span>
        <span className="tabular-nums text-accent">{Math.round(strength * 100)}%</span>
      </div>
      <input
        type="range"
        min={0.05}
        max={1}
        step={0.05}
        value={strength}
        data-testid="camera-strength"
        aria-label="Strength"
        onChange={(event) => setSetting('filmStrength', Number.parseFloat(event.target.value))}
        className="h-7 w-full cursor-pointer"
      />

      <button
        type="button"
        data-testid="camera-tune"
        aria-expanded={isTuning}
        onClick={() => setIsTuning((open) => !open)}
        className={`h-9 w-full cursor-pointer rounded-full text-[13px] font-semibold text-blush ${FOCUS}`}
      >
        {isTuning ? 'Hide the details' : 'Fine-tune it'}
      </button>
      {isTuning && <DigicamSettingsPanel profile={camera} withStrength={false} withDate={withDate} className="!px-0 !pb-0" />}
    </section>
  );
};
