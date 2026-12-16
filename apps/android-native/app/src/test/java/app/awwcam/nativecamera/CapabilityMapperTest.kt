package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.CameraDeviceCapabilities
import app.awwcam.nativecamera.camera.capabilities.FloatRangeBounds
import app.awwcam.nativecamera.camera.capabilities.HardwareLevel
import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.capabilities.LensType
import app.awwcam.nativecamera.camera.capabilities.LongRangeBounds
import app.awwcam.nativecamera.camera.capabilities.RawCameraCharacteristicsInput
import app.awwcam.nativecamera.camera.capabilities.StreamSize
import app.awwcam.nativecamera.camera.controller.LensBindingPlanner
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CapabilityMapperTest {

    private fun backInput(
        id: String,
        logicalId: String = id,
        physical: Boolean = false,
        focalLengthMm: Float = 6.8f,
        sensorWidthMm: Float = 9.6f,
        apertureF: Float = 1.8f,
        capabilities: List<Int> = emptyList(),
        zoomRatioRange: FloatRangeBounds? = null,
        children: List<RawCameraCharacteristicsInput> = emptyList()
    ): RawCameraCharacteristicsInput = RawCameraCharacteristicsInput(
        cameraId = id,
        logicalCameraId = logicalId,
        isPhysical = physical,
        hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
        lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
        focalLengthsMm = listOf(focalLengthMm),
        sensorPhysicalWidthMm = sensorWidthMm,
        aperturesF = listOf(apertureF),
        capabilities = capabilities,
        zoomRatioRange = zoomRatioRange,
        jpegSizes = listOf(StreamSize(4000, 3000)),
        physicalChildren = children
    )

    private fun frontInput(id: String): RawCameraCharacteristicsInput = RawCameraCharacteristicsInput(
        cameraId = id,
        hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_FULL,
        lensFacingCode = CameraCapabilityMapper.LENS_FACING_FRONT,
        focalLengthsMm = listOf(2.8f),
        sensorPhysicalWidthMm = 4.2f,
        aperturesF = listOf(2.2f),
        jpegSizes = listOf(StreamSize(3264, 2448))
    )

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

    @Test
    fun `standalone and physical child duplicates collapse into one selectable lens each`() {
        val ultraWideChild = backInput(
            id = "2",
            logicalId = "0",
            physical = true,
            focalLengthMm = 1.9f,
            sensorWidthMm = 4.8f
        )
        val mainWideChild = backInput(
            id = "3",
            logicalId = "0",
            physical = true,
            focalLengthMm = 6.8f,
            sensorWidthMm = 9.6f
        )
        val teleChild = backInput(
            id = "4",
            logicalId = "0",
            physical = true,
            focalLengthMm = 11.0f,
            sensorWidthMm = 5.2f
        )
        val logicalBack = backInput(
            id = "0",
            capabilities = listOf(CameraCapabilityMapper.CAPABILITY_LOGICAL_MULTI_CAMERA),
            zoomRatioRange = FloatRangeBounds(0.6f, 30f),
            children = listOf(ultraWideChild, mainWideChild, teleChild)
        )
        val standaloneUltra = ultraWideChild.copy(logicalCameraId = "2", isPhysical = false)
        val standaloneMain = mainWideChild.copy(logicalCameraId = "3", isPhysical = false)
        val standaloneTele = teleChild.copy(logicalCameraId = "4", isPhysical = false)

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(standaloneUltra, logicalBack, standaloneMain, standaloneTele, frontInput("1")),
            manufacturer = "TestOEM",
            model = "DedupPhone",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(4, caps.lenses.size)
        assertEquals(setOf("1", "2", "3", "4"), caps.lenses.map { it.id }.toSet())
        assertEquals(4, caps.lenses.map { it.label }.toSet().size)
        val physicalLenses = caps.lenses.filter { it.id != "1" }
        assertTrue(physicalLenses.all { it.isPhysical })
        assertTrue(physicalLenses.all { it.logicalCameraId == "0" })
        assertTrue(physicalLenses.all { it.zoomRatioRange.max == 30f })
        assertEquals("0", caps.primaryBackCameraId)
        // Main wide is ordered first among back lenses.
        assertEquals("3", caps.lenses.first { it.facing == LensFacing.BACK }.id)
    }

    @Test
    fun `standalone cameras stay selectable when physical camera ids are empty`() {
        val logicalBackWithoutChildren = backInput(
            id = "0",
            capabilities = listOf(CameraCapabilityMapper.CAPABILITY_LOGICAL_MULTI_CAMERA),
            focalLengthMm = 6.8f,
            sensorWidthMm = 9.6f
        )
        val standaloneWide = backInput(
            id = "20",
            focalLengthMm = 1.9f,
            sensorWidthMm = 4.8f
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(logicalBackWithoutChildren, standaloneWide, frontInput("1")),
            manufacturer = "Samsung",
            model = "SM-S928B",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(3, caps.lenses.size)
        val logicalLens = caps.findLens("0")
        val standaloneLens = caps.findLens("20")
        assertEquals("0", logicalLens?.id)
        assertFalse(logicalLens?.isPhysical == true)
        assertEquals("20", standaloneLens?.id)
        assertFalse(standaloneLens?.isPhysical == true)
        assertEquals(LensType.ULTRA_WIDE, standaloneLens?.lensType)
        assertEquals(3, caps.lenses.map { it.label }.toSet().size)
    }

    @Test
    fun `invalid physical children do not drop the logical camera`() {
        val logicalBack = backInput(
            id = "0",
            capabilities = listOf(CameraCapabilityMapper.CAPABILITY_LOGICAL_MULTI_CAMERA),
            children = listOf(
                RawCameraCharacteristicsInput(
                    cameraId = "",
                    hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
                    lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK
                )
            )
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(logicalBack),
            manufacturer = "TestOEM",
            model = "FallbackPhone",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(1, caps.lenses.size)
        assertEquals("0", caps.lenses.single().id)
        assertFalse(caps.lenses.single().isPhysical)
    }

    @Test
    fun `duplicate lens specs receive unique labels`() {
        val duplicateInputs = listOf(
            backInput(id = "2", focalLengthMm = 6.8f, sensorWidthMm = 9.6f, apertureF = 1.8f),
            backInput(id = "3", focalLengthMm = 6.8f, sensorWidthMm = 9.6f, apertureF = 1.8f),
            backInput(id = "4", focalLengthMm = 6.8f, sensorWidthMm = 9.6f, apertureF = 1.8f)
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = duplicateInputs,
            manufacturer = "TestOEM",
            model = "TripleWide",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(3, caps.lenses.size)
        assertEquals(3, caps.lenses.map { it.label }.toSet().size)
        assertTrue(caps.lenses.all { it.label.startsWith("Main Wide") })
    }

    @Test
    fun `findLens logical id and primary selection prefer main wide over list order`() {
        val ultraWideBack = LensCapability(
            id = "2",
            logicalCameraId = "0",
            isPhysical = true,
            label = "Ultra-Wide 14mm",
            facing = LensFacing.BACK,
            lensType = LensType.ULTRA_WIDE,
            hardwareLevel = HardwareLevel.LEVEL_3,
            equivalentFocalLengthMm = 14f
        )
        val mainWideBack = LensCapability(
            id = "3",
            logicalCameraId = "0",
            isPhysical = true,
            label = "Main Wide 26mm",
            facing = LensFacing.BACK,
            lensType = LensType.WIDE,
            hardwareLevel = HardwareLevel.LEVEL_3,
            equivalentFocalLengthMm = 26f
        )
        val ultraWideFront = LensCapability(
            id = "5",
            logicalCameraId = "1",
            isPhysical = true,
            label = "Front 14mm",
            facing = LensFacing.FRONT,
            lensType = LensType.ULTRA_WIDE,
            hardwareLevel = HardwareLevel.FULL,
            equivalentFocalLengthMm = 14f
        )
        val mainFront = LensCapability(
            id = "6",
            logicalCameraId = "1",
            isPhysical = true,
            label = "Front 26mm",
            facing = LensFacing.FRONT,
            lensType = LensType.WIDE,
            hardwareLevel = HardwareLevel.FULL,
            equivalentFocalLengthMm = 26f
        )
        val caps = CameraDeviceCapabilities(
            generatedAtIso = "2026-12-13T12:00:00Z",
            deviceModel = "Unordered",
            manufacturer = "TestOEM",
            osVersion = "15",
            sdkInt = 35,
            hardwareLevel = HardwareLevel.LEVEL_3,
            cameraAccessAvailable = true,
            lenses = listOf(ultraWideBack, ultraWideFront, mainWideBack, mainFront)
        )

        assertEquals("3", caps.findLens("0")?.id)
        assertEquals("6", caps.findLens("1")?.id)
        assertEquals("2", caps.findLens("2")?.id)
        assertEquals("3", caps.findLens(null)?.id)
        assertEquals("3", caps.primaryLensForFacing(LensFacing.BACK)?.id)
        assertEquals("6", caps.primaryLensForFacing(LensFacing.FRONT)?.id)
    }

    @Test
    fun `physical children inherit logical facing when child omits it`() {
        val childWithoutFacing = RawCameraCharacteristicsInput(
            cameraId = "7",
            hardwareLevelCode = null,
            lensFacingCode = null,
            focalLengthsMm = listOf(2.8f),
            sensorPhysicalWidthMm = 4.2f,
            aperturesF = listOf(2.2f),
            jpegSizes = listOf(StreamSize(3264, 2448))
        )
        val logicalFront = RawCameraCharacteristicsInput(
            cameraId = "1",
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_FULL,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_FRONT,
            focalLengthsMm = listOf(2.8f),
            sensorPhysicalWidthMm = 4.2f,
            aperturesF = listOf(2.2f),
            jpegSizes = listOf(StreamSize(3264, 2448)),
            physicalChildren = listOf(childWithoutFacing)
        )

        val caps = CameraCapabilityMapper.mapDeviceCapabilities(
            inputs = listOf(logicalFront),
            manufacturer = "TestOEM",
            model = "FrontMulti",
            osVersion = "15",
            sdkInt = 35,
            timestampIso = "2026-12-13T12:00:00Z"
        )

        assertEquals(1, caps.lenses.size)
        val lens = caps.lenses.single()
        assertEquals("7", lens.id)
        assertEquals(LensFacing.FRONT, lens.facing)
        assertEquals("1", lens.logicalCameraId)
        assertTrue(lens.isPhysical)
        assertEquals(HardwareLevel.FULL, lens.hardwareLevel)
    }

    @Test
    fun `binding plan routes physical lens through logical parent and falls back safely`() {
        val physicalLens = LensCapability(
            id = "3",
            logicalCameraId = "0",
            isPhysical = true,
            label = "Main Wide 26mm",
            facing = LensFacing.BACK,
            lensType = LensType.WIDE,
            hardwareLevel = HardwareLevel.LEVEL_3
        )

        val modernPlan = LensBindingPlanner.buildPlan(physicalLens, sdkInt = 35)
        assertEquals(3, modernPlan.attempts.size)
        assertEquals("0", modernPlan.attempts[0].cameraId)
        assertEquals("3", modernPlan.attempts[0].physicalCameraId)
        assertEquals(LensFacing.BACK, modernPlan.attempts[0].facing)
        assertEquals("0", modernPlan.attempts[1].cameraId)
        assertNull(modernPlan.attempts[1].physicalCameraId)
        assertNull(modernPlan.attempts[2].cameraId)
        assertNull(modernPlan.attempts[2].physicalCameraId)

        val oldPlan = LensBindingPlanner.buildPlan(physicalLens, sdkInt = 27)
        assertEquals(2, oldPlan.attempts.size)
        assertTrue(oldPlan.attempts.none { it.physicalCameraId != null })
        assertEquals("0", oldPlan.attempts.first().cameraId)

        val standaloneLens = physicalLens.copy(id = "20", logicalCameraId = "20", isPhysical = false)
        val standalonePlan = LensBindingPlanner.buildPlan(standaloneLens, sdkInt = 35)
        assertTrue(standalonePlan.attempts.none { it.physicalCameraId != null })
        assertEquals("20", standalonePlan.attempts.first().cameraId)

        val rawTarget = LensBindingPlanner.primaryCaptureTarget(physicalLens, sdkInt = 35)
        assertEquals("0", rawTarget.cameraId)
        assertEquals("3", rawTarget.physicalCameraId)
    }
}
