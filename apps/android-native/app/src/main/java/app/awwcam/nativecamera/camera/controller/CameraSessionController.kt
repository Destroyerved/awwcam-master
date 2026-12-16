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
import android.hardware.camera2.params.RggbChannelVector
import android.os.Build
import android.util.Log
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraFilter
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalLensFacing
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.MeteringPointFactory
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceOrientedMeteringPointFactory
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.MediaStoreOutputOptions
import androidx.camera.video.Quality
import androidx.camera.video.QualitySelector
import androidx.camera.video.Recorder
import androidx.camera.video.Recording
import androidx.camera.video.VideoCapture
import androidx.camera.video.VideoRecordEvent
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.imaging.computational.DngCaptureSupport
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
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
import kotlin.math.pow

@OptIn(ExperimentalCamera2Interop::class)
class CameraSessionController(private val context: Context) {

    companion object {
        private const val TAG = "CameraSessionController"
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
        runCatching {
            val provider = cameraProvider ?: obtainProvider().also { cameraProvider = it }
            val plan = LensBindingPlanner.buildPlan(lens, Build.VERSION.SDK_INT)
            var lastError: Throwable? = null
            var bound: BoundCameraSession? = null
            for (attempt in plan.attempts) {
                provider.unbindAll()
                val attemptResult = runCatching {
                    bindSessionAttempt(provider, lifecycleOwner, surfaceProvider, params, attempt)
                }
                val session = attemptResult.getOrNull()
                if (session != null) {
                    bound = session
                    when {
                        attempt.physicalCameraId != null -> Log.i(
                            TAG,
                            "Bound physical lens ${lens?.label} via camera ${attempt.cameraId} / physical ${attempt.physicalCameraId}"
                        )
                        lens?.isPhysical == true && attempt.label == "logical-parent" -> Log.w(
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
            lastLifecycleOwner = lifecycleOwner
            lastSurfaceProvider = surfaceProvider
            lastBoundCaptureFormat.value = params.captureFormat
            _isBound.value = true
            applyParameters(params, lens)
        }.onFailure {
            Log.e(TAG, "Failed to bind CameraX use cases: ${it.message}", it)
            runCatching { cameraProvider?.unbindAll() }
            activeCamera = null
            previewUseCase = null
            imageCaptureUseCase = null
            imageAnalysisUseCase = null
            videoCaptureUseCase = null
            _isBound.value = false
        }
    }

    private data class BoundCameraSession(
        val camera: Camera,
        val preview: Preview,
        val imageCapture: ImageCapture?,
        val imageAnalysis: ImageAnalysis,
        val videoCapture: VideoCapture<Recorder>
    )

    private fun bindSessionAttempt(
        provider: ProcessCameraProvider,
        lifecycleOwner: LifecycleOwner,
        surfaceProvider: Preview.SurfaceProvider,
        params: ActiveCameraParameters,
        attempt: LensBindingAttempt
    ): BoundCameraSession {
        val selector = buildCameraSelector(attempt)

        val previewBuilder = Preview.Builder()
        val previewExt = Camera2Interop.Extender(previewBuilder)
        attachCaptureTelemetry(previewExt)

        val captureBuilder = ImageCapture.Builder()
            .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
            .setFlashMode(mapFlashMode(params.flashSetting))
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
        val recorder = Recorder.Builder()
            .setQualitySelector(QualitySelector.from(Quality.FHD))
            .build()
        val videoCapture = VideoCapture.withOutput(recorder)
        val preview = previewBuilder.build().apply {
            setSurfaceProvider(surfaceProvider)
        }
        val imageCapture = captureBuilder.build()

        val camera = if (params.captureMode == CaptureMode.VIDEO) {
            provider.bindToLifecycle(lifecycleOwner, selector, preview, videoCapture, analysis)
        } else {
            provider.bindToLifecycle(lifecycleOwner, selector, preview, imageCapture, analysis)
        }

        return BoundCameraSession(
            camera = camera,
            preview = preview,
            imageCapture = imageCapture.takeIf { params.captureMode != CaptureMode.VIDEO },
            imageAnalysis = analysis,
            videoCapture = videoCapture
        )
    }

    private fun attachCaptureTelemetry(extender: Camera2Interop.Extender<*>) {
        extender.setSessionCaptureCallback(object : CameraCaptureSession.CaptureCallback() {
            override fun onCaptureCompleted(
                session: CameraCaptureSession,
                request: CaptureRequest,
                result: TotalCaptureResult
            ) {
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

        // Zoom & Torch
        val zoomBounds = info.zoomState.value
        val minZ = zoomBounds?.minZoomRatio ?: 1f
        val maxZ = zoomBounds?.maxZoomRatio ?: 1f
        runCatching { control.setZoomRatio(params.zoomRatio.coerceIn(minZ, maxZ)) }
        runCatching { control.enableTorch(params.flashSetting == FlashSetting.TORCH) }
        imageCaptureUseCase?.flashMode = mapFlashMode(params.flashSetting)

        // EV compensation (only when not in full manual AE)
        val isManualAe = lens?.supportsManualExposure == true &&
            params.manualIso != null &&
            params.manualExposureTimeNs != null
        if (!isManualAe) {
            val evRange = info.exposureState.exposureCompensationRange
            if (evRange.lower < evRange.upper) {
                runCatching {
                    control.setExposureCompensationIndex(params.evIndex.coerceIn(evRange.lower, evRange.upper))
                }
            }
        }

        // Camera2Interop overrides — strictly capability-gated!
        val camera2Control = Camera2CameraControl.from(control)
        val reqBuilder = CaptureRequestOptions.Builder()

        if (isManualAe) {
            val isoRange = lens!!.isoRange
            val expRange = lens.exposureTimeNsRange
            if (isoRange != null && expRange != null) {
                val safeIso = params.manualIso!!.coerceIn(isoRange.min, isoRange.max)
                val safeExp = params.manualExposureTimeNs!!.coerceIn(expRange.min, expRange.max)
                reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_OFF)
                reqBuilder.setCaptureRequestOption(CaptureRequest.SENSOR_SENSITIVITY, safeIso)
                reqBuilder.setCaptureRequestOption(CaptureRequest.SENSOR_EXPOSURE_TIME, safeExp)
            }
        } else {
            reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, CaptureRequest.CONTROL_AE_MODE_ON)
            reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AE_LOCK, params.aeLocked)
        }

        // Focus mode / manual focus distance
        val isManualAf = lens?.supportsManualFocus == true &&
            params.focusMode == FocusModeSetting.MANUAL &&
            params.manualFocusDiopters != null
        if (isManualAf) {
            val maxDiopters = lens!!.minFocusDistanceDiopters ?: 10f
            val safeDiopters = params.manualFocusDiopters!!.coerceIn(0f, maxDiopters)
            reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_OFF)
            reqBuilder.setCaptureRequestOption(CaptureRequest.LENS_FOCUS_DISTANCE, safeDiopters)
        } else {
            val afMode = when (params.focusMode) {
                FocusModeSetting.AUTO -> CaptureRequest.CONTROL_AF_MODE_AUTO
                else -> CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE
            }
            if (lens == null || lens.supportedAfModes.contains(afMode)) {
                reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, afMode)
            }
        }

        // White balance preset / Kelvin
        if (params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN && lens?.supportsKelvinWhiteBalance == true) {
            reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_MODE, CaptureRequest.CONTROL_AWB_MODE_OFF)
            reqBuilder.setCaptureRequestOption(
                CaptureRequest.COLOR_CORRECTION_MODE,
                CaptureRequest.COLOR_CORRECTION_MODE_TRANSFORM_MATRIX
            )
            reqBuilder.setCaptureRequestOption(
                CaptureRequest.COLOR_CORRECTION_GAINS,
                kelvinToRggbGains(params.manualKelvin, params.manualTint)
            )
        } else {
            val mode = params.wbPreset.awbMode
            if (lens == null || lens.supportedAwbModes.contains(mode)) {
                reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_MODE, mode)
            } else {
                reqBuilder.setCaptureRequestOption(CaptureRequest.CONTROL_AWB_MODE, CaptureRequest.CONTROL_AWB_MODE_AUTO)
            }
        }

        if (lens?.supportsEdgeMode == true) {
            reqBuilder.setCaptureRequestOption(CaptureRequest.EDGE_MODE, params.sharpeningMode)
        }
        if (lens?.supportsNoiseReductionMode == true) {
            reqBuilder.setCaptureRequestOption(CaptureRequest.NOISE_REDUCTION_MODE, params.noiseReductionMode)
        }

        runCatching {
            camera2Control.setCaptureRequestOptions(reqBuilder.build())
        }
    }

