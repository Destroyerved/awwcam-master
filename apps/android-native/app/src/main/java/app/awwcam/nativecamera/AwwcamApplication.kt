package app.awwcam.nativecamera

import android.app.Application
import android.os.Build
import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityInspector
import app.awwcam.nativecamera.camera.controller.CameraSessionController
import app.awwcam.nativecamera.camera.controller.OrientationSensor
import app.awwcam.nativecamera.data.MediaStoreRepository
import app.awwcam.nativecamera.data.PreferencesRepository
import app.awwcam.nativecamera.data.db.AwwcamDatabase
import app.awwcam.nativecamera.imaging.FilmProfileRepository
import app.awwcam.nativecamera.imaging.pipeline.CapturePipeline
import app.awwcam.nativecamera.permissions.PermissionManager
import app.awwcam.nativecamera.procontrols.ControlLayoutRepository
import app.awwcam.nativecamera.sync.AuthTokenStore
import app.awwcam.nativecamera.sync.AwwcamApiService

class AppContainer(application: Application) {
    val deviceKey: String = "${Build.MANUFACTURER}_${Build.MODEL}".trim()
    val database: AwwcamDatabase by lazy { AwwcamDatabase.getInstance(application) }
    val preferencesRepository: PreferencesRepository by lazy { PreferencesRepository(application) }
    val mediaStoreRepository: MediaStoreRepository by lazy { MediaStoreRepository(application) }
    val capabilityInspector: CameraCapabilityInspector by lazy { CameraCapabilityInspector(application) }
    val controlLayoutRepository: ControlLayoutRepository by lazy { ControlLayoutRepository(application) }
    val permissionManager: PermissionManager by lazy { PermissionManager(application) }
    val authTokenStore: AuthTokenStore by lazy { AuthTokenStore(application) }
    val apiService: AwwcamApiService by lazy { AwwcamApiService(authTokenStore, preferencesRepository) }
    val filmProfileRepository: FilmProfileRepository by lazy {
        FilmProfileRepository(application, database.customFilmProfileDao(), preferencesRepository)
    }
    val capturePipeline: CapturePipeline by lazy {
        CapturePipeline(
            context = application,
            filmRepository = filmProfileRepository,
            photoDao = database.photoDao(),
            syncQueueDao = database.syncQueueDao(),
            mediaStoreRepository = mediaStoreRepository,
            preferencesRepository = preferencesRepository,
            authTokenStore = authTokenStore
        )
    }
    val orientationSensor: OrientationSensor by lazy { OrientationSensor(application) }

    fun createCameraSessionController(application: Application): CameraSessionController =
        CameraSessionController(application)
}

class AwwcamApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
