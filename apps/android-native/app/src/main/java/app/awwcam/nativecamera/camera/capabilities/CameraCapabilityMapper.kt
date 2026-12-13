package app.awwcam.nativecamera.camera.capabilities

import kotlin.math.roundToInt

/**
 * Pure Kotlin representation of raw Camera2 CameraCharacteristics fields so capability
 * intelligence can be thoroughly tested on the JVM without requiring a live HAL.
 */
data class RawCameraCharacteristicsInput(
    val cameraId: String,
    val logicalCameraId: String = cameraId,
    val isPhysical: Boolean = false,
    val hardwareLevelCode: Int?,
    val lensFacingCode: Int?,
    val focalLengthsMm: List<Float> = emptyList(),
    val sensorPhysicalWidthMm: Float? = null,
    val aperturesF: List<Float> = emptyList(),
    val minFocusDistanceDiopters: Float? = null,
    val hyperFocalDistanceDiopters: Float? = null,
    val isoRange: IntRangeBounds? = null,
    val exposureTimeNsRange: LongRangeBounds? = null,
    val evCompensationRange: IntRangeBounds? = null,
    val evCompensationStep: Float = 0.3333f,
    val aeModes: List<Int> = emptyList(),
    val afModes: List<Int> = emptyList(),
    val awbModes: List<Int> = emptyList(),
    val capabilities: List<Int> = emptyList(),
    val requestKeyNames: Set<String> = emptySet(),
    val flashAvailable: Boolean = false,
    val oisModes: List<Int> = emptyList(),
    val edgeModes: List<Int> = emptyList(),
    val noiseReductionModes: List<Int> = emptyList(),
    val zoomRatioRange: FloatRangeBounds? = null,
    val jpegSizes: List<StreamSize> = emptyList(),
    val heifSizes: List<StreamSize> = emptyList(),
    val rawSizes: List<StreamSize> = emptyList(),
    val physicalChildren: List<RawCameraCharacteristicsInput> = emptyList()
)

object CameraCapabilityMapper {
    // CameraCharacteristics constant mirror values (kept framework-independent for pure JVM tests)
    const val HW_LEVEL_LIMITED = 0
    const val HW_LEVEL_FULL = 1
    const val HW_LEVEL_LEGACY = 2
    const val HW_LEVEL_3 = 3
    const val HW_LEVEL_EXTERNAL = 4

    const val LENS_FACING_FRONT = 0
    const val LENS_FACING_BACK = 1
    const val LENS_FACING_EXTERNAL = 2

    const val AE_MODE_OFF = 0
    const val AE_MODE_ON = 1

    const val AF_MODE_OFF = 0
    const val AF_MODE_AUTO = 1
    const val AF_MODE_MACRO = 2

    const val AWB_MODE_OFF = 0
    const val AWB_MODE_AUTO = 1

    const val CAPABILITY_BACKWARD_COMPATIBLE = 0
    const val CAPABILITY_MANUAL_SENSOR = 1
    const val CAPABILITY_MANUAL_POST_PROCESSING = 2
    const val CAPABILITY_RAW = 3
    const val CAPABILITY_LOGICAL_MULTI_CAMERA = 11

    const val KEY_SENSOR_SENSITIVITY = "android.sensor.sensitivity"
    const val KEY_SENSOR_EXPOSURE_TIME = "android.sensor.exposureTime"
    const val KEY_LENS_FOCUS_DISTANCE = "android.lens.focusDistance"
    const val KEY_COLOR_CORRECTION_GAINS = "android.colorCorrection.gains"
    const val KEY_COLOR_CORRECTION_TRANSFORM = "android.colorCorrection.transform"
    const val KEY_CONTROL_AE_EXPOSURE_COMPENSATION = "android.control.aeExposureCompensation"
    const val KEY_EDGE_MODE = "android.edge.mode"
    const val KEY_NOISE_REDUCTION_MODE = "android.noiseReduction.mode"

