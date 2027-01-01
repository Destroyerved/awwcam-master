package app.awwcam.nativecamera.imaging

import android.content.Context
import app.awwcam.nativecamera.data.PreferencesRepository
import app.awwcam.nativecamera.data.db.CustomFilmProfileDao
import app.awwcam.nativecamera.data.db.CustomFilmProfileEntity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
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

    @Volatile
    private var cachedBundledById: Map<String, FilmProfile>? = null

    fun getBundledProfiles(): List<FilmProfile> {
        cachedBundled?.let { return it }
        val catalog = FilmProfileParser.parseCatalog(readAsset("film_profiles.json"))
        val cameras = FilmProfileParser.parseCameras(readAsset("cameras.json"))
        val all = catalog.profiles + cameras.looks + cameras.cameras
        cachedBundledById = all.associateBy { it.id }
        cachedBundled = all
        return all
    }

    private fun readAsset(name: String): String =
        context.assets.open(name).bufferedReader().use { it.readText() }

    fun observeAllProfiles(): Flow<List<FilmProfile>> {
        val bundledFlow = flow { emit(getBundledProfiles()) }
        return combine(bundledFlow, customFilmDao.observeAll()) { bundled, customs ->
            val customMapped = customs.mapNotNull { entity ->
                runCatching {
                    FilmProfileParser.normalize(
                        json.decodeFromString<FilmProfile>(entity.profileJson).copy(
                            isCustom = true,
                            baseProfileId = entity.baseProfileId
                        )
                    )
                }.getOrNull()
            }
            bundled + customMapped
        }
    }

    fun observeFavoriteIds(): Flow<Set<String>> =
        preferencesRepository.preferences.map { it.favoriteFilmIds }

    suspend fun getProfileById(id: String): FilmProfile {
        val bundled = getBundledProfiles()
        (cachedBundledById?.get(id) ?: bundled.firstOrNull { it.id == id })?.let { return it }
        val custom = customFilmDao.listAll().firstOrNull { it.id == id }
        if (custom != null) {
            runCatching {
                return FilmProfileParser.normalize(
                    json.decodeFromString<FilmProfile>(custom.profileJson).copy(isCustom = true)
                )
            }
        }
        return bundled.first()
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
            baseProfileId = baseProfile.id,
            camera = null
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
