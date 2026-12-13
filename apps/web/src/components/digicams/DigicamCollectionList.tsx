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
import { DigicamMark } from './DigicamMarks';
import { DigicamPreview } from './DigicamPreviews';
import { DigicamSettingsPanel } from './DigicamSettingsPanel';

export interface DigicamCollectionListProps {
  compact?: boolean;
}

export const DigicamCollectionList: FC<DigicamCollectionListProps> = ({ compact = false }) => {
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
    { id: 'all', label: 'ALL (18)' },
    { id: 'favorites', label: `★ (${favoriteProfileIds.length})` },
    { id: 'custom', label: `CUSTOM (${customProfiles.length})` },
    ...FILM_CATEGORIES.map((cat) => ({
      id: cat as FilmProfileFilter,
      label: FILM_CATEGORY_LABELS[cat].toUpperCase(),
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
              className={`px-2 py-1 rounded-sm font-mono text-[8px] uppercase tracking-wider whitespace-nowrap border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E8492A] text-white border-[#E8492A] font-bold'
                  : 'bg-black/40 text-gray-400 border-white/10 hover:text-white hover:border-white/25'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Save Current Calibration as Custom Variation */}
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/5">
        <span className="font-mono text-[8.5px] text-gray-500 uppercase tracking-wider">
          {visibleProfiles.length} PROFILE{visibleProfiles.length === 1 ? '' : 'S'}
        </span>
        {!isSavingCustom ? (
          <button
            type="button"
            onClick={() => setIsSavingCustom(true)}
            data-testid="save-custom-profile-open-btn"
            className="font-mono text-[8.5px] uppercase tracking-wider text-amber-300 hover:text-amber-200 border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 rounded-sm cursor-pointer"
          >
            + SAVE CUSTOM
          </button>
        ) : (
          <div className="flex items-center gap-1 flex-1 justify-end">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Variation name..."
              data-testid="custom-profile-name-input"
              maxLength={32}
              className="w-28 bg-black border border-white/20 px-1.5 py-0.5 font-mono text-[9px] text-white outline-none focus:border-[#E8492A]"
            />
            <button
              type="button"
              onClick={handleSaveCustomVariation}
              data-testid="custom-profile-save-btn"
              className="font-mono text-[8.5px] uppercase px-1.5 py-0.5 bg-[#E8492A] text-white rounded-sm cursor-pointer"
            >
              SAVE
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSavingCustom(false);
                setCustomName('');
              }}
              className="font-mono text-[8.5px] uppercase px-1 py-0.5 text-gray-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Profile List */}
      <div data-testid="digicam-profile-list" className={compact ? 'space-y-1.5' : 'space-y-2'}>
        {visibleProfiles.length === 0 ? (
          <div className="py-6 px-3 text-center border border-white/5 rounded-sm bg-black/30 font-mono text-[9px] text-gray-500 uppercase">
            {activeCategoryFilter === 'favorites'
              ? 'No favorite profiles yet. Star a profile to pin it here.'
              : activeCategoryFilter === 'custom'
              ? 'No custom variations yet. Tune settings and tap + SAVE CUSTOM.'
              : 'No profiles match this category.'}
          </div>
        ) : (
          visibleProfiles.map((profile, index) => {
            const isSelected = activeDigicamId === profile.id;
            const isFavorite = favoriteProfileIds.includes(profile.id);
            const displayName = profile.title || `${profile.code || '00'} — ${profile.name}`;
            const isFirstFilm =
              activeCategoryFilter === 'all' &&
              profile.category === 'film' &&
              visibleProfiles[index - 1]?.category !== 'film' &&
              !profile.isCustom;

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
                      ? 'bg-neutral-900/90 border-[#E8492A]/60 shadow-lg'
                      : 'bg-black/40 border-white/5 hover:border-white/20 hover:bg-neutral-900/40'
                  }`}
                >
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveDigicamId(profile.id)}
                      data-testid={`digicam-card-${profile.id}`}
                      aria-pressed={isSelected}
                      aria-label={`Select ${displayName}`}
                      className="flex-1 min-w-0 p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer group"
                    >
                      <DigicamPreview id={profile.id} isSelected={isSelected} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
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

                    <div className="flex flex-col items-center pr-2 gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteProfile(profile.id)}
                        data-testid={`digicam-fav-${profile.id}`}
                        aria-label={isFavorite ? `Unfavorite ${displayName}` : `Favorite ${displayName}`}
                        aria-pressed={isFavorite}
                        className={`text-xs px-1 py-0.5 rounded transition-colors cursor-pointer ${
                          isFavorite ? 'text-amber-400' : 'text-gray-600 hover:text-gray-300'
                        }`}
                      >
                        {isFavorite ? '★' : '☆'}
                      </button>
                      {profile.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustom(profile.id)}
                          aria-label={`Delete custom profile ${displayName}`}
                          className="text-[9px] font-mono text-gray-600 hover:text-rose-400 cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {isSelected && <DigicamSettingsPanel profile={profile} />}
                </div>
              </Fragment>
            );
          })
        )}
      </div>
    </div>
  );
};
