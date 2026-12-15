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
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.DngCreator
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.media.Image
import android.media.ImageReader
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import app.awwcam.nativecamera.camera.capabilities.StreamSize
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

data class RawCaptureResult(
    val dngFile: File?,
    val companionBitmap: Bitmap?
)

object DngCaptureSupport {

    /**
     * Writes a hardware-backed Adobe DNG file using Android [DngCreator] strictly when
     * the incoming image is [ImageFormat.RAW_SENSOR] and [CameraCharacteristics] + [TotalCaptureResult] are valid.
     */
    fun writeDngFile(
        context: Context,
        cameraId: String,
        rawImage: Image,
        captureResult: TotalCaptureResult,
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
        return runCatching {
            DngCreator(chars, captureResult).use { dngCreator ->
                dngCreator.setOrientation(toExifOrientation(orientationDegrees))
                dngCreator.setDescription("Awwcam RAW DNG (${Build.MODEL})")
                FileOutputStream(outputFile).use { fos ->
                    dngCreator.writeImage(fos, rawImage)
                }
            }
            outputFile.exists() && outputFile.length() > 0L
        }.getOrDefault(false)
    }

    /**
     * Executes a hardware Camera2 RAW_SENSOR + JPEG capture session and writes a real DNG via [DngCreator].
     * Caller should unbind CameraX before invoking and rebind afterward.
     */
    @OptIn(ExperimentalCoroutinesApi::class)
    @SuppressLint("MissingPermission")
    suspend fun captureRawWithCamera2(
        context: Context,
        cameraId: String,
        rawSize: StreamSize,
        jpegSize: StreamSize,
        orientationDegrees: Int,
        outputDngFile: File
    ): RawCaptureResult = withContext(Dispatchers.IO) {
        val manager = context.getSystemService(CameraManager::class.java)
            ?: return@withContext RawCaptureResult(null, null)

        val thread = HandlerThread("AwwcamRawCapture").apply { start() }
        val handler = Handler(thread.looper)
        val executor = Executors.newSingleThreadExecutor()

        var rawReader: ImageReader? = null
        var jpegReader: ImageReader? = null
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
            rawReader = ImageReader.newInstance(rawSize.width, rawSize.height, ImageFormat.RAW_SENSOR, 1).apply {
                setOnImageAvailableListener({ reader ->
                    val img = reader.acquireLatestImage()
                    if (img != null && !finished.get() && !rawImageDeferred.isCompleted) {
                        rawImageDeferred.complete(img)
                    } else {
                        img?.close()
                    }
                }, handler)
            }

            jpegReader = ImageReader.newInstance(jpegSize.width, jpegSize.height, ImageFormat.JPEG, 1).apply {
                setOnImageAvailableListener({ reader ->
                    val img = reader.acquireLatestImage()
                    if (img != null) {
                        val bmp = runCatching {
                            val buf = img.planes[0].buffer
                            val bytes = ByteArray(buf.remaining())
                            buf.get(bytes)
                            val raw = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                            if (orientationDegrees != 0 && raw != null) {
                                val m = Matrix().apply { postRotate(orientationDegrees.toFloat()) }
                                Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true).also {
                                    if (it !== raw) raw.recycle()
                                }
                            } else raw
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
                ?: return@withContext RawCaptureResult(null, null)
            cameraDevice = opened

            val sessionDeferred = CompletableDeferred<CameraCaptureSession?>()
            val surfaces = listOf(rawReader.surface, jpegReader.surface)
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
                val configs = surfaces.map { OutputConfiguration(it) }
                cameraDevice.createCaptureSession(
                    SessionConfiguration(SessionConfiguration.SESSION_REGULAR, configs, executor, stateCallback)
                )
            } else {
                @Suppress("DEPRECATION")
                cameraDevice.createCaptureSession(surfaces, stateCallback, handler)
            }

            val configuredSession = withTimeoutOrNull(4000L) { sessionDeferred.await() }
                ?: return@withContext RawCaptureResult(null, null)
            session = configuredSession

            val req = cameraDevice.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                addTarget(rawReader.surface)
                addTarget(jpegReader.surface)
                set(CaptureRequest.JPEG_ORIENTATION, orientationDegrees)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
            }.build()

            session.capture(req, object : CameraCaptureSession.CaptureCallback() {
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

            val dngOk = if (rawImg != null && result != null) {
                try {
                    writeDngFile(context, cameraId, rawImg, result, orientationDegrees, outputDngFile)
                } finally {
                    rawImg.close()
                }
            } else {
                rawImg?.close()
                false
            }

            RawCaptureResult(
                dngFile = outputDngFile.takeIf { dngOk },
                companionBitmap = jpegBmp
            ).also { if (jpegBmp != null) companionBitmapReturned = true }
        } catch (_: Throwable) {
            // A JPEG frame that arrived just before/after cancellation would
            // otherwise stay allocated until GC.
            runCatching { jpegBitmapDeferred.getCompleted()?.recycle() }
            runCatching { rawImageDeferred.getCompleted().close() }
            RawCaptureResult(null, null)
        } finally {
            finished.set(true)
            runCatching { session?.close() }
            runCatching { cameraDevice?.close() }
            // Close objects delivered by callbacks after the timeout above.
            runCatching { configuredSessionRef.getAndSet(null)?.takeIf { it !== session }?.close() }
            runCatching { openedDeviceRef.getAndSet(null)?.takeIf { it !== cameraDevice }?.close() }
            runCatching { rawReader?.close() }
            runCatching { jpegReader?.close() }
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

    private fun toExifOrientation(degrees: Int): Int = when (((degrees % 360) + 360) % 360) {
        90 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_90
        180 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_180
        270 -> androidx.exifinterface.media.ExifInterface.ORIENTATION_ROTATE_270
        else -> androidx.exifinterface.media.ExifInterface.ORIENTATION_NORMAL
    }
}
