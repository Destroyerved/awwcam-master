import { Fragment, useState, type FC } from 'react';
import {
  FILM_CATEGORIES,
  FILM_CATEGORY_LABELS,
  filterFilmProfiles,
  createCustomProfileVariation,
  type FilmProfileFilter,
} from '../../digicams/registry';
import { useDigicamStore } from '../../stores/digicamStore';
import { customProfileRepository } from '../../storage/customProfileRepository';
import { lookName, lookPicture } from '../../digicams/looks';
import { DigicamSettingsPanel } from './DigicamSettingsPanel';

export interface DigicamCollectionListProps {
  compact?: boolean;
  /** The looks are for a saved photo, which has its own date */
  forSavedPhoto?: boolean;
}

const CHIP =
  'h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent';

export const DigicamCollectionList: FC<DigicamCollectionListProps> = ({ compact = false, forSavedPhoto = false }) => {
  const {
    activeDigicamId,
    activeDigicam,
    digicamSettings,
    setActiveDigicamId,
    setActiveDigicam,
    favoriteProfileIds,
    toggleFavoriteProfile,
    customProfiles,
    addCustomProfile,
    removeCustomProfile,
    activeCategoryFilter,
    setActiveCategoryFilter,
  } = useDigicamStore();

  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [customName, setCustomName] = useState('');

  const visibleProfiles = filterFilmProfiles(activeCategoryFilter, {
    favoriteIds: favoriteProfileIds,
    customProfiles,
  });

  const filterChips: Array<{ id: FilmProfileFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'favorites', label: '★ Faves' },
    { id: 'custom', label: 'My looks' },
    ...FILM_CATEGORIES.map((cat) => ({
      id: cat as FilmProfileFilter,
      label: FILM_CATEGORY_LABELS[cat],
    })),
  ];

  const handleSaveCustomVariation = async () => {
    const trimmed = customName.trim();
    if (!trimmed) return;
    const variation = createCustomProfileVariation({
      baseProfile: activeDigicam,
      name: trimmed,
      saturationMultiplier: digicamSettings.color,
      contrastMultiplier: digicamSettings.exposureResponse,
      sharpness: digicamSettings.sharpness,
      noise: digicamSettings.noise,
      flashSimulation: digicamSettings.flashSimulation,
      bloomStrength: digicamSettings.bloomStrength,
      defaultStrength: digicamSettings.filmStrength ?? 1.0,
    });
    addCustomProfile(variation);
    setActiveDigicam(variation);
    await customProfileRepository.saveCustomProfile(variation);
    setCustomName('');
    setIsSavingCustom(false);
  };

  const handleDeleteCustom = async (id: string) => {
    removeCustomProfile(id);
    await customProfileRepository.deleteCustomProfile(id);
  };

  return (
    <div className="space-y-2.5">
      {/* 8-Category + Favorites + Custom Filter Strip */}
      <div
        data-testid="digicam-category-filters"
        className="flex items-center gap-1 overflow-x-auto pb-1.5 hide-scrollbar"
      >
        {filterChips.map((chip) => {
          const active = activeCategoryFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveCategoryFilter(chip.id)}
              data-testid={`digicam-category-chip-${chip.id}`}
              aria-pressed={active}
              className={`${CHIP} ${active ? 'bg-blush text-ink' : 'bg-gray-800 text-gray-300 hover:text-white'}`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Keep the look with your own settings */}
      {isSavingCustom ? (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Name your look"
            aria-label="Name your look"
            data-testid="custom-profile-name-input"
            maxLength={32}
            className="h-10 min-w-0 flex-1 rounded-full bg-gray-800 px-4 text-sm text-white outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-accent"
          />
          <button
            type="button"
            onClick={handleSaveCustomVariation}
            data-testid="custom-profile-save-btn"
            className={`${CHIP} h-10 bg-accent-deep text-white`}
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSavingCustom(false);
              setCustomName('');
            }}
            aria-label="Don't save"
            className="h-10 w-8 cursor-pointer text-gray-300 hover:text-white"
          >
            ✕
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsSavingCustom(true)}
          data-testid="save-custom-profile-open-btn"
          className={`${CHIP} w-full bg-gray-800 text-blush hover:bg-gray-700`}
        >
          Save my version of {lookName(activeDigicam)}
        </button>
      )}

      {/* Profile List */}
      <div data-testid="digicam-profile-list" className={compact ? 'space-y-1.5' : 'space-y-2'}>
        {visibleProfiles.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm leading-relaxed text-gray-400">
            {activeCategoryFilter === 'favorites'
              ? 'Tap the star on a look and it lands here, and first in line at the camera.'
              : activeCategoryFilter === 'custom'
              ? 'Tune a look the way you like it, then save your version. It shows up here.'
              : 'No looks here.'}
          </p>
        ) : (
          visibleProfiles.map((profile, index) => {
            const isSelected = activeDigicamId === profile.id;
            const isFavorite = favoriteProfileIds.includes(profile.id);
            const displayName = lookName(profile);
            const isFirstFilm =
              activeCategoryFilter === 'all' &&
              profile.category === 'film' &&
              visibleProfiles[index - 1]?.category !== 'film' &&
              !profile.isCustom;

            return (
              <Fragment key={profile.id}>
                {isFirstFilm && (
                  <h3 data-testid="digicam-film-section-label" className="px-1 pb-1 pt-4 text-sm font-bold text-accent">
                    Film
                  </h3>
                )}
                <div
                  data-testid={`digicam-card-container-${profile.id}`}
                  className={`overflow-hidden rounded-2xl transition-colors ${
 isSelected ? 'bg-gray-800' : 'hover:bg-gray-800/50'
 }`}
                >
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveDigicamId(profile.id)}
                      data-testid={`digicam-card-${profile.id}`}
                      aria-pressed={isSelected}
                      aria-label={`Select ${displayName}`}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                    >
                      <img
                        src={lookPicture(profile)}
                        alt=""
                        loading="lazy"
                        className={`h-14 w-14 shrink-0 rounded-xl object-cover ${isSelected ? 'ring-2 ring-accent' : ''}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-foreground">{displayName}</span>
                        <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-gray-400">{profile.description}</span>
                      </span>
                      {isSelected && (
                        <span data-testid={`digicam-selected-indicator-${profile.id}`} className="sr-only">
                          In use
                        </span>
                      )}
                    </button>

                    <div className="flex shrink-0 flex-col items-center pr-1">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteProfile(profile.id)}
                        data-testid={`digicam-fav-${profile.id}`}
                        aria-label={isFavorite ? `Unfavorite ${displayName}` : `Favorite ${displayName}`}
                        aria-pressed={isFavorite}
                        className={`h-10 w-10 cursor-pointer rounded-full text-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent ${
 isFavorite ? 'text-blush' : 'text-gray-500 hover:text-gray-200'
 }`}
                      >
                        {isFavorite ? '★' : '☆'}
                      </button>
                      {profile.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(profile.id)}
                          aria-label={`Delete custom profile ${displayName}`}
                          className="h-8 w-10 cursor-pointer text-xs text-gray-400 hover:text-white"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {isSelected && <DigicamSettingsPanel profile={profile} withDate={!forSavedPhoto} />}
                </div>
              </Fragment>
            );
          })
        )}
      </div>
    </div>
  );
};
