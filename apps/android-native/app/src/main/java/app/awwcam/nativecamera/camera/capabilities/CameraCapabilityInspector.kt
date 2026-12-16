package app.awwcam.nativecamera.camera.capabilities

import android.content.Context
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import java.time.Instant

class CameraCapabilityInspector(private val context: Context) {

    @Volatile
    private var cachedCapabilities: CameraDeviceCapabilities? = null

    fun inspect(forceRefresh: Boolean = false): CameraDeviceCapabilities {
        val cached = cachedCapabilities
        if (!forceRefresh && cached != null) return cached

        val timestamp = Instant.now().toString()
        val manager = context.getSystemService(CameraManager::class.java)
        if (manager == null) {
            return CameraCapabilityMapper.mapDeviceCapabilities(
                inputs = emptyList(),
                manufacturer = Build.MANUFACTURER,
                model = Build.MODEL,
                osVersion = Build.VERSION.RELEASE ?: "unknown",
                sdkInt = Build.VERSION.SDK_INT,
                timestampIso = timestamp
            ).also { cachedCapabilities = it }
        }

        val rawInputs = mutableListOf<RawCameraCharacteristicsInput>()
        val cameraIds = runCatching { manager.cameraIdList.toList() }.getOrDefault(emptyList())
        for (cameraId in cameraIds) {
            val chars = runCatching { manager.getCameraCharacteristics(cameraId) }.getOrNull() ?: continue
            val logicalInput = extractRawInput(
                cameraId = cameraId,
                logicalCameraId = cameraId,
                isPhysical = false,
                chars = chars
            )

            val physicalChildren = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                // Query physical IDs directly: some OEMs expose physical lenses without
                // advertising LOGICAL_MULTI_CAMERA consistently.
                val physicalIds = runCatching { chars.physicalCameraIds }.getOrDefault(emptySet())
                physicalIds.mapNotNull { physicalId ->
                    runCatching {
                        val physChars = manager.getCameraCharacteristics(physicalId)
                        extractRawInput(
                            cameraId = physicalId,
                            logicalCameraId = cameraId,
                            isPhysical = true,
                            chars = physChars
                        )
                    }.getOrNull()
                }
            } else {
                emptyList()
            }

            rawInputs.add(logicalInput.copy(physicalChildren = physicalChildren))
        }

        return CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = rawInputs,
            manufacturer = Build.MANUFACTURER,
            model = Build.MODEL,
            osVersion = Build.VERSION.RELEASE ?: "unknown",
            sdkInt = Build.VERSION.SDK_INT,
            timestampIso = timestamp
        ).also { cachedCapabilities = it }
    }

    fun generateReport(forceRefresh: Boolean = false): DeviceCapabilityReport {
        return CameraCapabilityMapper.toCapabilityReport(inspect(forceRefresh))
    }

    private fun extractRawInput(
        cameraId: String,
        logicalCameraId: String,
        isPhysical: Boolean,
        chars: CameraCharacteristics
    ): RawCameraCharacteristicsInput {
        val hwLevel = chars.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL)
        val facing = chars.get(CameraCharacteristics.LENS_FACING)
        val focalLengths = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.toList()
            ?: emptyList()
        val sensorSize = chars.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
        val apertures = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_APERTURES)?.toList()
            ?: emptyList()
        val minFocus = chars.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE)
        val hyperFocal = chars.get(CameraCharacteristics.LENS_INFO_HYPERFOCAL_DISTANCE)

        val isoRange = chars.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE)?.let {
            IntRangeBounds(it.lower, it.upper)
        }
        val expRange = chars.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE)?.let {
            LongRangeBounds(it.lower, it.upper)
        }
        val evRange = chars.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE)?.let {
            IntRangeBounds(it.lower, it.upper)
        }
        val evStep = chars.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP)?.toFloat() ?: 0.3333f

        val aeModes = chars.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_MODES)?.toList() ?: emptyList()
        val afModes = chars.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES)?.toList() ?: emptyList()
        val awbModes = chars.get(CameraCharacteristics.CONTROL_AWB_AVAILABLE_MODES)?.toList() ?: emptyList()
        val capabilities = chars.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)?.toList()
            ?: emptyList()
        val requestKeys = runCatching {
            chars.availableCaptureRequestKeys.map { it.name }.toSet()
        }.getOrDefault(emptySet())

        val flashAvailable = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        val oisModes = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_OPTICAL_STABILIZATION)?.toList()
            ?: emptyList()
        val edgeModes = chars.get(CameraCharacteristics.EDGE_AVAILABLE_EDGE_MODES)?.toList() ?: emptyList()
        val nrModes = chars.get(CameraCharacteristics.NOISE_REDUCTION_AVAILABLE_NOISE_REDUCTION_MODES)?.toList()
            ?: emptyList()

        val zoomRange = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            chars.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE)?.let {
                FloatRangeBounds(it.lower, it.upper)
            }
        } else {
            val maxDigital = chars.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM) ?: 1f
            FloatRangeBounds(1f, maxDigital.coerceAtLeast(1f))
        }

        val streamMap = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val jpegSizes = streamMap?.getOutputSizes(ImageFormat.JPEG)
            ?.map { StreamSize(it.width, it.height) }
            ?: emptyList()
        val heifSizes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching {
                streamMap?.getOutputSizes(ImageFormat.HEIC)?.map { StreamSize(it.width, it.height) }
            }.getOrNull() ?: emptyList()
        } else {
            emptyList()
        }
        val rawSizes = streamMap?.getOutputSizes(ImageFormat.RAW_SENSOR)
            ?.map { StreamSize(it.width, it.height) }
            ?: emptyList()

        return RawCameraCharacteristicsInput(
            cameraId = cameraId,
            logicalCameraId = logicalCameraId,
            isPhysical = isPhysical,
            hardwareLevelCode = hwLevel,
            lensFacingCode = facing,
            focalLengthsMm = focalLengths,
            sensorPhysicalWidthMm = sensorSize?.width,
            aperturesF = apertures,
            minFocusDistanceDiopters = minFocus,
            hyperFocalDistanceDiopters = hyperFocal,
            isoRange = isoRange,
            exposureTimeNsRange = expRange,
            evCompensationRange = evRange,
            evCompensationStep = evStep,
            aeModes = aeModes,
            afModes = afModes,
            awbModes = awbModes,
            capabilities = capabilities,
            requestKeyNames = requestKeys,
            flashAvailable = flashAvailable,
            oisModes = oisModes,
            edgeModes = edgeModes,
            noiseReductionModes = nrModes,
            zoomRatioRange = zoomRange,
            jpegSizes = jpegSizes,
            heifSizes = heifSizes,
            rawSizes = rawSizes
        )
    }
}