    fun mapHardwareLevel(levelCode: Int?): HardwareLevel = when (levelCode) {
        HW_LEVEL_LEGACY -> HardwareLevel.LEGACY
        HW_LEVEL_LIMITED -> HardwareLevel.LIMITED
        HW_LEVEL_FULL -> HardwareLevel.FULL
        HW_LEVEL_3 -> HardwareLevel.LEVEL_3
        HW_LEVEL_EXTERNAL -> HardwareLevel.EXTERNAL
        else -> HardwareLevel.UNKNOWN
    }

    fun mapFacing(facingCode: Int?): LensFacing = when (facingCode) {
        LENS_FACING_FRONT -> LensFacing.FRONT
        LENS_FACING_BACK -> LensFacing.BACK
        LENS_FACING_EXTERNAL -> LensFacing.EXTERNAL
        else -> LensFacing.BACK
    }

    fun computeEquivalent35mmFocalLength(
        focalLengthMm: Float?,
        sensorPhysicalWidthMm: Float?
    ): Float? {
        if (focalLengthMm == null || focalLengthMm <= 0f) return null
        if (sensorPhysicalWidthMm == null || sensorPhysicalWidthMm <= 0.5f) return null
        // 35mm full-frame horizontal width is 36.0 mm
        return (focalLengthMm * (36.0f / sensorPhysicalWidthMm))
    }

    fun classifyLensType(
        focalLengthMm: Float?,
        equivalent35mm: Float?,
        minFocusDistanceDiopters: Float?,
        afModes: List<Int>,
        facing: LensFacing,
        peerEquivalentFocals: List<Float>
    ): LensType {
        if (facing == LensFacing.FRONT) {
            return if (equivalent35mm != null && equivalent35mm < 21f) LensType.ULTRA_WIDE else LensType.WIDE
        }

        // Dedicated macro lens: very short focus distance (>= 10 diopters => <= 10cm) and macro/manual focus
        if (minFocusDistanceDiopters != null && minFocusDistanceDiopters >= 10.5f &&
            (afModes.contains(AF_MODE_MACRO) || focalLengthMm != null && focalLengthMm < 3.5f)
        ) {
            return LensType.MACRO
        }

        val eq = equivalent35mm
        if (eq != null) {
            return when {
                eq < 20.5f -> LensType.ULTRA_WIDE
                eq > 42.0f -> LensType.TELEPHOTO
                else -> LensType.WIDE
            }
        }

        // Fallback heuristic using raw focal length across multi-cam group when sensor physical size missing
        if (focalLengthMm != null && peerEquivalentFocals.isEmpty()) {
            return when {
                focalLengthMm <= 2.6f -> LensType.ULTRA_WIDE
                focalLengthMm >= 7.5f -> LensType.TELEPHOTO
                else -> LensType.WIDE
            }
        }
        return LensType.WIDE
    }

    fun computeOpticalZoomStops(
        primaryWideLens: LensCapability?,
        backLenses: List<LensCapability>,
        zoomRange: FloatRangeBounds
    ): List<Float> {
        val wideEq = primaryWideLens?.equivalentFocalLengthMm
            ?: primaryWideLens?.focalLengthMm?.let { it * 5.0f }
        if (wideEq == null || wideEq <= 0f || backLenses.isEmpty()) {
            return buildList {
                if (zoomRange.min < 0.9f) add((zoomRange.min * 10f).roundToInt() / 10f)
                add(1f)
                if (zoomRange.max >= 2f) add(2f)
            }.distinct().sorted()
        }

        val stops = mutableSetOf<Float>()
        stops.add(1f)
        backLenses.forEach { lens ->
            val lensEq = lens.equivalentFocalLengthMm ?: lens.focalLengthMm?.let { it * 5.0f }
            if (lensEq != null && lensEq > 0f && lens.lensType != LensType.MACRO) {
                val ratio = ((lensEq / wideEq) * 10f).roundToInt() / 10f
                val clamped = ratio.coerceIn(zoomRange.min, zoomRange.max)
                if (clamped >= 0.4f && clamped <= 15f) {
                    stops.add(clamped)
                }
            }
        }
        if (zoomRange.min < 0.85f && stops.none { it < 0.9f }) {
            stops.add((zoomRange.min * 10f).roundToInt() / 10f)
        }
        return stops.toList().sorted()
    }

