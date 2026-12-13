package app.awwcam.nativecamera.imaging

import android.content.Context
import app.awwcam.nativecamera.data.PreferencesRepository
import app.awwcam.nativecamera.data.db.CustomFilmProfileDao
import app.awwcam.nativecamera.data.db.CustomFilmProfileEntity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

class FilmProfileRepository(
    private val context: Context,
    private val customFilmDao: CustomFilmProfileDao,
    private val preferencesRepository: PreferencesRepository
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    @Volatile
    private var cachedBundled: List<FilmProfile>? = null

    fun getBundledProfiles(): List<FilmProfile> {
        cachedBundled?.let { return it }
        val raw = context.assets.open("film_profiles.json").bufferedReader().use { it.readText() }
        val catalog = FilmProfileParser.parseCatalog(raw)
        cachedBundled = catalog.profiles
        return catalog.profiles
    }

    fun observeAllProfiles(): Flow<List<FilmProfile>> {
        val bundledFlow = flow { emit(getBundledProfiles()) }
        return combine(bundledFlow, customFilmDao.observeAll()) { bundled, customs ->
            val customMapped = customs.mapNotNull { entity ->
                runCatching {
                    json.decodeFromString<FilmProfile>(entity.profileJson).copy(
                        isCustom = true,
                        baseProfileId = entity.baseProfileId
                    )
                }.getOrNull()
            }
            bundled + customMapped
        }
    }

    fun observeFavoriteIds(): Flow<Set<String>> =
        preferencesRepository.preferences.combine(customFilmDao.observeAll()) { prefs, _ ->
            prefs.favoriteFilmIds
        }

    suspend fun getProfileById(id: String): FilmProfile {
        val bundled = getBundledProfiles().firstOrNull { it.id == id }
        if (bundled != null) return bundled
        val custom = customFilmDao.listAll().firstOrNull { it.id == id }
        if (custom != null) {
            runCatching {
                return json.decodeFromString<FilmProfile>(custom.profileJson).copy(isCustom = true)
            }
        }
        return getBundledProfiles().first()
    }

    suspend fun toggleFavorite(profileId: String) {
        preferencesRepository.toggleFavoriteFilm(profileId)
    }

    suspend fun saveCustomVariation(
        name: String,
        baseProfile: FilmProfile,
        contrastScale: Float = 1f,
        saturationScale: Float = 1f,
        grainAmount: Float = baseProfile.grain.amount,
        vignetteStrength: Float = baseProfile.vignette.strength
    ): FilmProfile {
        val now = System.currentTimeMillis()
        val id = "custom-${UUID.randomUUID().toString().take(8)}"
        val customProfile = baseProfile.copy(
            id = id,
            code = "C",
            name = name.trim().uppercase().take(28),
            title = "C — ${name.trim().uppercase().take(28)}",
            contrast = (baseProfile.contrast * contrastScale).coerceIn(0.4f, 2.2f),
            saturation = if (baseProfile.monochrome) 0f else (baseProfile.saturation * saturationScale).coerceIn(0f, 2.2f),
            grain = baseProfile.grain.copy(amount = grainAmount.coerceIn(0f, 0.3f)),
            vignette = baseProfile.vignette.copy(strength = vignetteStrength.coerceIn(0f, 1f)),
            isCustom = true,
            baseProfileId = baseProfile.id
        )
        customFilmDao.upsert(
            CustomFilmProfileEntity(
                id = id,
                name = customProfile.name,
                baseProfileId = baseProfile.id,
                profileJson = json.encodeToString(customProfile),
                createdAt = now,
                updatedAt = now
            )
        )
        return customProfile
    }

    suspend fun deleteCustomVariation(id: String) {
        customFilmDao.deleteById(id)
    }
}
