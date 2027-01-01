package app.awwcam.nativecamera.camera.controller

import android.graphics.Bitmap
import android.hardware.camera2.CaptureRequest
import android.location.Location
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FilmProfile

enum class CaptureMode(val label: String) {
    NIGHT("Night"),
    PHOTO("Photo"),
    VIDEO("Video"),
    PRO("Pro")
}

enum class CaptureFormat(val label: String) {
    JPEG("JPEG"),
    RAW_PLUS_JPEG("RAW + JPEG")
}

enum class FlashSetting(val label: String) {
    OFF("Off"),
    AUTO("Auto"),
    ON("On"),
    TORCH("Always lit");

    companion object {
        /**
         * What the flash button can do with this lens, starting with "off", or nothing. Selfie
         * cameras have no light of their own, so the screen lights up. A video only knows a lamp.
         */
        fun choices(lens: LensCapability?, mode: CaptureMode): List<FlashSetting> = when {
            lens == null -> emptyList()
            lens.supportsFlash -> if (mode == CaptureMode.VIDEO) listOf(OFF, TORCH) else entries
            lens.facing == LensFacing.FRONT && mode != CaptureMode.VIDEO -> listOf(OFF, AUTO, ON)
            else -> emptyList()
        }
    }
}

enum class FocusModeSetting(val label: String) {
    AUTO("Once"),
    CONTINUOUS("Follow"),
    MANUAL("By hand")
}

enum class WhiteBalancePreset(
    val label: String,
    val awbMode: Int,
    val approxKelvin: Int
) {
    AUTO("Auto", CaptureRequest.CONTROL_AWB_MODE_AUTO, 5500),
    DAYLIGHT("Daylight", CaptureRequest.CONTROL_AWB_MODE_DAYLIGHT, 5600),
    CLOUDY("Cloudy", CaptureRequest.CONTROL_AWB_MODE_CLOUDY_DAYLIGHT, 6500),
    TUNGSTEN("Lamp", CaptureRequest.CONTROL_AWB_MODE_INCANDESCENT, 3200),
    FLUORESCENT("Tube light", CaptureRequest.CONTROL_AWB_MODE_FLUORESCENT, 4200),
    MANUAL_KELVIN("Kelvin", CaptureRequest.CONTROL_AWB_MODE_OFF, 5500)
}

enum class GridOverlayMode(val label: String) {
    OFF("Off"),
    THIRDS("3×3"),
    GOLDEN("Golden"),
    SQUARE("1:1")
}