    fun mapLens(
        input: RawCameraCharacteristicsInput,
        peerEquivalentFocals: List<Float> = emptyList()
    ): LensCapability {
        val hardwareLevel = mapHardwareLevel(input.hardwareLevelCode)
        val facing = mapFacing(input.lensFacingCode)
        val primaryFocal = input.focalLengthsMm.firstOrNull()
        val equivalentFocal = computeEquivalent35mmFocalLength(primaryFocal, input.sensorPhysicalWidthMm)
        val lensType = classifyLensType(
            focalLengthMm = primaryFocal,
            equivalent35mm = equivalentFocal,
            minFocusDistanceDiopters = input.minFocusDistanceDiopters,
            afModes = input.afModes,
            facing = facing,
            peerEquivalentFocals = peerEquivalentFocals
        )

        val notes = mutableListOf<String>()
        if (hardwareLevel == HardwareLevel.LEGACY) {
            notes.add("LEGACY hardware level limits manual Camera2 controls.")
        }

        val hasManualSensorCap = input.capabilities.contains(CAPABILITY_MANUAL_SENSOR)
        val hasAeOff = input.aeModes.contains(AE_MODE_OFF)
        val hasIsoAndExposureKeys =
            (input.requestKeyNames.contains(KEY_SENSOR_SENSITIVITY) &&
                input.requestKeyNames.contains(KEY_SENSOR_EXPOSURE_TIME)) ||
                hasManualSensorCap
        val supportsManualExposure = hardwareLevel != HardwareLevel.LEGACY &&
            hasAeOff &&
            hasIsoAndExposureKeys &&
            input.isoRange != null &&
            input.exposureTimeNsRange != null

        if (!supportsManualExposure) {
            notes.add("Manual ISO/Shutter unavailable; AE runs automatically.")
        }

        val hasAfOff = input.afModes.contains(AF_MODE_OFF)
        val hasFocusKey = input.requestKeyNames.contains(KEY_LENS_FOCUS_DISTANCE) || hasManualSensorCap
        val minFocus = input.minFocusDistanceDiopters
        val supportsManualFocus = hardwareLevel != HardwareLevel.LEGACY &&
            hasAfOff &&
            hasFocusKey &&
            minFocus != null &&
            minFocus > 0f

        if (!supportsManualFocus) {
            notes.add("Manual focus distance unsupported on this lens.")
        }

        val hasAwbOff = input.awbModes.contains(AWB_MODE_OFF)
        val hasCcKeys = input.requestKeyNames.contains(KEY_COLOR_CORRECTION_GAINS) ||
            input.requestKeyNames.contains(KEY_COLOR_CORRECTION_TRANSFORM) ||
            input.capabilities.contains(CAPABILITY_MANUAL_POST_PROCESSING)
        val supportsKelvinWb = hardwareLevel != HardwareLevel.LEGACY && hasAwbOff && hasCcKeys
        if (!supportsKelvinWb) {
            notes.add("Manual Kelvin color correction unsupported; preset/auto WB active.")
        }

        val supportsRaw = input.capabilities.contains(CAPABILITY_RAW) && input.rawSizes.isNotEmpty()
        val supportsHeif = input.heifSizes.isNotEmpty()
        val zoomRange = input.zoomRatioRange ?: FloatRangeBounds(1f, 1f)

        val labelPrefix = when (facing) {
            LensFacing.FRONT -> "Front"
            LensFacing.BACK -> when (lensType) {
                LensType.ULTRA_WIDE -> "Ultra-Wide"
                LensType.WIDE -> "Main Wide"
                LensType.TELEPHOTO -> "Telephoto"
                LensType.MACRO -> "Macro"
                LensType.UNKNOWN -> "Rear"
            }
            LensFacing.EXTERNAL -> "External"
        }
        val focalSuffix = equivalentFocal?.let { " ${it.roundToInt()}mm" }
            ?: primaryFocal?.let { " ${"%.1f".format(it)}mm" }
            ?: ""

        return LensCapability(
            id = input.cameraId,
            logicalCameraId = input.logicalCameraId,
            isPhysical = input.isPhysical,
            label = "$labelPrefix$focalSuffix",
            facing = facing,
            lensType = lensType,
            hardwareLevel = hardwareLevel,
            focalLengthMm = primaryFocal,
            equivalentFocalLengthMm = equivalentFocal,
            apertureFNumber = input.aperturesF.firstOrNull(),
            minFocusDistanceDiopters = minFocus,
            hyperFocalDistanceDiopters = input.hyperFocalDistanceDiopters,
            zoomRatioRange = zoomRange,
            opticalZoomStops = listOf(1f),
            isoRange = input.isoRange,
            exposureTimeNsRange = input.exposureTimeNsRange,
            evCompensationRange = input.evCompensationRange,
            evCompensationStep = input.evCompensationStep,
            supportsManualExposure = supportsManualExposure,
            supportsManualFocus = supportsManualFocus,
            supportsKelvinWhiteBalance = supportsKelvinWb,
            supportsRawSensor = supportsRaw,
            supportsHeif = supportsHeif,
            supportsFlash = input.flashAvailable,
            supportsOis = input.oisModes.any { it != 0 },
            supportsEdgeMode = input.requestKeyNames.contains(KEY_EDGE_MODE) || input.edgeModes.isNotEmpty(),
            supportsNoiseReductionMode = input.requestKeyNames.contains(KEY_NOISE_REDUCTION_MODE) ||
                input.noiseReductionModes.isNotEmpty(),
            supportedAfModes = input.afModes,
            supportedAeModes = input.aeModes,
            supportedAwbModes = input.awbModes,
            jpegSizes = input.jpegSizes.sortedByDescending { it.width * it.height },
            heifSizes = input.heifSizes.sortedByDescending { it.width * it.height },
            rawSizes = input.rawSizes.sortedByDescending { it.width * it.height },
            supportedRequestKeys = input.requestKeyNames.sorted(),
            notes = notes
        )
    }

