package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.capabilities.HardwareLevel
import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.capabilities.LensType
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.PresetCatalog
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ProControlResolver
import app.awwcam.nativecamera.procontrols.ProControlRuntimeState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ProControlResolverTest {

    @Test
    fun `unsupported manual controls resolve to Unavailable with honest reason`() {
        val limitedLens = LensCapability(
            id = "0",
            logicalCameraId = "0",
            isPhysical = false,
            label = "Main Wide",
            facing = LensFacing.BACK,
            lensType = LensType.WIDE,
            hardwareLevel = HardwareLevel.LIMITED,
            evCompensationRange = IntRangeBounds(-6, 6),
            supportsManualExposure = false,
            supportsManualFocus = false,
            supportsKelvinWhiteBalance = false,
            supportsRawSensor = false,
            supportsHeif = false,
            supportsFlash = false
        )

        val layout = PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        val resolved = ProControlResolver.resolveAll(layout, limitedLens, listOf(limitedLens))

        val iso = resolved.first { it.id == ProControlId.ISO }
        val shutter = resolved.first { it.id == ProControlId.SHUTTER_SPEED }
        val focusDist = resolved.first { it.id == ProControlId.MANUAL_FOCUS_DISTANCE }
        val kelvin = resolved.first { it.id == ProControlId.WB_KELVIN }
        val flash = resolved.first { it.id == ProControlId.FLASH_MODE }
        val ev = resolved.first { it.id == ProControlId.EV_COMPENSATION }

        assertTrue(iso.availability is ControlAvailability.Unavailable)
        assertTrue(shutter.availability is ControlAvailability.Unavailable)
        assertTrue(focusDist.availability is ControlAvailability.Unavailable)
        assertTrue(kelvin.availability is ControlAvailability.Unavailable)
        assertTrue(flash.availability is ControlAvailability.Unavailable)
        assertTrue(ev.availability is ControlAvailability.Available)
        assertEquals("N/A", iso.modeBadge)
    }

    @Test
    fun `beginner layout hides advanced controls and manual badges reflect runtime state`() {
        val fullLens = LensCapability(
            id = "0",
            logicalCameraId = "0",
            isPhysical = false,
            label = "Pro Wide",
            facing = LensFacing.BACK,
            lensType = LensType.WIDE,
            hardwareLevel = HardwareLevel.FULL,
            isoRange = IntRangeBounds(50, 6400),
            evCompensationRange = IntRangeBounds(-8, 8),
            minFocusDistanceDiopters = 10f,
            supportsManualExposure = true,
            supportsManualFocus = true,
            supportsKelvinWhiteBalance = true,
            supportsRawSensor = true,
            supportsFlash = true
        )

        val beginnerResolved = ProControlResolver.resolveAll(
            PresetCatalog.forPreset(ControlPresetId.BEGINNER),
            fullLens,
            listOf(fullLens)
        )
        assertFalse(beginnerResolved.first { it.id == ProControlId.ISO }.isVisibleInTray)
        assertTrue(beginnerResolved.first { it.id == ProControlId.EV_COMPENSATION }.isVisibleInTray)

        val proManualResolved = ProControlResolver.resolveAll(
            PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL),
            fullLens,
            listOf(fullLens),
            ProControlRuntimeState(isManualExposureActive = true, isManualFocusActive = true)
        )
        assertEquals("MAN", proManualResolved.first { it.id == ProControlId.ISO }.modeBadge)
        assertEquals("MF", proManualResolved.first { it.id == ProControlId.MANUAL_FOCUS_DISTANCE }.modeBadge)
        assertTrue(proManualResolved.first { it.id == ProControlId.EV_COMPENSATION }.availability is ControlAvailability.AutoOnly)
    }
}
