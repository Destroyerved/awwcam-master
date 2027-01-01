package app.awwcam.nativecamera.ui

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Application
import android.content.Context
import android.graphics.Bitmap
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.awwcam.nativecamera.AwwcamApplication
import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.CameraDeviceCapabilities
import app.awwcam.nativecamera.camera.capabilities.DeviceCapabilityReport
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CameraSessionController
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.GridOverlayMode
import app.awwcam.nativecamera.camera.controller.LiveAnalysisMetrics
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.data.UserCameraPreferences
import app.awwcam.nativecamera.data.db.AlbumEntity
import app.awwcam.nativecamera.data.db.AlbumPhotoCrossRef
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.ContextualTriggerAction
import app.awwcam.nativecamera.permissions.PermissionSnapshot
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.procontrols.CameraControlLayout
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.PresetCatalog
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ProControlResolver
import app.awwcam.nativecamera.procontrols.ProControlRuntimeState
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.sync.ApiResponse
import app.awwcam.nativecamera.sync.StorageQuotaDto
import app.awwcam.nativecamera.sync.StoredAuthSession
import app.awwcam.nativecamera.sync.SyncScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.Instant
import java.util.UUID

sealed class PermissionUiPrompt {
    data class Rationale(val permission: AppPermission) : PermissionUiPrompt()
    data class SettingsGuidance(val permission: AppPermission) : PermissionUiPrompt()
}

