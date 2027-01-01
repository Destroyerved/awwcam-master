package app.awwcam.nativecamera.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.UUID

private val Context.prefsDataStore: DataStore<Preferences> by preferencesDataStore(name = "awwcam_settings")

data class UserCameraPreferences(
    val activeLensId: String? = null,
    val lastCaptureMode: String = "PHOTO",
    val defaultFilmProfileId: String = "ccd-03",
    val defaultFilmStrength: Float = 1.0f,
    val defaultAspectRatio: String = "4:3",
    val aspectRatioChosen: Boolean = false,
    val videoAspectRatio: String = "16:9",
    val shapeBeforeCamera: String? = null,
    val clipShapeBeforeCamera: String? = null,
    val gridOverlayMode: String = "OFF", // OFF, THIRDS, GOLDEN, SQUARE
    val levelEnabled: Boolean = false,
    val histogramEnabled: Boolean = false,
    val zebraEnabled: Boolean = false,
    val focusPeakingEnabled: Boolean = false,
    val dateStampEnabled: Boolean = false,
    val printFrame: Boolean = true,
    val mirrorFrontCamera: Boolean = true,
    val geotagPhotos: Boolean = false,
    val stripGpsOnUpload: Boolean = true,
    val saveOriginalCopy: Boolean = true,
    val syncNotificationsEnabled: Boolean = false,
    /** The address of somebody's own Awwcam server, or empty. */
    val apiBaseUrl: String = "",
    val favoriteFilmIds: Set<String> = emptySet(),
    val localDeviceId: String = "",
    val syncCursor: Long = 0L
)

/** People type `photos.example.com` or paste the address with `/api` behind it. Both should work. */
internal fun tidyServerAddress(typed: String): String {
    val address = typed.trim().trimEnd('/').removeSuffix("/api").trimEnd('/')
    return if (address.isEmpty() || "://" in address) address else "https://$address"
}

/** False for text that no request can be sent to, such as an address with a space in it. */
internal fun isServerAddress(tidied: String): Boolean = tidied.toHttpUrlOrNull() != null

class PreferencesRepository(private val context: Context) {
    private object Keys {
        val ACTIVE_LENS_ID = stringPreferencesKey("active_lens_id")
        val LAST_CAPTURE_MODE = stringPreferencesKey("last_capture_mode")
        val DEFAULT_FILM_ID = stringPreferencesKey("default_film_id")
        val DEFAULT_FILM_STRENGTH = floatPreferencesKey("default_film_strength")
        val DEFAULT_ASPECT_RATIO = stringPreferencesKey("default_aspect_ratio")
        val ASPECT_RATIO_CHOSEN = booleanPreferencesKey("aspect_ratio_chosen")
        val VIDEO_ASPECT_RATIO = stringPreferencesKey("video_aspect_ratio")
        val SHAPE_BEFORE_CAMERA = stringPreferencesKey("shape_before_camera")
        val CLIP_SHAPE_BEFORE_CAMERA = stringPreferencesKey("clip_shape_before_camera")
        val GRID_OVERLAY = stringPreferencesKey("grid_overlay_mode")
        val LEVEL_ENABLED = booleanPreferencesKey("level_enabled")
        val HISTOGRAM_ENABLED = booleanPreferencesKey("histogram_enabled")
        val ZEBRA_ENABLED = booleanPreferencesKey("zebra_enabled")
        val FOCUS_PEAKING_ENABLED = booleanPreferencesKey("focus_peaking_enabled")
        val DATE_STAMP_ENABLED = booleanPreferencesKey("date_stamp_enabled")
        val PRINT_FRAME = booleanPreferencesKey("print_frame")
        val MIRROR_FRONT = booleanPreferencesKey("mirror_front_camera")
        val GEOTAG_PHOTOS = booleanPreferencesKey("geotag_photos")
        val STRIP_GPS_UPLOAD = booleanPreferencesKey("strip_gps_on_upload")
        val SAVE_ORIGINAL_COPY = booleanPreferencesKey("save_original_copy")
        val SYNC_NOTIFICATIONS = booleanPreferencesKey("sync_notifications_enabled")
        val API_BASE_URL = stringPreferencesKey("api_base_url")
        val FAVORITE_FILMS = stringSetPreferencesKey("favorite_film_ids")
        val LOCAL_DEVICE_ID = stringPreferencesKey("local_device_id")
        val SYNC_CURSOR = longPreferencesKey("sync_cursor")
    }

