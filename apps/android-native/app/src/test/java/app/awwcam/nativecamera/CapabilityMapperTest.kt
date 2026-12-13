package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.FloatRangeBounds
import app.awwcam.nativecamera.camera.capabilities.HardwareLevel
import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.capabilities.LensType
import app.awwcam.nativecamera.camera.capabilities.LongRangeBounds
import app.awwcam.nativecamera.camera.capabilities.RawCameraCharacteristicsInput
import app.awwcam.nativecamera.camera.capabilities.StreamSize
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CapabilityMapperTest {

    @Test
    fun `legacy hardware never falsely claims manual exposure or focus`() {
        val legacyInput = RawCameraCharacteristicsInput(
            cameraId = "0",
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_LEGACY,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            focalLengthsMm = listOf(4.2f),
            sensorPhysicalWidthMm = 5.6f,
            isoRange = IntRangeBounds(100, 1600),
            exposureTimeNsRange = LongRangeBounds(100_000L, 100_000_000L),
            aeModes = listOf(CameraCapabilityMapper.AE_MODE_OFF, CameraCapabilityMapper.AE_MODE_ON),
            afModes = listOf(CameraCapabilityMapper.AF_MODE_OFF, CameraCapabilityMapper.AF_MODE_AUTO),
            awbModes = listOf(CameraCapabilityMapper.AWB_MODE_OFF, CameraCapabilityMapper.AWB_MODE_AUTO),
            minFocusDistanceDiopters = 10f,
            requestKeyNames = setOf(
                CameraCapabilityMapper.KEY_SENSOR_SENSITIVITY,
                CameraCapabilityMapper.KEY_SENSOR_EXPOSURE_TIME,
                CameraCapabilityMapper.KEY_LENS_FOCUS_DISTANCE,
                CameraCapabilityMapper.KEY_COLOR_CORRECTION_GAINS
            ),
            jpegSizes = listOf(StreamSize(4000, 3000))
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(legacyInput),
            manufacturer = "TestOEM",
            model = "BudgetPhone",
            osVersion = "14",
            sdkInt = 34,
            timestampIso = "2026-12-13T00:00:00Z"
        )

        assertEquals(HardwareLevel.LEGACY, caps.hardwareLevel)
        assertFalse(caps.supportsManualExposure)
        assertFalse(caps.supportsManualFocus)
        assertFalse(caps.supportsKelvinWhiteBalance)
        assertFalse(caps.supportsRawDng)
    }

    @Test
    fun `level 3 multi-camera maps physical lenses optical zoom stops and raw capability accurately`() {
        val ultraWide = RawCameraCharacteristicsInput(
            cameraId = "2",
            logicalCameraId = "0",
            isPhysical = true,
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            focalLengthsMm = listOf(1.9f),
            sensorPhysicalWidthMm = 4.8f, // eq ~14.2mm -> ULTRA_WIDE
            minFocusDistanceDiopters = 5f,
            aeModes = listOf(CameraCapabilityMapper.AE_MODE_ON),
            afModes = listOf(CameraCapabilityMapper.AF_MODE_AUTO),
            awbModes = listOf(CameraCapabilityMapper.AWB_MODE_AUTO),
            jpegSizes = listOf(StreamSize(4000, 3000))
        )

        val mainWide = RawCameraCharacteristicsInput(
            cameraId = "3",
            logicalCameraId = "0",
            isPhysical = true,
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            focalLengthsMm = listOf(6.8f),
            sensorPhysicalWidthMm = 9.6f, // eq ~25.5mm -> WIDE
            minFocusDistanceDiopters = 8f,
            isoRange = IntRangeBounds(50, 12800),
            exposureTimeNsRange = LongRangeBounds(10_000L, 30_000_000_000L),
            evCompensationRange = IntRangeBounds(-12, 12),
            evCompensationStep = 0.25f,
            aeModes = listOf(CameraCapabilityMapper.AE_MODE_OFF, CameraCapabilityMapper.AE_MODE_ON),
            afModes = listOf(CameraCapabilityMapper.AF_MODE_OFF, CameraCapabilityMapper.AF_MODE_AUTO),
            awbModes = listOf(CameraCapabilityMapper.AWB_MODE_OFF, CameraCapabilityMapper.AWB_MODE_AUTO),
            capabilities = listOf(
                CameraCapabilityMapper.CAPABILITY_MANUAL_SENSOR,
                CameraCapabilityMapper.CAPABILITY_MANUAL_POST_PROCESSING,
                CameraCapabilityMapper.CAPABILITY_RAW
            ),
            requestKeyNames = setOf(
                CameraCapabilityMapper.KEY_SENSOR_SENSITIVITY,
                CameraCapabilityMapper.KEY_SENSOR_EXPOSURE_TIME,
                CameraCapabilityMapper.KEY_LENS_FOCUS_DISTANCE,
                CameraCapabilityMapper.KEY_COLOR_CORRECTION_GAINS
            ),
            flashAvailable = true,
            zoomRatioRange = FloatRangeBounds(0.6f, 30f),
            jpegSizes = listOf(StreamSize(4000, 3000)),
            heifSizes = listOf(StreamSize(4000, 3000)),
            rawSizes = listOf(StreamSize(4000, 3000))
        )

        val tele = RawCameraCharacteristicsInput(
            cameraId = "4",
            logicalCameraId = "0",
            isPhysical = true,
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            focalLengthsMm = listOf(11.0f),
            sensorPhysicalWidthMm = 5.2f, // eq ~76mm -> TELEPHOTO (~3.0x)
            minFocusDistanceDiopters = 1.5f,
            aeModes = listOf(CameraCapabilityMapper.AE_MODE_OFF, CameraCapabilityMapper.AE_MODE_ON),
            afModes = listOf(CameraCapabilityMapper.AF_MODE_OFF, CameraCapabilityMapper.AF_MODE_AUTO),
            awbModes = listOf(CameraCapabilityMapper.AWB_MODE_AUTO),
            jpegSizes = listOf(StreamSize(4000, 3000))
        )

        val front = RawCameraCharacteristicsInput(
            cameraId = "1",
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_FULL,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_FRONT,
            focalLengthsMm = listOf(2.8f),
            sensorPhysicalWidthMm = 4.2f,
            aeModes = listOf(CameraCapabilityMapper.AE_MODE_ON),
            afModes = emptyList(),
            awbModes = listOf(CameraCapabilityMapper.AWB_MODE_AUTO),
            jpegSizes = listOf(StreamSize(3264, 2448))
        )

        val logicalBack = RawCameraCharacteristicsInput(
            cameraId = "0",
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            capabilities = listOf(CameraCapabilityMapper.CAPABILITY_LOGICAL_MULTI_CAMERA),
            zoomRatioRange = FloatRangeBounds(0.6f, 30f),
            flashAvailable = true,
            physicalChildren = listOf(ultraWide, mainWide, tele)
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(logicalBack, front),
            manufacturer = "Flagship",
            model = "UltraPro",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(HardwareLevel.LEVEL_3, caps.hardwareLevel)
        assertTrue(caps.supportsRawDng)
        assertTrue(caps.supportsHeif)
        assertTrue(caps.supportsManualExposure)
        assertTrue(caps.supportsManualFocus)
        assertTrue(caps.supportsKelvinWhiteBalance)
        assertTrue(caps.supportsExposureCompensation)
        assertEquals(4, caps.lenses.size)

        val mappedUw = caps.lenses.first { it.id == "2" }
        val mappedWide = caps.lenses.first { it.id == "3" }
        val mappedTele = caps.lenses.first { it.id == "4" }
        val mappedFront = caps.lenses.first { it.id == "1" }

        assertEquals(LensType.ULTRA_WIDE, mappedUw.lensType)
        assertEquals(LensType.WIDE, mappedWide.lensType)
        assertEquals(LensType.TELEPHOTO, mappedTele.lensType)
        assertEquals(LensFacing.FRONT, mappedFront.facing)
        assertTrue(mappedWide.opticalZoomStops.contains(0.6f))
        assertTrue(mappedWide.opticalZoomStops.contains(1.0f))
        assertTrue(mappedWide.opticalZoomStops.any { it >= 2.8f })

        val reportJson = CameraCapabilityMapper.toCapabilityReport(caps).toPrettyJson()
        assertTrue(reportJson.contains("\"platform\": \"android-native\""))
        assertTrue(reportJson.contains("\"supportsRawDng\": true"))
    }
}
