package app.awwcam.nativecamera.imaging.computational

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.DngCreator
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.media.Image
import android.media.ImageReader
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.util.Size
import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.StreamSize
import app.awwcam.nativecamera.camera.controller.CaptureMath
import app.awwcam.nativecamera.camera.controller.CaptureOverrides
import app.awwcam.nativecamera.camera.controller.CaptureRequestSink
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors
import kotlin.math.abs

data class RawCaptureResult(
    val dngFile: File?,
    val companionBitmap: Bitmap?
)

/** What the user dialled in, so a RAW shot matches the viewfinder it was framed with. */
data class RawCaptureSettings(
    val overrides: CaptureOverrides = CaptureOverrides(),
    val evIndex: Int = 0,
    val zoomRatio: Float = 1f
)

object DngCaptureSupport {
    private const val TAG = "DngCaptureSupport"
    private const val METERING_TIMEOUT_MS = 2_000L
    private const val METERING_MIN_FRAMES = 4
    private const val METERING_LONG_EDGE = 640

    /**
     * True once exposure and focus have settled. A camera that was opened a moment
     * ago starts from default values, so its first frames are too dark or blurred.
     */
    internal fun hasSettled(aeState: Int?, afState: Int?, framesSeen: Int): Boolean {
        if (framesSeen < METERING_MIN_FRAMES) return false
        val exposureBusy = aeState == CaptureResult.CONTROL_AE_STATE_SEARCHING ||
            aeState == CaptureResult.CONTROL_AE_STATE_PRECAPTURE
        val focusBusy = afState == CaptureResult.CONTROL_AF_STATE_PASSIVE_SCAN ||
            afState == CaptureResult.CONTROL_AF_STATE_ACTIVE_SCAN
        return !exposureBusy && !focusBusy
    }