internal fun favouritesFirst(films: List<FilmProfile>, favourites: Set<String>): List<FilmProfile> =
    films.sortedByDescending { it.id in favourites }

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val awwcamApp = application as AwwcamApplication
    private val container = awwcamApp.container
    val cameraController: CameraSessionController = container.createCameraSessionController(application)
    val orientationSensor = container.orientationSensor

    private val initialCapabilities = CameraCapabilityMapper.mapDeviceCapabilities(
        inputs = emptyList(),
        manufacturer = Build.MANUFACTURER,
        model = Build.MODEL,
        osVersion = Build.VERSION.RELEASE ?: "unknown",
        sdkInt = Build.VERSION.SDK_INT,
        timestampIso = Instant.now().toString()
    )

    // Start with a lightweight placeholder and inspect Camera2 characteristics off
    // the main thread in init; the UI rebinds once the real lens list arrives.
    private val _capabilities = MutableStateFlow(initialCapabilities)
    val capabilities: StateFlow<CameraDeviceCapabilities> = _capabilities.asStateFlow()

    private val _capabilityReport = MutableStateFlow(
        CameraCapabilityMapper.toCapabilityReport(initialCapabilities)
    )
    val capabilityReport: StateFlow<DeviceCapabilityReport> = _capabilityReport.asStateFlow()

    private val _cameraParams = MutableStateFlow(ActiveCameraParameters())
    val cameraParams: StateFlow<ActiveCameraParameters> = _cameraParams.asStateFlow()

    private val _activePermissionPrompt = MutableStateFlow<PermissionUiPrompt?>(null)
    val activePermissionPrompt: StateFlow<PermissionUiPrompt?> = _activePermissionPrompt.asStateFlow()

    // A channel keeps the first request until the screen is there to show it.
    private val _pendingOsPermissionRequest = Channel<Pair<AppPermission, Array<String>>>(Channel.BUFFERED)
    val pendingOsPermissionRequest = _pendingOsPermissionRequest.receiveAsFlow()

    private val _isCapturing = MutableStateFlow(false)
    val isCapturing: StateFlow<Boolean> = _isCapturing.asStateFlow()

    private val _countdownRemainingSec = MutableStateFlow(0)
    val countdownRemainingSec: StateFlow<Int> = _countdownRemainingSec.asStateFlow()

    private var countdownJob: Job? = null

    private val _screenFlash = MutableStateFlow(false)

    /** True while the screen lights up a selfie. */
    val screenFlash: StateFlow<Boolean> = _screenFlash.asStateFlow()

    /** Recording goes on by itself once the question about the microphone is answered. */
    private var recordAfterMicrophone = false

    private val _shutterFlashTick = MutableStateFlow(0L)
    val shutterFlashTick: StateFlow<Long> = _shutterFlashTick.asStateFlow()

    private val _statusBanner = MutableStateFlow<String?>(null)
    val statusBanner: StateFlow<String?> = _statusBanner.asStateFlow()

    private val _quota = MutableStateFlow<StorageQuotaDto?>(null)
    val quota: StateFlow<StorageQuotaDto?> = _quota.asStateFlow()

    private val _authBusy = MutableStateFlow(false)
    val authBusy: StateFlow<Boolean> = _authBusy.asStateFlow()

    private val _authError = MutableStateFlow<String?>(null)
    val authError: StateFlow<String?> = _authError.asStateFlow()

    /** Legacy storage prompt is shown at most once per app session. */
    private var legacyStoragePromptShown = false

    private var persistPreferencesJob: Job? = null

    val permissions: StateFlow<PermissionSnapshot> = container.permissionManager.snapshot
    val analysisMetrics: StateFlow<LiveAnalysisMetrics> = cameraController.analysisMetrics
    val isCameraBound: StateFlow<Boolean> = cameraController.isBound
    val isRecordingVideo: StateFlow<Boolean> = cameraController.isRecording
    val recordingDurationMs: StateFlow<Long> = cameraController.recordingDurationMs
    val rollDegrees: StateFlow<Float> = orientationSensor.rollDegrees
    val deviceRotationDegrees: StateFlow<Int> = orientationSensor.deviceRotationDegrees

    val userPrefs: StateFlow<UserCameraPreferences> = container.preferencesRepository.preferences
        .stateIn(viewModelScope, SharingStarted.Eagerly, UserCameraPreferences())

    val filmProfiles: StateFlow<List<FilmProfile>> = container.filmProfileRepository.observeAllProfiles()
        .stateIn(viewModelScope, SharingStarted.Eagerly, container.filmProfileRepository.getBundledProfiles())

    val favoriteFilmIds: StateFlow<Set<String>> = container.filmProfileRepository.observeFavoriteIds()
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptySet())

    /** Favourites come first, so the looks someone uses every day are one swipe away. */
    val looks: StateFlow<List<FilmProfile>> = profiles { it.camera == null }

    /** Whole cameras, which also bring their shape, print and date along. */
    val cameras: StateFlow<List<FilmProfile>> = profiles { it.camera != null }

    private fun profiles(belongs: (FilmProfile) -> Boolean): StateFlow<List<FilmProfile>> =
        combine(filmProfiles, favoriteFilmIds) { all, favourites -> favouritesFirst(all.filter(belongs), favourites) }
            .stateIn(viewModelScope, SharingStarted.Eagerly, filmProfiles.value.filter(belongs))

    private val _choosingCameras = MutableStateFlow(false)

    /** Whether the strip above the shutter shows cameras or looks. It follows what was picked last. */
    val choosingCameras: StateFlow<Boolean> = _choosingCameras.asStateFlow()

    val controlLayout: StateFlow<CameraControlLayout> = container.controlLayoutRepository
        .observeLayout(container.deviceKey)
        .stateIn(
            viewModelScope,
            SharingStarted.Eagerly,
            PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        )

    val customControlPresets: StateFlow<Map<String, CameraControlLayout>> =
        container.controlLayoutRepository.observeCustomPresets()
            .stateIn(viewModelScope, SharingStarted.Eagerly, emptyMap())

    val photos: StateFlow<List<PhotoEntity>> = container.database.photoDao().observeAll()
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val albums: StateFlow<List<AlbumEntity>> = container.database.albumDao().observeAll()
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val albumCrossRefs: StateFlow<List<AlbumPhotoCrossRef>> = container.database.albumDao().observeAllCrossRefs()
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val pendingSyncCount: StateFlow<Int> = container.database.syncQueueDao().observePendingCount()
        .stateIn(viewModelScope, SharingStarted.Eagerly, 0)

    val authSession: StateFlow<StoredAuthSession?> = container.authTokenStore.session

    val activeLens: StateFlow<LensCapability?> = combine(_capabilities, _cameraParams) { caps, params ->
        caps.findLens(params.selectedLensId)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, _capabilities.value.findLens(null))

    val resolvedControls: StateFlow<List<ResolvedProControl>> = combine(
        controlLayout,
        activeLens,
        _capabilities,
        _cameraParams
    ) { layout, lens, caps, params ->
        val runtime = ProControlRuntimeState(
            isManualExposureActive = lens?.supportsManualExposure == true &&
                params.manualIso != null &&
                params.manualExposureTimeNs != null,
            isManualFocusActive = lens?.supportsManualFocus == true &&
                params.focusMode == FocusModeSetting.MANUAL,
            isManualKelvinWbActive = lens?.supportsKelvinWhiteBalance == true &&
                params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN,
            totalDeviceLenses = caps.lenses.size,
            isVideoMode = params.captureMode == CaptureMode.VIDEO,
            isNightMode = params.captureMode == CaptureMode.NIGHT
        )
        ProControlResolver.resolveAll(layout, lens, caps.lenses, runtime)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    init {
        viewModelScope.launch {
            val capsDeferred = async(Dispatchers.Default) {
                container.capabilityInspector.inspect()
            }
            val saved = container.preferencesRepository.preferences.first()
            container.preferencesRepository.getOrCreateLocalDeviceId()
            val caps = capsDeferred.await()
            val report = withContext(Dispatchers.Default) {
                container.capabilityInspector.generateReport(forceRefresh = false)
            }

            val restoredLens = caps.findLens(saved.activeLensId)
            val restoredMode = runCatching { CaptureMode.valueOf(saved.lastCaptureMode) }
                .getOrDefault(CaptureMode.PHOTO)
            val restoredGrid = runCatching { GridOverlayMode.valueOf(saved.gridOverlayMode) }
                .getOrDefault(GridOverlayMode.OFF)

            _cameraParams.value = ActiveCameraParameters(
                selectedLensId = restoredLens?.id,
                captureMode = restoredMode,
                filmProfileId = saved.defaultFilmProfileId,
                filmStrength = saved.defaultFilmStrength,
                aspectRatio = saved.defaultAspectRatio,
                aspectRatioChosen = saved.aspectRatioChosen,
                videoAspectRatio = saved.videoAspectRatio,
                shapeBeforeCamera = saved.shapeBeforeCamera,
                clipShapeBeforeCamera = saved.clipShapeBeforeCamera,
                gridOverlayMode = restoredGrid,
                levelEnabled = saved.levelEnabled,
                histogramEnabled = saved.histogramEnabled,
                zebraEnabled = saved.zebraEnabled,
                focusPeakingEnabled = saved.focusPeakingEnabled,
                dateStampEnabled = saved.dateStampEnabled,
                printFrame = saved.printFrame,
                mirrorFrontCamera = saved.mirrorFrontCamera
            )
            _choosingCameras.value = profileOf(saved.defaultFilmProfileId)?.camera != null
            _capabilityReport.value = report
            _capabilities.value = caps

            container.permissionManager.refreshFromOs()
            if (container.authTokenStore.isAuthenticated) {
                refreshStorageQuota()
            }
        }
        viewModelScope.launch {
            orientationSensor.deviceRotationDegrees.collect(cameraController::setDeviceRotation)
        }
    }

    fun onAppForegrounded(activity: Activity?) {
        orientationSensor.start()
        viewModelScope.launch {
            val snapshot = container.permissionManager.refreshFromOs(activity)
            val camRec = snapshot.records[AppPermission.CAMERA]
            if (camRec != null && camRec.status != PermissionStatus.GRANTED &&
                !camRec.hasPromptedBefore && !camRec.rationaleDismissedByUser
            ) {
                // A camera app needs no extra dialog to explain this one; the screen behind it does.
                acceptPermissionRationale(AppPermission.CAMERA)
            }
        }
    }

    fun onAppBackgrounded() {
        cancelCountdown()
        orientationSensor.stop()
    }

    /**
     * On Android 8-9 the public Pictures/Movies exports need WRITE_EXTERNAL_STORAGE.
     * Ask once when the camera becomes usable so the first capture can already be
     * exported; Android 10+ uses scoped MediaStore and needs no prompt.
     */
    fun ensureLegacyStoragePermission(activity: Activity?) {
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.P) return
        if (container.permissionManager.isGrantedInOs(AppPermission.STORAGE)) return
        if (legacyStoragePromptShown) return
        legacyStoragePromptShown = true
        requestPermissionContextually(AppPermission.STORAGE, activity)
    }

    fun requestPermissionContextually(permission: AppPermission, activity: Activity?) {
        viewModelScope.launch {
            when (container.permissionManager.triggerContextual(permission, activity)) {
                is ContextualTriggerAction.AlreadyGranted -> Unit
                is ContextualTriggerAction.ShowPrePromptRationale -> {
                    _activePermissionPrompt.value = PermissionUiPrompt.Rationale(permission)
                }
                is ContextualTriggerAction.ShowSettingsGuidance -> {
                    _activePermissionPrompt.value = PermissionUiPrompt.SettingsGuidance(permission)
                }
            }
        }
    }

    fun acceptPermissionRationale(permission: AppPermission) {
        viewModelScope.launch {
            _activePermissionPrompt.value = null
            container.permissionManager.markRationaleAccepted(permission)
            val manifestPerms = container.permissionManager.manifestPermissionsFor(permission)
            if (manifestPerms.isNotEmpty()) {
                _pendingOsPermissionRequest.send(permission to manifestPerms)
            } else {
                container.permissionManager.refreshFromOs()
            }
        }
    }

    fun dismissPermissionPrompt(permission: AppPermission, wasRationale: Boolean) {
        viewModelScope.launch {
            _activePermissionPrompt.value = null
            if (wasRationale) {
                container.permissionManager.markRationaleDismissed(permission)
            }
            recordIfWaitingFor(permission)
        }
    }

    private fun recordIfWaitingFor(permission: AppPermission) {
        if (permission != AppPermission.MICROPHONE || !recordAfterMicrophone) return
        recordAfterMicrophone = false
        if (_cameraParams.value.captureMode == CaptureMode.VIDEO && !isRecordingVideo.value) toggleVideoRecording(null)
    }

    fun handleOsPermissionResult(permission: AppPermission, results: Map<String, Boolean>, activity: Activity?) {
        viewModelScope.launch {
            val updated = container.permissionManager.recordOsResult(permission, results, activity)
            if (permission == AppPermission.LOCATION &&
                updated.status == PermissionStatus.GRANTED
            ) {
                container.preferencesRepository.setGeotagPhotos(true)
            } else if (permission == AppPermission.NOTIFICATIONS &&
                updated.status == PermissionStatus.GRANTED
            ) {
                container.preferencesRepository.setSyncNotificationsEnabled(true)
            }
            recordIfWaitingFor(permission)
        }
    }

    fun openAppSettings() {
        _activePermissionPrompt.value = null
        container.permissionManager.openAppSettings()
    }

    fun updateCameraParameters(transform: (ActiveCameraParameters) -> ActiveCameraParameters) {
        val current = _cameraParams.value
        val requested = transform(current)
        // Changing mode, lens, format or shape rebinds the camera, which would cut a running clip short.
        val next = if (isRecordingVideo.value) {
            requested.copy(
                captureMode = current.captureMode,
                selectedLensId = current.selectedLensId,
                captureFormat = current.captureFormat,
                mirrorFrontCamera = current.mirrorFrontCamera,
                videoAspectRatio = current.videoAspectRatio,
                clipShapeBeforeCamera = current.clipShapeBeforeCamera
            )
        } else {
            requested
        }
        if (next.captureMode != current.captureMode) cancelCountdown()
        _cameraParams.value = next
        // Resolve the lens from the *new* parameters instead of the derived StateFlow,
        // whose value can still be stale immediately after updating _cameraParams.
        cameraController.applyParameters(next, _capabilities.value.findLens(next.selectedLensId))

        // Slider ticks arrive far faster than DataStore can persist; coalesce writes
        // into one debounced save while camera controls themselves apply immediately.
        persistPreferencesJob?.cancel()
        persistPreferencesJob = viewModelScope.launch {
            delay(PREFERENCE_PERSIST_DEBOUNCE_MS)
            container.preferencesRepository.updateCameraUiState(
                lensId = next.selectedLensId,
                mode = next.captureMode.name,
                filmId = next.filmProfileId,
                filmStrength = next.filmStrength,
                aspectRatio = next.aspectRatio,
                aspectRatioChosen = next.aspectRatioChosen,
                videoAspectRatio = next.videoAspectRatio,
                shapeBeforeCamera = next.shapeBeforeCamera,
                clipShapeBeforeCamera = next.clipShapeBeforeCamera,
                gridMode = next.gridOverlayMode.name,
                levelEnabled = next.levelEnabled,
                histogramEnabled = next.histogramEnabled,
                zebraEnabled = next.zebraEnabled,
                focusPeakingEnabled = next.focusPeakingEnabled,
                dateStampEnabled = next.dateStampEnabled,
                printFrame = next.printFrame,
                mirrorFrontCamera = next.mirrorFrontCamera
            )
        }
    }

    fun switchLens(lensId: String) {
        val target = _capabilities.value.findLens(lensId) ?: return
        updateCameraParameters {
            it.copy(
                selectedLensId = target.id,
                zoomRatio = 1f,
                manualIso = if (target.supportsManualExposure) it.manualIso else null,
                manualExposureTimeNs = if (target.supportsManualExposure) it.manualExposureTimeNs else null,
                manualFocusDiopters = if (target.supportsManualFocus) it.manualFocusDiopters else null
            )
        }
    }

    fun flipFrontBackCamera() {
        val currentFacing = activeLens.value?.facing ?: LensFacing.BACK
        val targetFacing = if (currentFacing == LensFacing.FRONT) LensFacing.BACK else LensFacing.FRONT
        val target = _capabilities.value.primaryLensForFacing(targetFacing) ?: return
        switchLens(target.id)
    }

    private fun profileOf(id: String): FilmProfile? = filmProfiles.value.firstOrNull { it.id == id }

    /** Puts in a film, or picks up a whole camera. */
    fun selectFilmProfile(profile: FilmProfile) {
        _choosingCameras.value = profile.camera != null
        updateCameraParameters { it.withFilm(profileOf(it.filmProfileId), profile) }
    }

    /** Takes plain photos, until a look or a camera is picked. */
    fun clearLook() = updateCameraParameters {
        val plain = it.copy(filmStrength = 0f)
        if (profileOf(it.filmProfileId)?.camera == null) plain
        else plain.withoutCamera().copy(filmProfileId = looks.value.first().id)
    }

    /** Moves along the strip of looks or cameras, which starts with a plain photo. */
    fun stepLook(delta: Int) {
        val strip = if (_choosingCameras.value) cameras.value else looks.value
        val params = _cameraParams.value
        val current = if (params.filmStrength > 0f) strip.indexOfFirst { it.id == params.filmProfileId } else -1
        when (val next = (current + 1 + delta).mod(strip.size + 1) - 1) {
            -1 -> clearLook()
            else -> selectFilmProfile(strip[next])
        }
    }

    fun toggleFavoriteFilm(profileId: String) {
        viewModelScope.launch {
            container.filmProfileRepository.toggleFavorite(profileId)
        }
    }

    /** What the shutter button does: it takes photos, starts or stops a clip, or ends the countdown. */
    fun triggerCapture(burstCount: Int = 1) {
        if (countdownJob?.isActive == true) {
            cancelCountdown()
            return
        }
        if (isRecordingVideo.value) {
            cameraController.stopVideoRecording()
            return
        }
        if (_isCapturing.value) return
        if (!cameraController.isBound.value) {
            showBanner("The camera is still starting")
            return
        }
        val seconds = _cameraParams.value.timerSeconds
        if (seconds == 0 || burstCount > 1) {
            capture(burstCount)
            return
        }
        countdownJob = viewModelScope.launch {
            try {
                for (sec in seconds downTo 1) {
                    _countdownRemainingSec.value = sec
                    delay(1000L)
                }
            } finally {
                _countdownRemainingSec.value = 0
            }
            capture(burstCount)
        }
    }

    fun cancelCountdown() {
        countdownJob?.cancel()
    }

    private fun capture(burstCount: Int) {
        if (_cameraParams.value.captureMode == CaptureMode.VIDEO) {
            toggleVideoRecording(null)
            return
        }
        viewModelScope.launch {
            _isCapturing.value = true
            try {
                val params = _cameraParams.value
                val lens = _capabilities.value.findLens(params.selectedLensId)
                if (!cameraController.isBound.value) {
                    showBanner("The camera is still starting")
                    return@launch
                }
                if (needsScreenLight(params, lens)) {
                    _screenFlash.value = true
                    // The camera needs a moment to get used to the light.
                    delay(SCREEN_LIGHT_SETTLE_MS)
                }

                _shutterFlashTick.value = System.currentTimeMillis()
                val location = if (userPrefs.value.geotagPhotos) {
                    withContext(Dispatchers.IO) { readLastLocationSafely() }
                } else {
                    null
                }
                val frames = cameraController.capturePhotoSet(
                    params = params,
                    lens = lens,
                    rotationDegrees = orientationSensor.deviceRotationDegrees.value,
                    burstCount = burstCount,
                    location = location
                )
                _screenFlash.value = false
                val saved = container.capturePipeline.saveCapture(frames, params)
                val wantedRaw = params.captureFormat == CaptureFormat.RAW_PLUS_JPEG
                // The thumbnail next to the shutter button already shows that a photo was saved.
                if (wantedRaw && burstCount == 1 && saved.first().dngPath == null) showBanner("Saved as JPEG only: this camera gave no RAW file")
            } catch (t: Throwable) {
                showBanner("That photo didn't save: ${t.message ?: "unknown error"}")
            } finally {
                _screenFlash.value = false
                _isCapturing.value = false
            }
        }
    }

    private fun needsScreenLight(params: ActiveCameraParameters, lens: LensCapability?): Boolean =
        lens?.supportsFlash == false && params.flashSetting in FlashSetting.choices(lens, params.captureMode) &&
            (params.flashSetting == FlashSetting.ON ||
                params.flashSetting == FlashSetting.AUTO && analysisMetrics.value.avgLuma < DARK_SCENE)

    fun toggleVideoRecording(activity: Activity?) {
        if (isRecordingVideo.value) {
            cameraController.stopVideoRecording()
            return
        }
        if (!cameraController.isBound.value) {
            showBanner("The camera is still starting")
            return
        }
        // MediaStore video output needs the legacy storage permission on Android 8-9.
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P &&
            !container.permissionManager.isGrantedInOs(AppPermission.STORAGE)
        ) {
            requestPermissionContextually(AppPermission.STORAGE, activity)
            return
        }
        val micGranted = container.permissionManager.isGrantedInOs(AppPermission.MICROPHONE)
        if (!micGranted) {
            val rec = permissions.value.records[AppPermission.MICROPHONE]
            if (rec != null && !rec.hasPromptedBefore && !rec.rationaleDismissedByUser) {
                recordAfterMicrophone = true
                requestPermissionContextually(AppPermission.MICROPHONE, activity)
                return
            }
        }
        cameraController.startVideoRecording(withAudio = micGranted) { uri, err ->
            if (err != null) {
                showBanner("That video didn't save: ${err.message}")
            } else if (uri != null) {
                showBanner(if (micGranted) "Video saved to your gallery" else "Video saved without sound (microphone is off)")
            }
        }
    }

    // ── Control Layout Actions ───────────────────────────────────────────────
    fun selectControlPreset(presetId: ControlPresetId) {
        viewModelScope.launch {
            container.controlLayoutRepository.selectPreset(container.deviceKey, presetId)
        }
    }

    fun applyCustomControlPreset(name: String) {
        viewModelScope.launch {
            container.controlLayoutRepository.applyCustomPreset(container.deviceKey, name)
        }
    }

    fun toggleControlEnabled(controlId: ProControlId, enabled: Boolean) {
        viewModelScope.launch {
            container.controlLayoutRepository.toggleControl(container.deviceKey, controlId, enabled)
        }
    }

    fun moveControl(controlId: ProControlId, delta: Int) {
        viewModelScope.launch {
            container.controlLayoutRepository.moveControl(container.deviceKey, controlId, delta)
        }
    }

    fun movePinnedControl(controlId: ProControlId, delta: Int) {
        viewModelScope.launch {
            container.controlLayoutRepository.movePinned(container.deviceKey, controlId, delta)
        }
    }

    fun toggleQuickAccessPin(controlId: ProControlId) {
        viewModelScope.launch {
            container.controlLayoutRepository.togglePinQuickAccess(container.deviceKey, controlId)
        }
    }

    fun setHideAdvancedControls(hide: Boolean) {
        viewModelScope.launch {
            container.controlLayoutRepository.setHideAdvancedControls(container.deviceKey, hide)
        }
    }

    fun saveCustomControlPreset(name: String) {
        viewModelScope.launch {
            container.controlLayoutRepository.saveCustomPreset(container.deviceKey, name)
            showBanner("Saved “$name”")
        }
    }

    fun restoreDefaultControlLayout() {
        viewModelScope.launch {
            container.controlLayoutRepository.restoreDefault(container.deviceKey)
            showBanner("Back to the standard tools")
        }
    }

    // ── Gallery & Non-Destructive Re-Edit Actions ────────────────────────────
    fun togglePhotoFavorite(photo: PhotoEntity) {
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            container.database.photoDao().setFavorite(photo.id, !photo.isFavorite, now)
            if (container.authTokenStore.isAuthenticated) {
                SyncScheduler.enqueuePhotoOperation(awwcamApp, container.database.syncQueueDao(), photo.id, "update")
            }
        }
    }

    fun reprocessPhoto(photoId: String, newRecipe: EditRecipe): Job =
        viewModelScope.launch {
            _isCapturing.value = true
            try {
                val updated = container.capturePipeline.reprocessPhotoNonDestructively(photoId, newRecipe)
                if (updated != null) {
                    showBanner("Edit saved")
                } else {
                    showBanner("This photo has no original to edit from")
                }
            } finally {
                _isCapturing.value = false
            }
        }

    /** The unedited photo at screen size, or null when there is none to edit from. */
    suspend fun loadOriginal(photo: PhotoEntity, maxDim: Int): Bitmap? =
        container.capturePipeline.loadOriginal(photo, maxDim)

    /** What [recipe] would make of [original], without saving anything. */
    suspend fun previewEdit(original: Bitmap, recipe: EditRecipe, takenAt: Long): Bitmap =
        container.capturePipeline.render(original, recipe, takenAt)

    fun exportPhotoToGallery(photoId: String) {
        viewModelScope.launch {
            val ok = container.capturePipeline.exportPhotoToMediaStore(photoId)
            showBanner(if (ok) "Saved to your gallery" else "Couldn't save it to your gallery")
        }
    }

    fun getShareUri(photo: PhotoEntity) =
        runCatching { container.mediaStoreRepository.getShareableUri(File(photo.processedPath)) }.getOrNull()

    fun deletePhoto(photo: PhotoEntity) {
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            if (container.authTokenStore.isAuthenticated && photo.serverId != null) {
                container.database.photoDao().markDeleted(photo.id, SyncStatus.DELETING, now)
                SyncScheduler.enqueuePhotoOperation(awwcamApp, container.database.syncQueueDao(), photo.id, "delete")
            } else {
                withContext(Dispatchers.IO) {
                    container.database.photoDao().hardDelete(photo.id)
                    listOfNotNull(photo.processedPath, photo.originalPath, photo.dngPath, photo.thumbnailPath)
                        .forEach { runCatching { File(it).delete() } }
                    // Also remove the copy auto-exported to Pictures/Awwcam so a
                    // local delete does not leave the photo visible in the system
                    // gallery (and leaking storage).
                    photo.mediaStoreUri?.let { uri ->
                        runCatching { awwcamApp.contentResolver.delete(Uri.parse(uri), null, null) }
                    }
                }
            }
            showBanner("Photo deleted")
        }
    }

    fun createAlbum(name: String) {
        val clean = name.trim()
        if (clean.isEmpty()) return
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            container.database.albumDao().upsert(
                AlbumEntity(
                    id = "alb_${UUID.randomUUID().toString().replace("-", "").take(12)}",
                    name = clean,
                    createdAt = now,
                    updatedAt = now
                )
            )
        }
    }

    fun addPhotoToAlbum(albumId: String, photoId: String) {
        viewModelScope.launch {
            container.database.albumDao().addPhotoToAlbum(
                AlbumPhotoCrossRef(albumId, photoId, System.currentTimeMillis())
            )
            showBanner("Added to album")
        }
    }

    // ── Settings & Optional Account Sync ─────────────────────────────────────
    fun toggleGeotagging(enabled: Boolean, activity: Activity?) {
        if (!enabled) {
            viewModelScope.launch { container.preferencesRepository.setGeotagPhotos(false) }
            return
        }
        if (container.permissionManager.isGrantedInOs(AppPermission.LOCATION)) {
            viewModelScope.launch { container.preferencesRepository.setGeotagPhotos(true) }
        } else {
            requestPermissionContextually(AppPermission.LOCATION, activity)
        }
    }

    fun setStripGpsOnUpload(enabled: Boolean) {
        viewModelScope.launch { container.preferencesRepository.setStripGpsOnUpload(enabled) }
    }

    fun setSaveOriginalCopy(enabled: Boolean) {
        viewModelScope.launch { container.preferencesRepository.setSaveOriginalCopy(enabled) }
    }

    fun setApiBaseUrl(url: String) {
        viewModelScope.launch {
            container.preferencesRepository.setApiBaseUrl(url)
            showBanner("Backup server changed")
        }
    }

    fun refreshCapabilities() {
        viewModelScope.launch {
            val caps = withContext(Dispatchers.Default) {
                container.capabilityInspector.inspect(forceRefresh = true)
            }
            _capabilities.value = caps
            _capabilityReport.value = withContext(Dispatchers.Default) {
                container.capabilityInspector.generateReport(forceRefresh = false)
            }
            showBanner("Checked again")
        }
    }

    fun login(email: String, password: String) {
        viewModelScope.launch {
            _authBusy.value = true
            _authError.value = null
            when (val res = container.apiService.login(email, password)) {
                is ApiResponse.Success -> {
                    container.apiService.registerDeviceCapabilities(_capabilityReport.value)
                    refreshStorageQuota()
                    SyncScheduler.triggerImmediateSync(awwcamApp)
                    showBanner("Signed in as ${res.data.email}")
                }
                is ApiResponse.Error -> _authError.value = res.message
            }
            _authBusy.value = false
        }
    }

    fun register(email: String, password: String, displayName: String) {
        viewModelScope.launch {
            _authBusy.value = true
            _authError.value = null
            when (val res = container.apiService.register(email, password, displayName)) {
                is ApiResponse.Success -> {
                    container.apiService.registerDeviceCapabilities(_capabilityReport.value)
                    refreshStorageQuota()
                    SyncScheduler.triggerImmediateSync(awwcamApp)
                    showBanner("Account created")
                }
                is ApiResponse.Error -> _authError.value = res.message
            }
            _authBusy.value = false
        }
    }

    fun logout() {
        viewModelScope.launch {
            _authBusy.value = true
            container.apiService.logout()
            _quota.value = null
            _authBusy.value = false
            showBanner("Signed out. Your photos are still on this phone.")
        }
    }

    fun triggerSyncNow() {
        viewModelScope.launch {
            if (!container.authTokenStore.isAuthenticated) {
                showBanner("Sign in first to back up your photos")
                return@launch
            }
            photos.value.filter { it.syncStatus == SyncStatus.LOCAL || it.syncStatus == SyncStatus.FAILED }
                .forEach {
                    // Photos already on the server need an update, not a second
                    // upload; "upload" here would create duplicate cloud photos
                    // after a failed edit sync.
                    val operation = if (it.serverId != null) "update" else "upload"
                    SyncScheduler.enqueuePhotoOperation(awwcamApp, container.database.syncQueueDao(), it.id, operation)
                }
            SyncScheduler.triggerImmediateSync(awwcamApp)
            showBanner("Backing up your photos")
        }
    }

    private fun refreshStorageQuota() {
        viewModelScope.launch {
            when (val res = container.apiService.getStorageQuota()) {
                is ApiResponse.Success -> _quota.value = res.data
                is ApiResponse.Error -> Unit
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun readLastLocationSafely(): Location? {
        if (!container.permissionManager.isGrantedInOs(AppPermission.LOCATION)) return null
        val lm = awwcamApp.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = buildList {
            // FUSED_PROVIDER only exists on API 31+. Probing it on older devices
            // throws IllegalArgumentException, so guard it before GPS/NETWORK.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(LocationManager.FUSED_PROVIDER)
            add(LocationManager.GPS_PROVIDER)
            add(LocationManager.NETWORK_PROVIDER)
            add(LocationManager.PASSIVE_PROVIDER)
        }
        // Try providers independently so one unavailable/throwing provider does
        // not prevent the remaining fallbacks from returning a fix.
        return providers.firstNotNullOfOrNull { provider ->
            runCatching { lm.getLastKnownLocation(provider) }.getOrNull()
        }
    }

    private fun showBanner(message: String) {
        _statusBanner.value = message
        viewModelScope.launch {
            delay(2600L)
            if (_statusBanner.value == message) {
                _statusBanner.value = null
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        persistPreferencesJob = null
        orientationSensor.stop()
        cameraController.shutdown()
    }

    private companion object {
        const val PREFERENCE_PERSIST_DEBOUNCE_MS = 180L
        const val SCREEN_LIGHT_SETTLE_MS = 650L
        const val DARK_SCENE = 0.24f
    }
}
