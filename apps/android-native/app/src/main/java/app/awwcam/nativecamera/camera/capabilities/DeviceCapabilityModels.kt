package app.awwcam.nativecamera.camera.capabilities

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
enum class HardwareLevel {
    LEGACY,
    LIMITED,
    FULL,
    LEVEL_3,
    EXTERNAL,
    UNKNOWN
}

@Serializable
enum class LensType {
    @SerialName("ultra-wide")
    ULTRA_WIDE,
    @SerialName("wide")
    WIDE,
    @SerialName("telephoto")
    TELEPHOTO,
    @SerialName("macro")
    MACRO,
    @SerialName("unknown")
    UNKNOWN
}

@Serializable
enum class LensFacing {
    @SerialName("front")
    FRONT,
    @SerialName("back")
    BACK,
    @SerialName("external")
    EXTERNAL
}

@Serializable
data class IntRangeBounds(
    val min: Int,
    val max: Int
)

@Serializable
data class LongRangeBounds(
    val min: Long,
    val max: Long
)

@Serializable
data class FloatRangeBounds(
    val min: Float,
    val max: Float
)

@Serializable
data class StreamSize(
    val width: Int,
    val height: Int
) {
    val megaPixels: Float
        get() = (width * height) / 1_000_000f
}

@Serializable
data class LensCapability(
    val id: String,
    val logicalCameraId: String,
    val isPhysical: Boolean,
    val label: String,
    val facing: LensFacing,
    val lensType: LensType,
    val hardwareLevel: HardwareLevel,
    val focalLengthMm: Float? = null,
    val equivalentFocalLengthMm: Float? = null,
    val apertureFNumber: Float? = null,
    val minFocusDistanceDiopters: Float? = null,
    val hyperFocalDistanceDiopters: Float? = null,
    val zoomRatioRange: FloatRangeBounds = FloatRangeBounds(1f, 1f),
    val opticalZoomStops: List<Float> = listOf(1f),
    val isoRange: IntRangeBounds? = null,
    val exposureTimeNsRange: LongRangeBounds? = null,
    val evCompensationRange: IntRangeBounds? = null,
    val evCompensationStep: Float = 0.3333f,
    val supportsManualExposure: Boolean = false,
    val supportsManualFocus: Boolean = false,
    val supportsKelvinWhiteBalance: Boolean = false,
    val supportsRawSensor: Boolean = false,
    val supportsHeif: Boolean = false,
    val supportsFlash: Boolean = false,
    val supportsOis: Boolean = false,
    val supportsEdgeMode: Boolean = false,
    val supportsNoiseReductionMode: Boolean = false,
    val supportedAfModes: List<Int> = emptyList(),
    val supportedAeModes: List<Int> = emptyList(),
    val supportedAwbModes: List<Int> = emptyList(),
    val jpegSizes: List<StreamSize> = emptyList(),
    val heifSizes: List<StreamSize> = emptyList(),
    val rawSizes: List<StreamSize> = emptyList(),
    val supportedRequestKeys: List<String> = emptyList(),
    val notes: List<String> = emptyList()
)

@Serializable
data class CameraDeviceCapabilities(
    val generatedAtIso: String,
    val deviceModel: String,
    val manufacturer: String,
    val osVersion: String,
    val sdkInt: Int,
    val hardwareLevel: HardwareLevel,
    val cameraAccessAvailable: Boolean,
    val primaryBackCameraId: String? = null,
    val primaryFrontCameraId: String? = null,
    val lenses: List<LensCapability> = emptyList(),
    val supportsRawDng: Boolean = false,
    val supportsHeif: Boolean = false,
    val supportsManualExposure: Boolean = false,
    val supportsManualFocus: Boolean = false,
    val supportsKelvinWhiteBalance: Boolean = false,
    val supportsExposureCompensation: Boolean = false,
    val supportsFlash: Boolean = false,
    val notes: List<String> = emptyList()
) {
    fun findLens(id: String?): LensCapability? {
        if (id == null) return primaryLensForFacing(LensFacing.BACK) ?: lenses.firstOrNull()
        lenses.firstOrNull { it.id == id }?.let { return it }
        val logicalMatches = lenses.filter { it.logicalCameraId == id }
        if (logicalMatches.isNotEmpty()) {
            return logicalMatches.firstOrNull { it.lensType == LensType.WIDE } ?: logicalMatches.first()
        }
        return primaryLensForFacing(LensFacing.BACK) ?: lenses.firstOrNull()
    }

    fun lensesForFacing(facing: LensFacing): List<LensCapability> =
        lenses.filter { it.facing == facing }

    fun primaryLensForFacing(facing: LensFacing): LensCapability? {
        val candidates = lensesForFacing(facing)
        if (candidates.isEmpty()) return null
        val wide = candidates.filter { it.lensType == LensType.WIDE }
        if (wide.isNotEmpty()) {
            return wide.minByOrNull { lens ->
                val eq = lens.equivalentFocalLengthMm ?: lens.focalLengthMm?.let { it * 5f }
                if (eq == null) Float.MAX_VALUE else kotlin.math.abs(eq - 26f)
            } ?: wide.first()
        }
        return candidates.firstOrNull { it.lensType != LensType.UNKNOWN } ?: candidates.first()
    }
}

@Serializable
data class ReportLensSummary(
    val id: String,
    val label: String,
    val facing: LensFacing,
    val type: LensType,
    val focalLengthMm: Float? = null,
    val minFocusDistanceDiopters: Float? = null,
    val isoRange: List<Int>? = null,
    val exposureNsRange: List<Long>? = null
)

@Serializable
data class DeviceCapabilityReport(
    val generatedAt: String,
    val platform: String = "android-native",
    val userAgentOrModel: String,
    val osVersion: String,
    val cameraAccessAvailable: Boolean,
    val hardwareLevel: HardwareLevel,
    val supportsRawDng: Boolean,
    val supportsHeif: Boolean,
    val supportsManualExposure: Boolean,
    val supportsManualFocus: Boolean,
    val supportsKelvinWhiteBalance: Boolean,
    val supportsExposureCompensation: Boolean,
    val supportsImageCapture: Boolean = true,
    val lenses: List<ReportLensSummary> = emptyList(),
    val notes: List<String> = emptyList(),
    val detailedCapabilities: CameraDeviceCapabilities? = null
) {
    fun toPrettyJson(): String = reportJson.encodeToString(this)

    companion object {
        private val reportJson = Json {
            prettyPrint = true
            encodeDefaults = true
        }
    }
}