data class ActiveCameraParameters(
    val selectedLensId: String? = null,
    val captureMode: CaptureMode = CaptureMode.PHOTO,
    val zoomRatio: Float = 1f,
    val manualIso: Int? = null,
    val manualExposureTimeNs: Long? = null,
    val evIndex: Int = 0,
    val focusMode: FocusModeSetting = FocusModeSetting.CONTINUOUS,
    val manualFocusDiopters: Float? = null,
    val aeLocked: Boolean = false,
    val wbPreset: WhiteBalancePreset = WhiteBalancePreset.AUTO,
    val manualKelvin: Int = 5500,
    val manualTint: Float = 0f,
    val captureFormat: CaptureFormat = CaptureFormat.JPEG,
    val flashSetting: FlashSetting = FlashSetting.OFF,
    val sharpeningMode: Int = CaptureRequest.EDGE_MODE_FAST,
    val noiseReductionMode: Int = CaptureRequest.NOISE_REDUCTION_MODE_FAST,
    val hdrEnabled: Boolean = false,
    val nightMultiFrameEnabled: Boolean = false,
    val highlightShadowRecovery: Float = 0.25f,
    val filmProfileId: String = "ccd-03",
    val filmStrength: Float = 1.0f,
    /** Shape of photos. Films suggest one until the user picks one. */
    val aspectRatio: String = "4:3",
    val aspectRatioChosen: Boolean = false,
    /** Video remembers its own shape, so square photos don't turn every clip square. */
    val videoAspectRatio: String = "16:9",
    /** The shapes from before a camera was picked, which brings its own. Null without one. */
    val shapeBeforeCamera: String? = null,
    val clipShapeBeforeCamera: String? = null,
    val timerSeconds: Int = 0,
    val mirrorFrontCamera: Boolean = true,
    val gridOverlayMode: GridOverlayMode = GridOverlayMode.OFF,
    val levelEnabled: Boolean = false,
    val histogramEnabled: Boolean = false,
    val zebraEnabled: Boolean = false,
    val focusPeakingEnabled: Boolean = false,
    val dateStampEnabled: Boolean = false,
    /** The white paper around photos of instant cameras and old prints. */
    val printFrame: Boolean = true
) {
    /** Shape of what the shutter button takes in the current mode. */
    val activeAspectRatio: String
        get() = if (captureMode == CaptureMode.VIDEO) videoAspectRatio else aspectRatio

    fun withAspectRatio(ratio: String): ActiveCameraParameters =
        if (captureMode == CaptureMode.VIDEO) copy(videoAspectRatio = ratio)
        // A shape picked for one camera does not stay for the looks.
        else copy(aspectRatio = ratio, aspectRatioChosen = aspectRatioChosen || shapeBeforeCamera == null)

    /** HDR and low light each join photos in their own way, so only one of them can be on. */
    fun withHdr(on: Boolean) = copy(hdrEnabled = on, nightMultiFrameEnabled = nightMultiFrameEnabled && !on)

    fun withLowLight(on: Boolean) = copy(nightMultiFrameEnabled = on, hdrEnabled = hdrEnabled && !on)

    /** Puts [next] in. A film suggests a shape, a camera always brings its own along. */
    fun withFilm(previous: FilmProfile?, next: FilmProfile): ActiveCameraParameters {
        val strength = if (filmStrength > 0f) filmStrength else next.defaultStrength
        val camera = next.camera
        if (camera == null) {
            val looks = withoutCamera()
            return looks.copy(
                filmProfileId = next.id,
                filmStrength = strength,
                aspectRatio = CameraFormats.aspectRatioForFilmChange(
                    currentAspectRatio = looks.aspectRatio,
                    chosenByUser = looks.aspectRatioChosen,
                    previousFilmFormat = if (previous?.camera != null) looks.aspectRatio else previous?.format,
                    nextFilmFormat = next.format
                )
            )
        }
        val clipShape = clipShapeBeforeCamera ?: videoAspectRatio
        val isVideoCamera = camera.group == VIDEO_CAMERAS
        return copy(
            filmProfileId = next.id,
            filmStrength = if (shapeBeforeCamera == null) next.defaultStrength else strength,
            aspectRatio = next.format,
            shapeBeforeCamera = shapeBeforeCamera ?: aspectRatio,
            videoAspectRatio = if (isVideoCamera) next.format else clipShape,
            clipShapeBeforeCamera = clipShape.takeIf { isVideoCamera }
        )
    }

    /** Back to the shapes from before a camera was picked. */
    fun withoutCamera() = copy(
        aspectRatio = shapeBeforeCamera ?: aspectRatio,
        videoAspectRatio = clipShapeBeforeCamera ?: videoAspectRatio,
        shapeBeforeCamera = null,
        clipShapeBeforeCamera = null
    )

    private companion object {
        const val VIDEO_CAMERAS = "video"
    }
}

data class LiveAnalysisMetrics(
    val lumaBins: List<Float> = List(32) { 0f },
    val redBins: List<Float> = List(32) { 0f },
    val greenBins: List<Float> = List(32) { 0f },
    val blueBins: List<Float> = List(32) { 0f },
    val focusPeakingScore: Float = 0f,
    val highlightClippingPercent: Float = 0f,
    val shadowClippingPercent: Float = 0f,
    val avgLuma: Float = 0.5f
)

data class CapturedSensorTelemetry(
    val make: String,
    val model: String,
    val lensLabel: String,
    val focalLengthMm: Float?,
    val apertureFNumber: Float?,
    val iso: Int?,
    val exposureTimeNs: Long?,
    val exposureBiasEv: Float?,
    val whiteBalanceLabel: String,
    val flashFired: Boolean,
    val isFrontFacing: Boolean,
    val rotationDegrees: Int,
    val location: Location? = null
)

data class CapturedFrameSet(
    val frames: List<Bitmap>,
    val dngTempFile: java.io.File? = null,
    val telemetry: CapturedSensorTelemetry,
    val isHdrBracket: Boolean = false,
    val isNightBurst: Boolean = false,
    /** Photos of their own, taken by holding the shutter button. */
    val isBurst: Boolean = false
)