    val preferences: Flow<UserCameraPreferences> = context.prefsDataStore.data.map { prefs ->
        UserCameraPreferences(
            activeLensId = prefs[Keys.ACTIVE_LENS_ID],
            lastCaptureMode = prefs[Keys.LAST_CAPTURE_MODE] ?: "PHOTO",
            defaultFilmProfileId = prefs[Keys.DEFAULT_FILM_ID] ?: "ccd-03",
            defaultFilmStrength = prefs[Keys.DEFAULT_FILM_STRENGTH] ?: 1.0f,
            defaultAspectRatio = prefs[Keys.DEFAULT_ASPECT_RATIO] ?: "4:3",
            aspectRatioChosen = prefs[Keys.ASPECT_RATIO_CHOSEN] ?: false,
            videoAspectRatio = prefs[Keys.VIDEO_ASPECT_RATIO] ?: "16:9",
            shapeBeforeCamera = prefs[Keys.SHAPE_BEFORE_CAMERA],
            clipShapeBeforeCamera = prefs[Keys.CLIP_SHAPE_BEFORE_CAMERA],
            gridOverlayMode = prefs[Keys.GRID_OVERLAY] ?: "OFF",
            levelEnabled = prefs[Keys.LEVEL_ENABLED] ?: false,
            histogramEnabled = prefs[Keys.HISTOGRAM_ENABLED] ?: false,
            zebraEnabled = prefs[Keys.ZEBRA_ENABLED] ?: false,
            focusPeakingEnabled = prefs[Keys.FOCUS_PEAKING_ENABLED] ?: false,
            dateStampEnabled = prefs[Keys.DATE_STAMP_ENABLED] ?: false,
            printFrame = prefs[Keys.PRINT_FRAME] ?: true,
            mirrorFrontCamera = prefs[Keys.MIRROR_FRONT] ?: true,
            geotagPhotos = prefs[Keys.GEOTAG_PHOTOS] ?: false,
            stripGpsOnUpload = prefs[Keys.STRIP_GPS_UPLOAD] ?: true,
            saveOriginalCopy = prefs[Keys.SAVE_ORIGINAL_COPY] ?: true,
            syncNotificationsEnabled = prefs[Keys.SYNC_NOTIFICATIONS] ?: false,
            apiBaseUrl = prefs[Keys.API_BASE_URL].orEmpty(),
            favoriteFilmIds = prefs[Keys.FAVORITE_FILMS] ?: emptySet(),
            localDeviceId = prefs[Keys.LOCAL_DEVICE_ID] ?: "",
            syncCursor = prefs[Keys.SYNC_CURSOR] ?: 0L
        )
    }

    suspend fun getSnapshot(): UserCameraPreferences = preferences.first()

    suspend fun getOrCreateLocalDeviceId(): String {
        val current = getSnapshot().localDeviceId
        if (current.isNotBlank()) return current
        val created = "android_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        context.prefsDataStore.edit { it[Keys.LOCAL_DEVICE_ID] = created }
        return created
    }

    suspend fun updateCameraUiState(
        lensId: String?,
        mode: String,
        filmId: String,
        filmStrength: Float,
        aspectRatio: String,
        aspectRatioChosen: Boolean,
        videoAspectRatio: String,
        shapeBeforeCamera: String?,
        clipShapeBeforeCamera: String?,
        gridMode: String,
        levelEnabled: Boolean,
        histogramEnabled: Boolean,
        zebraEnabled: Boolean,
        focusPeakingEnabled: Boolean,
        dateStampEnabled: Boolean,
        printFrame: Boolean,
        mirrorFrontCamera: Boolean
    ) {
        context.prefsDataStore.edit { prefs ->
            if (lensId != null) prefs[Keys.ACTIVE_LENS_ID] = lensId
            prefs[Keys.LAST_CAPTURE_MODE] = mode
            prefs[Keys.DEFAULT_FILM_ID] = filmId
            prefs[Keys.DEFAULT_FILM_STRENGTH] = filmStrength
            prefs[Keys.DEFAULT_ASPECT_RATIO] = aspectRatio
            prefs[Keys.ASPECT_RATIO_CHOSEN] = aspectRatioChosen
            prefs[Keys.VIDEO_ASPECT_RATIO] = videoAspectRatio
            prefs.setOrRemove(Keys.SHAPE_BEFORE_CAMERA, shapeBeforeCamera)
            prefs.setOrRemove(Keys.CLIP_SHAPE_BEFORE_CAMERA, clipShapeBeforeCamera)
            prefs[Keys.GRID_OVERLAY] = gridMode
            prefs[Keys.LEVEL_ENABLED] = levelEnabled
            prefs[Keys.HISTOGRAM_ENABLED] = histogramEnabled
            prefs[Keys.ZEBRA_ENABLED] = zebraEnabled
            prefs[Keys.FOCUS_PEAKING_ENABLED] = focusPeakingEnabled
            prefs[Keys.DATE_STAMP_ENABLED] = dateStampEnabled
            prefs[Keys.PRINT_FRAME] = printFrame
            prefs[Keys.MIRROR_FRONT] = mirrorFrontCamera
        }
    }

    private fun MutablePreferences.setOrRemove(key: Preferences.Key<String>, value: String?) {
        if (value != null) this[key] = value else remove(key)
    }

    suspend fun setGeotagPhotos(enabled: Boolean) {
        context.prefsDataStore.edit { it[Keys.GEOTAG_PHOTOS] = enabled }
    }

    suspend fun setStripGpsOnUpload(enabled: Boolean) {
        context.prefsDataStore.edit { it[Keys.STRIP_GPS_UPLOAD] = enabled }
    }

    suspend fun setSaveOriginalCopy(enabled: Boolean) {
        context.prefsDataStore.edit { it[Keys.SAVE_ORIGINAL_COPY] = enabled }
    }

    suspend fun setSyncNotificationsEnabled(enabled: Boolean) {
        context.prefsDataStore.edit { it[Keys.SYNC_NOTIFICATIONS] = enabled }
    }

    suspend fun setApiBaseUrl(url: String) {
        context.prefsDataStore.edit { it[Keys.API_BASE_URL] = tidyServerAddress(url) }
    }

    suspend fun toggleFavoriteFilm(profileId: String) {
        context.prefsDataStore.edit { prefs ->
            val current = prefs[Keys.FAVORITE_FILMS] ?: emptySet()
            prefs[Keys.FAVORITE_FILMS] = if (current.contains(profileId)) {
                current - profileId
            } else {
                current + profileId
            }
        }
    }

    suspend fun setSyncCursor(cursor: Long) {
        context.prefsDataStore.edit { it[Keys.SYNC_CURSOR] = cursor }
    }
}