    fun triggerTapToFocus(
        xNorm: Float,
        yNorm: Float,
        viewWidth: Float,
        viewHeight: Float,
        lockAe: Boolean = false
    ) {
        val camera = activeCamera ?: return
        val factory: MeteringPointFactory = SurfaceOrientedMeteringPointFactory(
            viewWidth.coerceAtLeast(1f),
            viewHeight.coerceAtLeast(1f)
        )
        val point = factory.createPoint(
            (xNorm.coerceIn(0f, 1f)) * viewWidth,
            (yNorm.coerceIn(0f, 1f)) * viewHeight
        )
        val flags = FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE or FocusMeteringAction.FLAG_AWB
        val actionBuilder = FocusMeteringAction.Builder(point, flags)
        if (lockAe) {
            actionBuilder.disableAutoCancel()
        } else {
            actionBuilder.setAutoCancelDuration(4, TimeUnit.SECONDS)
        }
        runCatching { camera.cameraControl.startFocusAndMetering(actionBuilder.build()) }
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

        // HDR Exposure Bracketing (-2 EV, 0 EV, +2 EV)
        if (params.hdrEnabled && params.captureMode != CaptureMode.NIGHT) {
            val evRange = activeCamera?.cameraInfo?.exposureState?.exposureCompensationRange
            val canStepEv = evRange != null && evRange.lower < evRange.upper && params.manualIso == null
            val frames = mutableListOf<Bitmap>()
            val evSteps = if (canStepEv) {
                val lo = max(evRange!!.lower, params.evIndex - 4)
                val hi = min(evRange.upper, params.evIndex + 4)
                listOf(lo, params.evIndex.coerceIn(evRange.lower, evRange.upper), hi)
            } else {
                listOf(0, 0, 0)
            }
            try {
                for (ev in evSteps) {
                    if (canStepEv) {
                        activeCamera?.cameraControl?.setExposureCompensationIndex(ev)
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

        // Night Burst or Explicit Burst / MFNR
        val targetCount = when {
            params.captureMode == CaptureMode.NIGHT || params.nightMultiFrameEnabled -> 4
            burstCount > 1 -> burstCount.coerceAtMost(5)
            else -> 1
        }

        // Handle Camera2 RAW_SENSOR + DngCreator output when hardware supports RAW_SENSOR
        if (targetCount == 1 &&
            (params.captureFormat == CaptureFormat.RAW_DNG ||
                params.captureFormat == CaptureFormat.RAW_PLUS_JPEG) &&
            lens?.supportsRawSensor == true &&
            lens.rawSizes.isNotEmpty() &&
            lens.jpegSizes.isNotEmpty()
        ) {
            val dngTemp = File(context.cacheDir, "raw_${System.currentTimeMillis()}.dng")
            withContext(Dispatchers.Main) {
                cameraProvider?.unbindAll()
            }
            val rawResult = try {
                val rawTarget = LensBindingPlanner.primaryCaptureTarget(lens, Build.VERSION.SDK_INT)
                DngCaptureSupport.captureRawWithCamera2(
                    context = context,
                    cameraId = rawTarget.cameraId ?: lens.logicalCameraId,
                    physicalCameraId = rawTarget.physicalCameraId,
                    rawSize = lens.rawSizes.first(),
                    jpegSize = lens.jpegSizes.first(),
                    orientationDegrees = rotationDegrees,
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
            isNightBurst = params.captureMode == CaptureMode.NIGHT || params.nightMultiFrameEnabled,
            isMultiFrameNr = targetCount > 1 && params.captureMode != CaptureMode.NIGHT
        )
    }

    @SuppressLint("MissingPermission")
    fun startVideoRecording(
        withAudio: Boolean,
        onFinished: (android.net.Uri?, Throwable?) -> Unit
    ) {
        val videoCapture = videoCaptureUseCase ?: return
        if (activeRecording != null) return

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

        var pending = videoCapture.output.prepareRecording(context, outputOptions)
        if (withAudio) {
            pending = pending.withAudioEnabled()
        }

        activeRecording = pending.start(ContextCompat.getMainExecutor(context)) { event ->
            when (event) {
                is VideoRecordEvent.Start -> {
                    _isRecording.value = true
                    _recordingDurationMs.value = 0L
                }
                is VideoRecordEvent.Status -> {
                    _recordingDurationMs.value = event.recordingStats.recordedDurationNanos / 1_000_000L
                }
                is VideoRecordEvent.Finalize -> {
                    _isRecording.value = false
                    _recordingDurationMs.value = 0L
                    activeRecording = null
                    if (event.hasError()) {
                        onFinished(null, event.cause)
                    } else {
                        onFinished(event.outputResults.outputUri, null)
                    }
                }
            }
        }
    }

    fun stopVideoRecording() {
        activeRecording?.stop()
        activeRecording = null
    }

    fun unbindCamera() {
        runCatching { stopVideoRecording() }
        runCatching { cameraProvider?.unbindAll() }
        activeCamera = null
        previewUseCase = null
        imageCaptureUseCase = null
        imageAnalysisUseCase = null
        videoCaptureUseCase = null
        _isBound.value = false
    }

    fun shutdown() {
        unbindCamera()
        analysisExecutor.shutdown()
        captureExecutor.shutdown()
    }

    private suspend fun takeSingleBitmap(imageCapture: ImageCapture): Bitmap =
        suspendCancellableCoroutine { cont: CancellableContinuation<Bitmap> ->
            imageCapture.takePicture(
                captureExecutor,
                object : ImageCapture.OnImageCapturedCallback() {
                    override fun onCaptureSuccess(image: ImageProxy) {
                        try {
                            val bmp = imageProxyToRotatedBitmap(image)
                            image.close()
                            if (cont.isActive) cont.resume(bmp)
                        } catch (t: Throwable) {
                            image.close()
                            if (cont.isActive) cont.resumeWithException(t)
                        }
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

            val lumaCounts = IntArray(32)
            val redCounts = IntArray(32)
            val greenCounts = IntArray(32)
            val blueCounts = IntArray(32)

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

    private fun kelvinToRggbGains(kelvin: Int, tint: Float): RggbChannelVector {
        // Approximate Planckian locus to RGGB channel gains for Camera2 manual WB
        val t = kelvin.coerceIn(2200, 9500) / 100f
        val redGain = if (t <= 66f) 1.6f else (1.29f * (t - 60f).pow(-0.133f)).coerceIn(1.0f, 3.0f)
        val blueGain = if (t >= 66f) 2.2f else if (t <= 19f) 1.0f else (0.54f * kotlin.math.ln(t - 10f) + 0.3f).coerceIn(1.0f, 3.2f)
        val tintScale = (1.0f - tint.coerceIn(-1f, 1f) * 0.25f).coerceIn(0.65f, 1.45f)
        return RggbChannelVector(
            (redGain * (6500f / kelvin.coerceIn(2200, 9500))).coerceIn(0.8f, 3.5f),
            tintScale,
            tintScale,
            (blueGain * (kelvin.coerceIn(2200, 9500) / 5500f)).coerceIn(0.8f, 3.5f)
        )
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