    fun mapDeviceCapabilities(
        inputs: List<RawCameraCharacteristicsInput>,
        manufacturer: String,
        model: String,
        osVersion: String,
        sdkInt: Int,
        timestampIso: String
    ): CameraDeviceCapabilities {
        val expandedInputs = mutableListOf<RawCameraCharacteristicsInput>()
        inputs.forEach { logical ->
            if (logical.physicalChildren.isNotEmpty()) {
                // Keep physical lenses AND preserve logical wide fallback info if physical lacks zoom range
                logical.physicalChildren.forEach { phys ->
                    expandedInputs.add(
                        phys.copy(
                            logicalCameraId = logical.cameraId,
                            isPhysical = true,
                            zoomRatioRange = phys.zoomRatioRange ?: logical.zoomRatioRange,
                            flashAvailable = phys.flashAvailable || logical.flashAvailable
                        )
                    )
                }
            } else {
                expandedInputs.add(logical)
            }
        }

        val eqFocals = expandedInputs.mapNotNull {
            computeEquivalent35mmFocalLength(it.focalLengthsMm.firstOrNull(), it.sensorPhysicalWidthMm)
        }
        val rawMappedLenses = expandedInputs.map { mapLens(it, eqFocals) }

        val backLenses = rawMappedLenses.filter { it.facing == LensFacing.BACK }
        val primaryBack = backLenses.firstOrNull { it.lensType == LensType.WIDE } ?: backLenses.firstOrNull()
        val primaryFront = rawMappedLenses.firstOrNull { it.facing == LensFacing.FRONT }

        val backOpticalStops = computeOpticalZoomStops(
            primaryWideLens = primaryBack,
            backLenses = backLenses,
            zoomRange = primaryBack?.zoomRatioRange ?: FloatRangeBounds(1f, 1f)
        )

        val finalizedLenses = rawMappedLenses.map { lens ->
            if (lens.facing == LensFacing.BACK) {
                lens.copy(opticalZoomStops = backOpticalStops)
            } else {
                lens
            }
        }

        val overallLevel = finalizedLenses
            .map { it.hardwareLevel }
            .maxByOrNull { levelPriority(it) }
            ?: HardwareLevel.UNKNOWN

        val deviceNotes = mutableListOf<String>()
        if (finalizedLenses.isEmpty()) {
            deviceNotes.add("No Camera2 camera devices detected on this hardware.")
        } else {
            deviceNotes.add("Detected ${finalizedLenses.size} lens stream(s) across ${inputs.size} logical camera(s).")
            if (overallLevel == HardwareLevel.LEGACY || overallLevel == HardwareLevel.LIMITED) {
                deviceNotes.add("Hardware level ${overallLevel.name}: unsupported manual parameters remain honestly locked in AUTO.")
            }
        }

        return CameraDeviceCapabilities(
            generatedAtIso = timestampIso,
            deviceModel = model,
            manufacturer = manufacturer,
            osVersion = osVersion,
            sdkInt = sdkInt,
            hardwareLevel = overallLevel,
            cameraAccessAvailable = finalizedLenses.isNotEmpty(),
            primaryBackCameraId = primaryBack?.logicalCameraId ?: primaryBack?.id,
            primaryFrontCameraId = primaryFront?.logicalCameraId ?: primaryFront?.id,
            lenses = finalizedLenses,
            supportsRawDng = finalizedLenses.any { it.supportsRawSensor },
            supportsHeif = finalizedLenses.any { it.supportsHeif },
            supportsManualExposure = finalizedLenses.any { it.supportsManualExposure },
            supportsManualFocus = finalizedLenses.any { it.supportsManualFocus },
            supportsKelvinWhiteBalance = finalizedLenses.any { it.supportsKelvinWhiteBalance },
            supportsExposureCompensation = finalizedLenses.any {
                val r = it.evCompensationRange
                r != null && r.min < r.max
            },
            supportsFlash = finalizedLenses.any { it.supportsFlash },
            notes = deviceNotes
        )
    }