    private fun CaptureRequest.Builder.applySettings(settings: RawCaptureSettings) {
        // This is a fresh session: an exposure lock would freeze it before it has
        // metered, and single-shot AF would wait for a tap that never comes.
        val overrides = settings.overrides.copy(
            aeLocked = null,
            afMode = settings.overrides.afMode.takeIf { it != CaptureRequest.CONTROL_AF_MODE_AUTO }
        )
        val request = this
        overrides.writeTo(object : CaptureRequestSink {
            override fun <T : Any> set(key: CaptureRequest.Key<T>, value: T) = request.set(key, value)
        })
        if (overrides.aeMode == null) {
            set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION, settings.evIndex)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && settings.zoomRatio != 1f) {
            set(CaptureRequest.CONTROL_ZOOM_RATIO, settings.zoomRatio)
        }
    }

    /**
     * Writes a hardware-backed Adobe DNG file using Android [DngCreator] strictly when
     * the incoming image is [ImageFormat.RAW_SENSOR] and [CameraCharacteristics] + [CaptureResult] are valid.
     */
    fun writeDngFile(
        context: Context,
        cameraId: String,
        rawImage: Image,
        captureResult: CaptureResult,
        orientationDegrees: Int,
        outputFile: File
    ): Boolean {
        if (rawImage.format != ImageFormat.RAW_SENSOR) {
            return false
        }
        val manager = context.getSystemService(CameraManager::class.java) ?: return false
        val chars = runCatching { manager.getCameraCharacteristics(cameraId) }.getOrNull() ?: return false
        val capabilities = chars.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES) ?: IntArray(0)
        if (!capabilities.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_RAW)) {
            return false
        }

        outputFile.parentFile?.mkdirs()
        val ok = runCatching {
            DngCreator(chars, captureResult).use { dngCreator ->
                dngCreator.setOrientation(toExifOrientation(orientationDegrees))
                dngCreator.setDescription("Awwcam RAW DNG (${Build.MODEL})")
                FileOutputStream(outputFile).use { fos ->
                    dngCreator.writeImage(fos, rawImage)
                }
            }
            outputFile.exists() && outputFile.length() > 0L
        }.onFailure { Log.w(TAG, "Could not write the DNG for camera $cameraId", it) }.getOrDefault(false)
        if (!ok) {
            runCatching { if (outputFile.exists()) outputFile.delete() }
        }
        return ok
    }

    /**
     * Executes a hardware Camera2 RAW_SENSOR + JPEG capture session and writes a real DNG via [DngCreator].
     * When [physicalCameraId] is set on API 28+, both output streams target that physical camera and
     * DNG metadata is resolved from the physical capture result. If physical RAW capture fails, it
     * retries once on the logical parent before returning so the caller can fall back to JPEG.
     * Caller should unbind CameraX before invoking and rebind afterward.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    @SuppressLint("MissingPermission")
    suspend fun captureRawWithCamera2(
        context: Context,
        cameraId: String,
        physicalCameraId: String? = null,
        rawSize: StreamSize,
        jpegSize: StreamSize,
        deviceRotationDegrees: Int,
        settings: RawCaptureSettings,
        outputDngFile: File
    ): RawCaptureResult = withContext(Dispatchers.IO) {
        val effectivePhysicalId = physicalCameraId?.takeIf {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && it.isNotBlank() && it != cameraId
        }
        val primary = captureRawAttempt(
            context = context,
            cameraId = cameraId,
            physicalCameraId = effectivePhysicalId,
            rawSize = rawSize,
            jpegSize = jpegSize,
            deviceRotationDegrees = deviceRotationDegrees,
            settings = settings,
            outputDngFile = outputDngFile
        )
        if (effectivePhysicalId == null || primary.dngFile != null) {
            return@withContext primary
        }
        Log.w(TAG, "Physical RAW capture via $effectivePhysicalId failed; retrying logical camera $cameraId")
        primary.companionBitmap?.takeIf { !it.isRecycled }?.recycle()
        runCatching { if (outputDngFile.exists()) outputDngFile.delete() }
        val fallback = captureRawAttempt(
            context = context,
            cameraId = cameraId,
            physicalCameraId = null,
            rawSize = largestSize(context, cameraId, ImageFormat.RAW_SENSOR) ?: rawSize,
            jpegSize = largestSize(context, cameraId, ImageFormat.JPEG) ?: jpegSize,
            deviceRotationDegrees = deviceRotationDegrees,
            settings = settings,
            outputDngFile = outputDngFile
        )
        if (fallback.dngFile != null || fallback.companionBitmap != null) {
            fallback
        } else {
            RawCaptureResult(null, null)
        }
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @SuppressLint("MissingPermission")
    private suspend fun captureRawAttempt(
        context: Context,
        cameraId: String,
        physicalCameraId: String?,
        rawSize: StreamSize,
        jpegSize: StreamSize,
        deviceRotationDegrees: Int,
        settings: RawCaptureSettings,
        outputDngFile: File
    ): RawCaptureResult {
        val manager = context.getSystemService(CameraManager::class.java)
            ?: return RawCaptureResult(null, null)
        val chars = runCatching { manager.getCameraCharacteristics(physicalCameraId ?: cameraId) }.getOrNull()
            ?: return RawCaptureResult(null, null)
        val orientationDegrees = CaptureMath.imageRotation(
            sensorOrientation = chars.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0,
            deviceRotationDegrees = deviceRotationDegrees,
            facing = CameraCapabilityMapper.mapFacing(chars.get(CameraCharacteristics.LENS_FACING))
        )

        val thread = HandlerThread("AwwcamRawCapture").apply { start() }
        val handler = Handler(thread.looper)
        val executor = Executors.newSingleThreadExecutor()

        var rawReader: ImageReader? = null
        var jpegReader: ImageReader? = null
        var meteringReader: ImageReader? = null
        var cameraDevice: CameraDevice? = null
        var session: CameraCaptureSession? = null
        val finished = java.util.concurrent.atomic.AtomicBoolean(false)
        val openedDeviceRef = java.util.concurrent.atomic.AtomicReference<CameraDevice?>(null)
        val configuredSessionRef = java.util.concurrent.atomic.AtomicReference<CameraCaptureSession?>(null)
        val rawImageDeferred = CompletableDeferred<Image>()
        val jpegBitmapDeferred = CompletableDeferred<Bitmap?>()
        val captureResultDeferred = CompletableDeferred<TotalCaptureResult>()
        var companionBitmapReturned = false

        try {
            val raw = ImageReader.newInstance(rawSize.width, rawSize.height, ImageFormat.RAW_SENSOR, 1).apply {
                setOnImageAvailableListener({ reader ->
                    val img = reader.acquireLatestImage()
                    if (img != null && !finished.get() && !rawImageDeferred.isCompleted) {
                        rawImageDeferred.complete(img)
                    } else {
                        img?.close()
                    }
                }, handler)
            }
            rawReader = raw

            val jpeg = ImageReader.newInstance(jpegSize.width, jpegSize.height, ImageFormat.JPEG, 1).apply {
                setOnImageAvailableListener({ reader ->
                    val img = reader.acquireLatestImage()
                    if (img != null) {
                        val bmp = runCatching {
                            val buf = img.planes[0].buffer
                            val bytes = ByteArray(buf.remaining())
                            buf.get(bytes)
                            val rawBmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                            if (orientationDegrees != 0 && rawBmp != null) {
                                val m = Matrix().apply { postRotate(orientationDegrees.toFloat()) }
                                Bitmap.createBitmap(rawBmp, 0, 0, rawBmp.width, rawBmp.height, m, true).also {
                                    if (it !== rawBmp) rawBmp.recycle()
                                }
                            } else rawBmp
                        }.getOrNull()
                        img.close()
                        if (finished.get() || jpegBitmapDeferred.isCompleted) {
                            // Nobody will consume this frame (timeout/cancel).
                            runCatching { bmp?.recycle() }
                        } else {
                            jpegBitmapDeferred.complete(bmp)
                        }
                    }
                }, handler)
            }
            jpegReader = jpeg

            // Small stream that only exists to let exposure, focus and white
            // balance settle before the real picture is taken.
            val meteringSize = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                ?.getOutputSizes(ImageFormat.YUV_420_888)
                ?.minByOrNull { abs(maxOf(it.width, it.height) - METERING_LONG_EDGE) }
                ?: Size(640, 480)
            val metering = ImageReader.newInstance(
                meteringSize.width, meteringSize.height, ImageFormat.YUV_420_888, 2
            ).apply {
                setOnImageAvailableListener({ reader -> reader.acquireLatestImage()?.close() }, handler)
            }
            meteringReader = metering

            val openedDeviceDeferred = CompletableDeferred<CameraDevice?>()
            manager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    // The timeout may already have returned; never leave an
                    // orphaned camera device open (it would block all capture).
                    if (finished.get()) {
                        runCatching { camera.close() }
                        return
                    }
                    openedDeviceRef.set(camera)
                    if (!openedDeviceDeferred.isCompleted) openedDeviceDeferred.complete(camera)
                }
                override fun onDisconnected(camera: CameraDevice) {
                    camera.close()
                    if (!openedDeviceDeferred.isCompleted) openedDeviceDeferred.complete(null)
                }
                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                    if (!openedDeviceDeferred.isCompleted) openedDeviceDeferred.complete(null)
                }
            }, handler)

            val opened = withTimeoutOrNull(4000L) { openedDeviceDeferred.await() }
                ?: return RawCaptureResult(null, null)
            cameraDevice = opened

            val sessionDeferred = CompletableDeferred<CameraCaptureSession?>()
            val surfaces = listOf(raw.surface, jpeg.surface, metering.surface)
            val stateCallback = object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(s: CameraCaptureSession) {
                    if (finished.get()) {
                        runCatching { s.close() }
                        return
                    }
                    configuredSessionRef.set(s)
                    if (!sessionDeferred.isCompleted) sessionDeferred.complete(s)
                }
                override fun onConfigureFailed(s: CameraCaptureSession) {
                    runCatching { s.close() }
                    if (!sessionDeferred.isCompleted) sessionDeferred.complete(null)
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val rawConfig = OutputConfiguration(raw.surface)
                val jpegConfig = OutputConfiguration(jpeg.surface)
                val meteringConfig = OutputConfiguration(metering.surface)
                if (!physicalCameraId.isNullOrBlank()) {
                    rawConfig.setPhysicalCameraId(physicalCameraId)
                    jpegConfig.setPhysicalCameraId(physicalCameraId)
                    meteringConfig.setPhysicalCameraId(physicalCameraId)
                }
                opened.createCaptureSession(
                    SessionConfiguration(
                        SessionConfiguration.SESSION_REGULAR,
                        listOf(rawConfig, jpegConfig, meteringConfig),
                        executor,
                        stateCallback
                    )
                )
            } else {
                @Suppress("DEPRECATION")
                opened.createCaptureSession(surfaces, stateCallback, handler)
            }

            val configuredSession = withTimeoutOrNull(4000L) { sessionDeferred.await() }
            if (configuredSession == null) {
                Log.w(TAG, "Camera $cameraId refused a RAW session")
                return RawCaptureResult(null, null)
            }
            session = configuredSession

            val settledDeferred = CompletableDeferred<Unit>()
            val meteringRequest = opened.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                addTarget(metering.surface)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                applySettings(settings)
            }.build()
            configuredSession.setRepeatingRequest(
                meteringRequest,
                object : CameraCaptureSession.CaptureCallback() {
                    private var framesSeen = 0

                    override fun onCaptureCompleted(
                        s: CameraCaptureSession,
                        request: CaptureRequest,
                        result: TotalCaptureResult
                    ) {
                        framesSeen++
                        if (hasSettled(
                                aeState = result.get(CaptureResult.CONTROL_AE_STATE),
                                afState = result.get(CaptureResult.CONTROL_AF_STATE),
                                framesSeen = framesSeen
                            )
                        ) {
                            settledDeferred.complete(Unit)
                        }
                    }
                },
                handler
            )
            withTimeoutOrNull(METERING_TIMEOUT_MS) { settledDeferred.await() }

            val req = opened.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                addTarget(raw.surface)
                addTarget(jpeg.surface)
                // Phones disagree on whether JPEG_ORIENTATION turns the pixels or only
                // sets an EXIF tag, so ask for neither and rotate the decoded picture.
                set(CaptureRequest.JPEG_ORIENTATION, 0)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                applySettings(settings)
            }.build()

            configuredSession.capture(req, object : CameraCaptureSession.CaptureCallback() {
                override fun onCaptureCompleted(
                    s: CameraCaptureSession,
                    request: CaptureRequest,
                    result: TotalCaptureResult
                ) {
                    if (!captureResultDeferred.isCompleted) captureResultDeferred.complete(result)
                }
            }, handler)

            val rawImg = withTimeoutOrNull(5000L) { rawImageDeferred.await() }
            val result = withTimeoutOrNull(5000L) { captureResultDeferred.await() }
            val jpegBmp = withTimeoutOrNull(5000L) { jpegBitmapDeferred.await() }

            if (rawImg == null || result == null) {
                Log.w(TAG, "Camera $cameraId sent no RAW frame (image=${rawImg != null}, result=${result != null})")
            }
            val resultForDng = when {
                result == null -> null
                physicalCameraId != null -> resolvePhysicalCaptureResult(result, physicalCameraId)
                else -> result
            }
            val dngOk = if (rawImg != null && resultForDng != null) {
                try {
                    writeDngFile(
                        context = context,
                        cameraId = physicalCameraId ?: cameraId,
                        rawImage = rawImg,
                        captureResult = resultForDng,
                        orientationDegrees = orientationDegrees,
                        outputFile = outputDngFile
                    )
                } finally {
                    rawImg.close()
                }
            } else {
                rawImg?.close()
                false
            }

            return RawCaptureResult(
                dngFile = outputDngFile.takeIf { dngOk },
                companionBitmap = jpegBmp
            ).also { if (jpegBmp != null) companionBitmapReturned = true }
        } catch (error: Throwable) {
            Log.w(TAG, "RAW capture failed on camera $cameraId (physical $physicalCameraId)", error)
            // A JPEG frame that arrived just before/after cancellation would
            // otherwise stay allocated until GC.
            runCatching { jpegBitmapDeferred.getCompleted()?.recycle() }
            runCatching { rawImageDeferred.getCompleted().close() }
            return RawCaptureResult(null, null)
        } finally {
            finished.set(true)
            runCatching { session?.close() }
            runCatching { cameraDevice?.close() }
            // Close objects delivered by callbacks after the timeout above.
            runCatching { configuredSessionRef.getAndSet(null)?.takeIf { it !== session }?.close() }
            runCatching { openedDeviceRef.getAndSet(null)?.takeIf { it !== cameraDevice }?.close() }
            runCatching { rawReader?.close() }
            runCatching { jpegReader?.close() }
            runCatching { meteringReader?.close() }
            if (!companionBitmapReturned) {
                runCatching {
                    if (jpegBitmapDeferred.isCompleted) jpegBitmapDeferred.getCompleted()?.recycle()
                }
            }
            runCatching {
                if (rawImageDeferred.isCompleted) rawImageDeferred.getCompleted().close()
            }
            runCatching { thread.quitSafely() }
            executor.shutdown()
        }
    }

    private fun largestSize(context: Context, cameraId: String, format: Int): StreamSize? = runCatching {
        context.getSystemService(CameraManager::class.java)
            .getCameraCharacteristics(cameraId)
            .get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            ?.getOutputSizes(format)
            ?.maxByOrNull { it.width.toLong() * it.height }
            ?.let { StreamSize(it.width, it.height) }
    }.getOrNull()

    private fun resolvePhysicalCaptureResult(
        result: TotalCaptureResult,
        physicalCameraId: String
    ): CaptureResult? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            result.getPhysicalCameraTotalResults()[physicalCameraId]?.let { return it }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            @Suppress("DEPRECATION")
            val legacy = result.getPhysicalCameraResults()[physicalCameraId]
            if (legacy != null) return legacy
        }
        return null
    }

    private fun toExifOrientation(degrees: Int): Int = when (((degrees % 360) + 360) % 360) {
        90 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_90
        180 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_180
        270 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_270
        else -> androidx.exifinterface.media.ExifInterface.ORIENTATION_NORMAL
    }
}
