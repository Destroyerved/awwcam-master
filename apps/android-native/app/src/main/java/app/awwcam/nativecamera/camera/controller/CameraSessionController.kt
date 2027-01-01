package app.awwcam.nativecamera.camera.controller

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.TotalCaptureResult
import android.hardware.display.DisplayManager
import android.os.Build
import android.util.Log
import android.util.Rational
import android.view.Display
import android.view.Surface
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.AspectRatio
import androidx.camera.core.Camera
import androidx.camera.core.CameraFilter
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.DisplayOrientedMeteringPointFactory
import androidx.camera.core.ExperimentalLensFacing
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.MirrorMode
import androidx.camera.core.Preview
import androidx.camera.core.UseCaseGroup
import androidx.camera.core.ViewPort
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.FallbackStrategy
import androidx.camera.video.MediaStoreOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.Recording
import androidx.camera.video.VideoCapture
import androidx.camera.video.VideoRecordEvent
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.Observer
import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.computational.DngCaptureSupport
import app.awwcam.nativecamera.imaging.computational.RawCaptureSettings
import app.awwcam.nativecamera.imaging.gl.FilmVideoEffect
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@OptIn(ExperimentalCamera2Interop::class)
class CameraSessionController(private val context: Context) {

    companion object {
        private const val TAG = "CameraSessionController"
        private const val EXPOSURE_SETTLE_TIMEOUT_MS = 1_500L
        private const val LENS_START_TIMEOUT_MS = 3_000L
        private const val CAMERA_CLOSE_TIMEOUT_MS = 2_000L

        /** Outcomes that still leave a complete, playable clip in the gallery. */
        private val SAVED_CLIP_ERRORS = setOf(
            VideoRecordEvent.Finalize.ERROR_NONE,
            VideoRecordEvent.Finalize.ERROR_SOURCE_INACTIVE,
            VideoRecordEvent.Finalize.ERROR_INSUFFICIENT_STORAGE,
            VideoRecordEvent.Finalize.ERROR_FILE_SIZE_LIMIT_REACHED,
            VideoRecordEvent.Finalize.ERROR_DURATION_LIMIT_REACHED
        )
    }

    private val analysisExecutor = Executors.newSingleThreadExecutor()
    private val captureExecutor = Executors.newSingleThreadExecutor()

    private var cameraProvider: ProcessCameraProvider? = null
    private var activeCamera: Camera? = null
    private var previewUseCase: Preview? = null
    private var imageCaptureUseCase: ImageCapture? = null
    private var imageAnalysisUseCase: ImageAnalysis? = null
    private var videoCaptureUseCase: VideoCapture<Recorder>? = null
    private var activeRecording: Recording? = null
    private var lastLifecycleOwner: LifecycleOwner? = null
    private var lastSurfaceProvider: Preview.SurfaceProvider? = null

    // Reusable analysis buffers (analyzer runs on a single-thread executor).
    private val lumaCounts = IntArray(32)
    private val redCounts = IntArray(32)
    private val greenCounts = IntArray(32)
    private val blueCounts = IntArray(32)

    // Last-applied control values so slider/zoom updates only push changed state.
    private var lastControlCamera: Camera? = null
    private var lastZoomRatio: Float? = null
    private var lastTorchOn: Boolean? = null
    private var lastFlashMode: Int? = null
    private var lastEvIndex: Int? = null
    private var lastOptionsCamera: Camera? = null
    private var lastOverrides: CaptureOverrides? = null

    private val bindMutex = Mutex()
    private var fallbackZoom = 1f
    private var boundStreamAspect = ViewfinderGeometry.FULL_STREAM_ASPECT
    private var deviceRotationDegrees = 0
    private val filmVideoEffect = lazy { FilmVideoEffect() }
    private var film: Pair<FilmProfile?, EditRecipe> = null to EditRecipe()

    private fun resetParameterCaches() {
        lastControlCamera = null
        lastZoomRatio = null
        lastTorchOn = null
        lastFlashMode = null
        lastEvIndex = null
        lastOptionsCamera = null
        lastOverrides = null
    }

    private val _isBound = MutableStateFlow(false)
    val isBound: StateFlow<Boolean> = _isBound.asStateFlow()

    private val _isRecording = MutableStateFlow(false)
    val isRecording: StateFlow<Boolean> = _isRecording.asStateFlow()

    private val _recordingDurationMs = MutableStateFlow(0L)
    val recordingDurationMs: StateFlow<Long> = _recordingDurationMs.asStateFlow()

    private val _analysisMetrics = MutableStateFlow(LiveAnalysisMetrics())
    val analysisMetrics: StateFlow<LiveAnalysisMetrics> = _analysisMetrics.asStateFlow()

    private val lastAnalyzedNs = AtomicLong(0L)
    private val liveSensorIso = AtomicInteger(100)
    private val liveSensorExposureNs = AtomicLong(16_666_666L)
    private val lastBoundCaptureFormat = MutableStateFlow(CaptureFormat.JPEG)