    fun toCapabilityReport(capabilities: CameraDeviceCapabilities): DeviceCapabilityReport {
        val summaries = capabilities.lenses.map { lens ->
            ReportLensSummary(
                id = lens.id,
                label = lens.label,
                facing = lens.facing,
                type = lens.lensType,
                focalLengthMm = lens.focalLengthMm,
                minFocusDistanceDiopters = lens.minFocusDistanceDiopters,
                isoRange = lens.isoRange?.let { listOf(it.min, it.max) },
                exposureNsRange = lens.exposureTimeNsRange?.let { listOf(it.min, it.max) }
            )
        }
        return DeviceCapabilityReport(
            generatedAt = capabilities.generatedAtIso,
            platform = "android-native",
            userAgentOrModel = "${capabilities.manufacturer} ${capabilities.deviceModel}".trim(),
            osVersion = "Android ${capabilities.osVersion} (API ${capabilities.sdkInt})",
            cameraAccessAvailable = capabilities.cameraAccessAvailable,
            hardwareLevel = capabilities.hardwareLevel,
            supportsRawDng = capabilities.supportsRawDng,
            supportsHeif = capabilities.supportsHeif,
            supportsManualExposure = capabilities.supportsManualExposure,
            supportsManualFocus = capabilities.supportsManualFocus,
            supportsKelvinWhiteBalance = capabilities.supportsKelvinWhiteBalance,
            supportsExposureCompensation = capabilities.supportsExposureCompensation,
            supportsImageCapture = capabilities.cameraAccessAvailable,
            lenses = summaries,
            notes = capabilities.notes,
            detailedCapabilities = capabilities
        )
    }

    private fun levelPriority(level: HardwareLevel): Int = when (level) {
        HardwareLevel.LEVEL_3 -> 5
        HardwareLevel.FULL -> 4
        HardwareLevel.LIMITED -> 3
        HardwareLevel.EXTERNAL -> 2
        HardwareLevel.LEGACY -> 1
        HardwareLevel.UNKNOWN -> 0
    }
}