    suspend fun bindCamera(
        lifecycleOwner: LifecycleOwner,
        surfaceProvider: Preview.SurfaceProvider,
        lens: LensCapability?,
        params: ActiveCameraParameters
    ): Result<Unit> = withContext(Dispatchers.Main) {
        // One bind at a time: a cancelled bind must not tear down the one replacing it.
        bindMutex.withLock { bindFirstWorkingLens(lifecycleOwner, surfaceProvider, lens, params) }
    }

    private suspend fun bindFirstWorkingLens(
        lifecycleOwner: LifecycleOwner,
        surfaceProvider: Preview.SurfaceProvider,
        lens: LensCapability?,
        params: ActiveCameraParameters
    ): Result<Unit> =
        runCatching {
            val provider = cameraProvider ?: obtainProvider().also { cameraProvider = it }
            // No photos until the new lens runs: they would go to the camera being closed.
            _isBound.value = false
            val plan = LensBindingPlanner.buildPlan(lens, Build.VERSION.SDK_INT)
            var lastError: Throwable? = null
            var bound: BoundCameraSession? = null
            for (attempt in plan.attempts) {
                provider.unbindAll()
                val attemptResult = runCatching {
                    val session = try {
                        bindSessionAttempt(provider, lifecycleOwner, surfaceProvider, params, attempt)
                    } catch (error: IllegalArgumentException) {
                        // A simple camera can't film and measure the light at the same time.
                        // Without the meter, the viewfinder works at least.
                        Log.w(TAG, "No light meter with '${attempt.label}': ${error.message}")
                        provider.unbindAll()
                        bindSessionAttempt(provider, lifecycleOwner, surfaceProvider, params, attempt, withMeter = false)
                    }
                    session.also { if (attempt.physicalCameraId != null) requireStreaming(it) }
                }
                (attemptResult.exceptionOrNull() as? CancellationException)?.let { throw it }
                val session = attemptResult.getOrNull()
                if (session != null) {
                    bound = session
                    when {
                        attempt.physicalCameraId != null -> Log.i(
                            TAG,
                            "Bound physical lens ${lens?.label} via camera ${attempt.cameraId} / physical ${attempt.physicalCameraId}"
                        )
                        lens?.isPhysical == true && attempt.label == LensBindingPlanner.LOGICAL_PARENT -> Log.w(
                            TAG,
                            "Physical binding unavailable for ${lens.label}; bound logical parent camera"
                        )
                        attempt.label == "facing-fallback" -> Log.w(
                            TAG,
                            "Exact lens binding unavailable for ${lens?.label}; bound facing fallback"
                        )
                    }
                    break
                }
                val error = attemptResult.exceptionOrNull()
                lastError = error
                Log.w(TAG, "Camera bind attempt '${attempt.label}' failed: ${error?.message}", error)
            }
            val session = bound ?: throw (lastError ?: IllegalStateException("No camera available"))
            activeCamera = session.camera
            previewUseCase = session.preview
            imageCaptureUseCase = session.imageCapture
            imageAnalysisUseCase = session.imageAnalysis
            videoCaptureUseCase = session.videoCapture
            boundStreamAspect = session.streamAspect
            lastLifecycleOwner = lifecycleOwner
            lastSurfaceProvider = surfaceProvider
            lastBoundCaptureFormat.value = params.captureFormat
            // The parent camera starts on its main lens, so zoom to the one that was asked for.
            fallbackZoom = if (session.physicalLensFailed) parentZoomFor(lens, session.camera) else 1f
            if (session.imageAnalysis == null) _analysisMetrics.value = LiveAnalysisMetrics()
            _isBound.value = true
            resetParameterCaches()
            applyParameters(params, lens)
        }.onFailure {
            if (it is CancellationException) throw it
            Log.e(TAG, "Failed to bind CameraX use cases: ${it.message}", it)
            runCatching { cameraProvider?.unbindAll() }
            activeCamera = null
            previewUseCase = null
            imageCaptureUseCase = null
            imageAnalysisUseCase = null
            videoCaptureUseCase = null
            resetParameterCaches()
            _isBound.value = false
        }

    /**
     * A lens that cannot stream is only reported after binding succeeded, through the
     * camera state. Without this check the viewfinder would stay black and the next,
     * working way to open the lens would never be tried.
     */
    private suspend fun requireStreaming(session: BoundCameraSession) {
        val outcome = CompletableDeferred<CameraState.StateError?>()
        val state = session.camera.cameraInfo.cameraState
        val observer = Observer<CameraState> { current ->
            current.error?.takeIf { it.code == CameraState.ERROR_STREAM_CONFIG }?.let(outcome::complete)
        }
        session.firstFrame.invokeOnCompletion { outcome.complete(null) }
        state.observeForever(observer)
        try {
            val error = withTimeoutOrNull(LENS_START_TIMEOUT_MS) { outcome.await() }
            if (error != null) throw IllegalStateException("Lens cannot stream", error.cause)
        } finally {
            state.removeObserver(observer)
        }
    }

    private fun parentZoomFor(lens: LensCapability?, parent: Camera): Float {
        val info = Camera2CameraInfo.from(parent.cameraInfo)
        return CaptureMath.parentZoom(
            lensEquivalentMm = lens?.equivalentFocalLengthMm,
            parentEquivalentMm = CameraCapabilityMapper.computeEquivalent35mmFocalLength(
                info.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull(),
                info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)?.width
            )
        )
    }

    /**
     * Follows how the phone is held. The screen is locked to portrait, so without
     * this every photo and video taken sideways would be saved sideways too.
     */
    fun setDeviceRotation(degrees: Int) {
        deviceRotationDegrees = degrees
        val rotation = CaptureMath.surfaceRotationFor(degrees)
        imageCaptureUseCase?.targetRotation = rotation
        // A running clip keeps the orientation it started with.
        if (activeRecording == null) videoCaptureUseCase?.targetRotation = rotation
    }

    /** The film look that recorded video gets. Photos are graded after capture instead. */
    fun setFilm(profile: FilmProfile?, recipe: EditRecipe) {
        film = profile to recipe
        if (filmVideoEffect.isInitialized()) filmVideoEffect.value.setFilm(profile, recipe)
    }

    private data class BoundCameraSession(
        val camera: Camera,
        val preview: Preview,
        val imageCapture: ImageCapture?,
        val imageAnalysis: ImageAnalysis?,
        val videoCapture: VideoCapture<Recorder>?,
        val firstFrame: CompletableDeferred<Unit>,
        val streamAspect: Float,
        val physicalLensFailed: Boolean
    )

    private fun bindSessionAttempt(
        provider: ProcessCameraProvider,
        lifecycleOwner: LifecycleOwner,
        surfaceProvider: Preview.SurfaceProvider,
        params: ActiveCameraParameters,
        attempt: LensBindingAttempt,
        withMeter: Boolean = true
    ): BoundCameraSession {
        val selector = buildCameraSelector(attempt)
        val isVideo = params.captureMode == CaptureMode.VIDEO
        val targetRotation = CaptureMath.surfaceRotationFor(deviceRotationDegrees)
        val pictureAspect = ViewfinderGeometry.screenAspect(params.activeAspectRatio, deviceRotationDegrees)
        val streamAspect = ViewfinderGeometry.streamAspect(isVideo, pictureAspect)
        val wideStream = streamAspect == ViewfinderGeometry.WIDE_STREAM_ASPECT

        // The viewfinder shows the whole picture that will be saved, so its stream
        // must have the same shape as the photo or video stream.
        val previewBuilder = Preview.Builder()
            .setResolutionSelector(
                ResolutionSelector.Builder()
                    .setAspectRatioStrategy(
                        if (wideStream) AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY
                        else AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY
                    )
                    .build()
            )
        val previewExt = Camera2Interop.Extender(previewBuilder)
        val firstFrame = CompletableDeferred<Unit>()
        attachCaptureTelemetry(previewExt, firstFrame)

        val captureBuilder = ImageCapture.Builder()
            .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
            .setFlashMode(mapFlashMode(params.flashSetting))
            .setTargetRotation(targetRotation)
        val captureExt = Camera2Interop.Extender(captureBuilder)
        attachCaptureTelemetry(captureExt)

        val analysisBuilder = ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
        val analysisExt = Camera2Interop.Extender(analysisBuilder)

        val physicalId = attempt.physicalCameraId
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && !physicalId.isNullOrBlank()) {
            previewExt.setPhysicalCameraId(physicalId)
            captureExt.setPhysicalCameraId(physicalId)
            analysisExt.setPhysicalCameraId(physicalId)
        }

        val analysis = analysisBuilder.build().also { useCase ->
            useCase.setAnalyzer(analysisExecutor) { image ->
                analyzeFrame(image)
            }
        }
        val videoCapture = if (isVideo) {
            val recorder = Recorder.Builder()
                .setQualitySelector(
                    QualitySelector.from(
                        Quality.FHD,
                        FallbackStrategy.lowerQualityOrHigherThan(Quality.FHD)
                    )
                )
                .setAspectRatio(if (wideStream) AspectRatio.RATIO_16_9 else AspectRatio.RATIO_4_3)
                .build()
            VideoCapture.Builder(recorder)
                .setTargetRotation(targetRotation)
                .setMirrorMode(
                    if (params.mirrorFrontCamera) MirrorMode.MIRROR_MODE_ON_FRONT_ONLY else MirrorMode.MIRROR_MODE_OFF
                )
                .build()
        } else {
            null
        }
        val preview = previewBuilder.build().apply {
            setSurfaceProvider(surfaceProvider)
        }
        val imageCapture = captureBuilder.build()

        val camera = if (videoCapture != null) {
            filmVideoEffect.value.setFilm(film.first, film.second)
            provider.bindToLifecycle(
                lifecycleOwner,
                selector,
                UseCaseGroup.Builder()
                    .addUseCase(preview)
                    .addUseCase(videoCapture)
                    .apply { if (withMeter) addUseCase(analysis) }
                    .addEffect(filmVideoEffect.value)
                    // Cuts the clip to the chosen format. Photos are cut after capture.
                    .setViewPort(
                        ViewPort.Builder(
                            Rational((pictureAspect * 1_000).roundToInt(), 1_000),
                            Surface.ROTATION_0
                        ).build()
                    )
                    .build()
            )
        } else {
            val useCases = listOfNotNull(preview, imageCapture, analysis.takeIf { withMeter })
            provider.bindToLifecycle(lifecycleOwner, selector, *useCases.toTypedArray())
        }

        return BoundCameraSession(
            camera = camera,
            preview = preview,
            imageCapture = imageCapture.takeIf { videoCapture == null },
            imageAnalysis = analysis.takeIf { withMeter },
            videoCapture = videoCapture,
            firstFrame = firstFrame,
            streamAspect = streamAspect,
            physicalLensFailed = attempt.label == LensBindingPlanner.LOGICAL_PARENT
        )
    }

    private fun attachCaptureTelemetry(
        extender: Camera2Interop.Extender<*>,
        firstFrame: CompletableDeferred<Unit>? = null
    ) {
        extender.setSessionCaptureCallback(object : CameraCaptureSession.CaptureCallback() {
            override fun onCaptureCompleted(
                session: CameraCaptureSession,
                request: CaptureRequest,
                result: TotalCaptureResult
            ) {
                firstFrame?.complete(Unit)
                result.get(android.hardware.camera2.CaptureResult.SENSOR_SENSITIVITY)?.let {
                    liveSensorIso.set(it)
                }
                result.get(android.hardware.camera2.CaptureResult.SENSOR_EXPOSURE_TIME)?.let {
                    liveSensorExposureNs.set(it)
                }
            }
        })
    }

    fun applyParameters(params: ActiveCameraParameters, lens: LensCapability?) {
        val camera = activeCamera ?: return
        val control = camera.cameraControl
        val info = camera.cameraInfo
        val sameCamera = camera === lastControlCamera

        // Zoom & Torch
        val zoomBounds = info.zoomState.value
        val minZ = zoomBounds?.minZoomRatio ?: 1f
        val maxZ = zoomBounds?.maxZoomRatio ?: 1f
        val zoomTarget = (params.zoomRatio * fallbackZoom).coerceIn(minZ, maxZ)
        if (!sameCamera || zoomTarget != lastZoomRatio) {
            runCatching { control.setZoomRatio(zoomTarget) }
            lastZoomRatio = zoomTarget
        }
        val torchOn = params.flashSetting == FlashSetting.TORCH
        if (!sameCamera || torchOn != lastTorchOn) {
            runCatching { control.enableTorch(torchOn) }
            lastTorchOn = torchOn
        }
        val flashMode = mapFlashMode(params.flashSetting)
        if (!sameCamera || flashMode != lastFlashMode) {
            imageCaptureUseCase?.flashMode = flashMode
            lastFlashMode = flashMode
        }

        // EV compensation (only when not in full manual AE)
        if (!CaptureOverrides.isManualExposure(params, lens)) {
            val evRange = info.exposureState.exposureCompensationRange
            if (evRange.lower < evRange.upper) {
                val evTarget = params.evIndex.coerceIn(evRange.lower, evRange.upper)
                if (!sameCamera || evTarget != lastEvIndex) {
                    runCatching { control.setExposureCompensationIndex(evTarget) }
                    lastEvIndex = evTarget
                }
            }
        }

        // Skip the binder round-trip when nothing changed (e.g. zoom-only updates).
        val overrides = CaptureOverrides.from(params, lens)
        if (camera !== lastOptionsCamera || overrides != lastOverrides) {
            val options = CaptureRequestOptions.Builder()
            overrides.writeTo(object : CaptureRequestSink {
                override fun <T : Any> set(key: CaptureRequest.Key<T>, value: T) {
                    options.setCaptureRequestOption(key, value)
                }
            })
            runCatching {
                Camera2CameraControl.from(control).setCaptureRequestOptions(options.build())
            }.onSuccess {
                lastOptionsCamera = camera
                lastOverrides = overrides
            }
        }
        lastControlCamera = camera
    }

    fun triggerTapToFocus(
        xNorm: Float,
        yNorm: Float,
        viewWidth: Float,
        viewHeight: Float,
        lockAe: Boolean = false
    ) {
        val camera = activeCamera ?: return
        val (x, y) = ViewfinderGeometry.toStreamPoint(
            x = xNorm.coerceIn(0f, 1f),
            y = yNorm.coerceIn(0f, 1f),
            viewAspect = viewWidth.coerceAtLeast(1f) / viewHeight.coerceAtLeast(1f),
            streamAspect = boundStreamAspect
        )
        // Display-oriented: the sensor is mounted sideways and the selfie preview is
        // mirrored, so screen coordinates must be converted before they reach it.
        val display = context.getSystemService(DisplayManager::class.java)
            ?.getDisplay(Display.DEFAULT_DISPLAY) ?: return
        val point = DisplayOrientedMeteringPointFactory(display, camera.cameraInfo, 1f, 1f)
            .createPoint(x, y)
        val flags = FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE or FocusMeteringAction.FLAG_AWB
        val actionBuilder = FocusMeteringAction.Builder(point, flags)
        if (lockAe) {
            actionBuilder.disableAutoCancel()
        } else {
            actionBuilder.setAutoCancelDuration(4, TimeUnit.SECONDS)
        }
        runCatching { camera.cameraControl.startFocusAndMetering(actionBuilder.build()) }
    }

    /** Unbinds CameraX and waits until the camera is closed, so RAW capture can open it. */
    private suspend fun releaseCameraForRaw() {
        val state = activeCamera?.cameraInfo?.cameraState
        cameraProvider?.unbindAll()
        if (state == null) return
        val closed = CompletableDeferred<Unit>()
        val observer = Observer<CameraState> { if (it.type == CameraState.Type.CLOSED) closed.complete(Unit) }
        state.observeForever(observer)
        try {
            withTimeoutOrNull(CAMERA_CLOSE_TIMEOUT_MS) { closed.await() }
        } finally {
            state.removeObserver(observer)
        }
    }

    suspend fun capturePhotoSet(
        params: ActiveCameraParameters,
        lens: LensCapability?,
        rotationDegrees: Int,
        burstCount: Int = 1,
        location: android.location.Location? = null
    ): CapturedFrameSet {
        var imageCapture = imageCaptureUseCase ?: error("ImageCapture not bound")
        val telemetry = buildTelemetry(params, lens, rotationDegrees, location)

        // HDR exposure bracketing: dark, normal, bright
        val isNight = params.captureMode == CaptureMode.NIGHT
        val isBurst = burstCount > 1 && !isNight
        if (params.hdrEnabled && !isNight && !isBurst) {
            val exposure = activeCamera?.cameraInfo?.exposureState
            val evRange = exposure?.exposureCompensationRange
            val canStepEv = evRange != null && evRange.lower < evRange.upper &&
                !CaptureOverrides.isManualExposure(params, lens)
            val frames = mutableListOf<Bitmap>()
            val evSteps = if (canStepEv) {
                CaptureMath.bracketIndices(
                    currentIndex = params.evIndex,
                    range = IntRangeBounds(evRange!!.lower, evRange.upper),
                    stepEv = exposure.exposureCompensationStep.toFloat()
                )
            } else {
                listOf(0, 0, 0)
            }
            try {
                for (ev in evSteps) {
                    if (canStepEv) {
                        applyExposureStep(ev)
                    }
                    frames.add(takeSingleBitmap(imageCapture))
                }
            } catch (t: Throwable) {
                frames.forEach { if (!it.isRecycled) it.recycle() }
                throw t
            } finally {
                // Always restore the user's exposure even if a bracketed frame
                // failed, otherwise the preview stays stuck at -2/+2 EV.
                if (canStepEv) {
                    runCatching { activeCamera?.cameraControl?.setExposureCompensationIndex(params.evIndex) }
                }
            }
            return CapturedFrameSet(
                frames = frames,
                telemetry = telemetry,
                isHdrBracket = true
            )
        }

        // A burst gives photos of their own; night and low light join theirs into one.
        val isJoined = isNight || (params.nightMultiFrameEnabled && !isBurst)
        val targetCount = when {
            isBurst -> burstCount.coerceAtMost(5)
            isJoined -> 4
            else -> 1
        }

        // Handle Camera2 RAW_SENSOR + DngCreator output when hardware supports RAW_SENSOR
        if (targetCount == 1 &&
            params.captureFormat == CaptureFormat.RAW_PLUS_JPEG &&
            lens?.supportsRawSensor == true &&
            lens.rawSizes.isNotEmpty() &&
            lens.jpegSizes.isNotEmpty()
        ) {
            val dngTemp = File(context.cacheDir, "raw_${System.currentTimeMillis()}.dng")
            withContext(Dispatchers.Main) { releaseCameraForRaw() }
            val rawResult = try {
                val rawTarget = LensBindingPlanner.primaryCaptureTarget(lens, Build.VERSION.SDK_INT)
                DngCaptureSupport.captureRawWithCamera2(
                    context = context,
                    cameraId = rawTarget.cameraId ?: lens.logicalCameraId,
                    physicalCameraId = rawTarget.physicalCameraId,
                    rawSize = lens.rawSizes.first(),
                    jpegSize = lens.jpegSizes.first(),
                    deviceRotationDegrees = rotationDegrees,
                    settings = RawCaptureSettings(
                        overrides = CaptureOverrides.from(params, lens),
                        evIndex = params.evIndex,
                        zoomRatio = params.zoomRatio
                    ),
                    outputDngFile = dngTemp
                )
            } finally {
                // RAW capture requires tearing down CameraX. Always restore the
                // camera session, even when Camera2 throws, otherwise the user is
                // left with a black preview after a failed DNG shot.
                val lo = lastLifecycleOwner
                val sp = lastSurfaceProvider
                if (lo != null && sp != null) {
                    bindCamera(lo, sp, lens, params).onFailure {
                        Log.e(TAG, "Failed to re-bind CameraX after RAW capture", it)
                    }
                }
            }
            val reboundCapture = imageCaptureUseCase
            val dngFile = rawResult.dngFile
            if (dngFile == null) {
                // DNG creation failed; never leave a partial temp file behind.
                dngTemp.delete()
            }
            val bmp = rawResult.companionBitmap ?: reboundCapture?.let {
                try {
                    takeSingleBitmap(it)
                } catch (t: Throwable) {
                    dngTemp.delete()
                    throw t
                }
            }
            if (bmp != null) {
                return CapturedFrameSet(
                    frames = listOf(bmp),
                    dngTempFile = dngFile,
                    telemetry = telemetry
                )
            }
            if (reboundCapture == null) {
                dngTemp.delete()
                error("Camera session unavailable after RAW capture")
            }
            imageCapture = reboundCapture
        }

        val captured = mutableListOf<Bitmap>()
        try {
            repeat(targetCount) {
                captured.add(takeSingleBitmap(imageCapture))
            }
        } catch (t: Throwable) {
            captured.forEach { if (!it.isRecycled) it.recycle() }
            throw t
        }

        return CapturedFrameSet(
            frames = captured,
            telemetry = telemetry,
            isNightBurst = isJoined,
            isBurst = isBurst
        )
    }

    /**
     * Changes the exposure and waits until the sensor has actually reached it;
     * a photo requested straight away would still use the previous exposure.
     */
    private suspend fun applyExposureStep(index: Int) {
        val pending = activeCamera?.cameraControl?.setExposureCompensationIndex(index) ?: return
        withTimeoutOrNull(EXPOSURE_SETTLE_TIMEOUT_MS) {
            suspendCancellableCoroutine { cont ->
                pending.addListener({ if (cont.isActive) cont.resume(Unit) }, Runnable::run)
            }
        }
    }

    @SuppressLint("MissingPermission")
    fun startVideoRecording(
        withAudio: Boolean,
        onFinished: (android.net.Uri?, Throwable?) -> Unit
    ) {
        val videoCapture = videoCaptureUseCase ?: return
        if (activeRecording != null) return
        // The button answers at once, although the first frame can take a moment.
        _recordingDurationMs.value = 0L
        _isRecording.value = true

        val name = "AWWCAM_VID_${SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())}.mp4"
        val values = android.content.ContentValues().apply {
            put(android.provider.MediaStore.Video.Media.DISPLAY_NAME, name)
            put(android.provider.MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(android.provider.MediaStore.Video.Media.RELATIVE_PATH, "Movies/Awwcam")
            }
        }
        val outputOptions = MediaStoreOutputOptions.Builder(
            context.contentResolver,
            android.provider.MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        ).setContentValues(values).build()

        val started = runCatching {
            var pending = videoCapture.output.prepareRecording(context, outputOptions)
            if (withAudio) pending = pending.withAudioEnabled()
            pending.start(ContextCompat.getMainExecutor(context)) { event -> onRecordEvent(event, onFinished) }
        }
        activeRecording = started.getOrNull()
        started.onFailure {
            _isRecording.value = false
            onFinished(null, it)
        }
    }

    private fun onRecordEvent(event: VideoRecordEvent, onFinished: (android.net.Uri?, Throwable?) -> Unit) {
        when (event) {
            is VideoRecordEvent.Status -> {
                _recordingDurationMs.value = event.recordingStats.recordedDurationNanos / 1_000_000L
            }
            is VideoRecordEvent.Finalize -> {
                _isRecording.value = false
                _recordingDurationMs.value = 0L
                activeRecording = null
                // Pick up any turn of the phone that was ignored while recording.
                setDeviceRotation(deviceRotationDegrees)
                val error = when (event.error) {
                    in SAVED_CLIP_ERRORS -> null
                    VideoRecordEvent.Finalize.ERROR_NO_VALID_DATA -> IllegalStateException("it was too short")
                    else -> event.cause ?: IllegalStateException("recording error ${event.error}")
                }
                onFinished(event.outputResults.outputUri.takeIf { error == null }, error)
            }
        }
    }

    fun stopVideoRecording() {
        // Cleared by the Finalize event, once the file is complete.
        activeRecording?.stop()
    }

    fun unbindCamera() {
        runCatching { stopVideoRecording() }
        runCatching { cameraProvider?.unbindAll() }
        activeCamera = null
        previewUseCase = null
        imageCaptureUseCase = null
        imageAnalysisUseCase = null
        videoCaptureUseCase = null
        resetParameterCaches()
        _isBound.value = false
    }

    fun shutdown() {
        unbindCamera()
        if (filmVideoEffect.isInitialized()) filmVideoEffect.value.release()
        analysisExecutor.shutdown()
        captureExecutor.shutdown()
    }

    private suspend fun takeSingleBitmap(imageCapture: ImageCapture): Bitmap =
        suspendCancellableCoroutine { cont: CancellableContinuation<Bitmap> ->
            imageCapture.takePicture(
                captureExecutor,
                object : ImageCapture.OnImageCapturedCallback() {
                    override fun onCaptureSuccess(image: ImageProxy) {
                        val result = runCatching {
                            try {
                                imageProxyToRotatedBitmap(image)
                            } finally {
                                image.close()
                            }
                        }
                        result.fold(
                            onSuccess = { bmp -> if (cont.isActive) cont.resume(bmp) },
                            onFailure = { error -> if (cont.isActive) cont.resumeWithException(error) }
                        )
                    }

                    override fun onError(exception: ImageCaptureException) {
                        if (cont.isActive) cont.resumeWithException(exception)
                    }
                }
            )
        }

    private fun imageProxyToRotatedBitmap(image: ImageProxy): Bitmap {
        val rawBitmap = if (image.format == ImageFormat.JPEG) {
            val buffer = image.planes[0].buffer
            val bytes = ByteArray(buffer.remaining())
            buffer.get(bytes)
            // A truncated/corrupt JPEG returns null; fail loudly instead of
            // crashing later with an NPE inside createBitmap.
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                ?: error("Failed to decode captured JPEG frame")
        } else {
            image.toBitmap()
        }
        val rotation = image.imageInfo.rotationDegrees
        if (rotation == 0) return rawBitmap
        val matrix = Matrix().apply { postRotate(rotation.toFloat()) }
        val rotated = Bitmap.createBitmap(rawBitmap, 0, 0, rawBitmap.width, rawBitmap.height, matrix, true)
        if (rotated !== rawBitmap) rawBitmap.recycle()
        return rotated
    }

    private fun analyzeFrame(image: ImageProxy) {
        try {
            val nowNs = System.nanoTime()
            if (nowNs - lastAnalyzedNs.get() < 75_000_000L) {
                return // Throttle ~13 fps to stay ultra-lightweight
            }
            lastAnalyzedNs.set(nowNs)

            val yPlane = image.planes.getOrNull(0) ?: return
            val uPlane = image.planes.getOrNull(1)
            val vPlane = image.planes.getOrNull(2)
            val width = image.width
            val height = image.height
            val yBuf = yPlane.buffer
            val yStride = yPlane.rowStride

            lumaCounts.fill(0)
            redCounts.fill(0)
            greenCounts.fill(0)
            blueCounts.fill(0)

            var samples = 0
            var hiClip = 0
            var loClip = 0
            var lumaSum = 0.0
            var edgeEnergySum = 0.0

            val step = max(4, min(width, height) / 48)
            val uBuf = uPlane?.buffer
            val vBuf = vPlane?.buffer
            val uRowStride = uPlane?.rowStride ?: 0
            val uPixStride = uPlane?.pixelStride ?: 1
            val vRowStride = vPlane?.rowStride ?: 0
            val vPixStride = vPlane?.pixelStride ?: 1

            for (y in step until (height - step) step step) {
                for (x in step until (width - step) step step) {
                    val yVal = yBuf.get(y * yStride + x).toInt() and 0xFF
                    lumaSum += yVal / 255.0
                    if (yVal >= 248) hiClip++
                    if (yVal <= 7) loClip++

                    val bin = (yVal * 31) / 255
                    lumaCounts[bin]++

                    // Quick 4-neighbor gradient for focus peaking score
                    val gx = abs((yBuf.get(y * yStride + (x + 1)).toInt() and 0xFF) -
                        (yBuf.get(y * yStride + (x - 1)).toInt() and 0xFF))
                    val gy = abs((yBuf.get((y + 1) * yStride + x).toInt() and 0xFF) -
                        (yBuf.get((y - 1) * yStride + x).toInt() and 0xFF))
                    edgeEnergySum += (gx + gy) / 510.0

                    if (uBuf != null && vBuf != null) {
                        val uvIdxU = (y / 2) * uRowStride + (x / 2) * uPixStride
                        val uvIdxV = (y / 2) * vRowStride + (x / 2) * vPixStride
                        if (uvIdxU < uBuf.limit() && uvIdxV < vBuf.limit()) {
                            val u = (uBuf.get(uvIdxU).toInt() and 0xFF) - 128
                            val v = (vBuf.get(uvIdxV).toInt() and 0xFF) - 128
                            val r = (yVal + 1.402f * v).toInt().coerceIn(0, 255)
                            val g = (yVal - 0.344136f * u - 0.714136f * v).toInt().coerceIn(0, 255)
                            val b = (yVal + 1.772f * u).toInt().coerceIn(0, 255)
                            redCounts[(r * 31) / 255]++
                            greenCounts[(g * 31) / 255]++
                            blueCounts[(b * 31) / 255]++
                        }
                    }
                    samples++
                }
            }

            if (samples > 0) {
                val maxL = lumaCounts.maxOrNull()?.coerceAtLeast(1) ?: 1
                val maxR = redCounts.maxOrNull()?.coerceAtLeast(1) ?: 1
                val maxG = greenCounts.maxOrNull()?.coerceAtLeast(1) ?: 1
                val maxB = blueCounts.maxOrNull()?.coerceAtLeast(1) ?: 1
                _analysisMetrics.value = LiveAnalysisMetrics(
                    lumaBins = lumaCounts.map { it.toFloat() / maxL },
                    redBins = redCounts.map { it.toFloat() / maxR },
                    greenBins = greenCounts.map { it.toFloat() / maxG },
                    blueBins = blueCounts.map { it.toFloat() / maxB },
                    focusPeakingScore = (edgeEnergySum / samples * 4.5).toFloat().coerceIn(0f, 1f),
                    highlightClippingPercent = (hiClip * 100f) / samples,
                    shadowClippingPercent = (loClip * 100f) / samples,
                    avgLuma = (lumaSum / samples).toFloat().coerceIn(0f, 1f)
                )
            }
        } catch (_: Throwable) {
            // Keep analysis failure non-fatal
        } finally {
            image.close()
        }
    }

    private fun buildTelemetry(
        params: ActiveCameraParameters,
        lens: LensCapability?,
        rotationDegrees: Int,
        location: android.location.Location?
    ): CapturedSensorTelemetry {
        val iso = params.manualIso ?: liveSensorIso.get().takeIf { it > 0 }
        val expNs = params.manualExposureTimeNs ?: liveSensorExposureNs.get().takeIf { it > 0L }
        val evBias = if (params.manualIso == null && lens != null) {
            params.evIndex * lens.evCompensationStep
        } else {
            null
        }
        return CapturedSensorTelemetry(
            make = Build.MANUFACTURER,
            model = Build.MODEL,
            lensLabel = lens?.label ?: "Main Camera",
            focalLengthMm = lens?.focalLengthMm,
            apertureFNumber = lens?.apertureFNumber,
            iso = iso,
            exposureTimeNs = expNs,
            exposureBiasEv = evBias,
            whiteBalanceLabel = if (params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN) {
                "${params.manualKelvin}K"
            } else {
                params.wbPreset.label
            },
            flashFired = params.flashSetting == FlashSetting.ON || params.flashSetting == FlashSetting.TORCH,
            isFrontFacing = lens?.facing == LensFacing.FRONT,
            rotationDegrees = rotationDegrees,
            location = location
        )
    }

    @OptIn(ExperimentalLensFacing::class)
    private fun buildCameraSelector(attempt: LensBindingAttempt): CameraSelector {
        val selectorBuilder = CameraSelector.Builder()
        val selectorFacing = when (attempt.facing) {
            LensFacing.FRONT -> CameraSelector.LENS_FACING_FRONT
            LensFacing.BACK -> CameraSelector.LENS_FACING_BACK
            LensFacing.EXTERNAL -> CameraSelector.LENS_FACING_EXTERNAL
        }
        selectorBuilder.requireLensFacing(selectorFacing)
        val targetCameraId = attempt.cameraId
        if (!targetCameraId.isNullOrBlank()) {
            selectorBuilder.addCameraFilter(CameraFilter { infos: List<CameraInfo> ->
                infos.filter { info ->
                    runCatching {
                        Camera2CameraInfo.from(info).cameraId == targetCameraId
                    }.getOrDefault(false)
                }
            })
        }
        return selectorBuilder.build()
    }

    private fun mapFlashMode(flash: FlashSetting): Int = when (flash) {
        FlashSetting.OFF, FlashSetting.TORCH -> ImageCapture.FLASH_MODE_OFF
        FlashSetting.AUTO -> ImageCapture.FLASH_MODE_AUTO
        FlashSetting.ON -> ImageCapture.FLASH_MODE_ON
    }

    private suspend fun obtainProvider(): ProcessCameraProvider =
        suspendCancellableCoroutine { cont ->
            val future = ProcessCameraProvider.getInstance(context)
            future.addListener({
                runCatching { future.get() }
                    .onSuccess { if (cont.isActive) cont.resume(it) }
                    .onFailure { if (cont.isActive) cont.resumeWithException(it) }
            }, ContextCompat.getMainExecutor(context))
        }
}
