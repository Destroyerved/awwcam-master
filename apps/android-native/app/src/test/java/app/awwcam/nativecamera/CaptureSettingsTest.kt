package app.awwcam.nativecamera

import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.capabilities.LongRangeBounds
import app.awwcam.nativecamera.camera.capabilities.CameraCapabilityMapper
import app.awwcam.nativecamera.camera.capabilities.RawCameraCharacteristicsInput
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureMath
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.CaptureOverrides
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.imaging.computational.DngCaptureSupport
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CaptureSettingsTest {

    private val lens: LensCapability = CameraCapabilityMapper.mapLens(
        RawCameraCharacteristicsInput(
            cameraId = "0",
            hardwareLevelCode = CameraCapabilityMapper.HW_LEVEL_3,
            lensFacingCode = CameraCapabilityMapper.LENS_FACING_BACK,
            minFocusDistanceDiopters = 10f,
            isoRange = IntRangeBounds(50, 3200),
            exposureTimeNsRange = LongRangeBounds(100_000L, 1_000_000_000L),
            aeModes = listOf(0, 1, 2, 3),
            afModes = listOf(0, 1, 4),
            awbModes = listOf(0, 1, 2, 5),
            capabilities = listOf(0, 1, 2, 3),
            edgeModes = listOf(0, 1, 2),
            noiseReductionModes = listOf(0, 1, 2)
        )
    )

    @Test
    fun `the flash button only offers what gives light`() {
        val withFlash = lens.copy(supportsFlash = true)
        assertEquals(FlashSetting.entries, FlashSetting.choices(withFlash, CaptureMode.PHOTO))
        assertEquals(listOf(FlashSetting.OFF, FlashSetting.TORCH), FlashSetting.choices(withFlash, CaptureMode.VIDEO))

        // The screen lights up selfies, so there is no lamp to leave on and nothing for a video.
        val selfie = lens.copy(supportsFlash = false, facing = LensFacing.FRONT)
        assertEquals(
            listOf(FlashSetting.OFF, FlashSetting.AUTO, FlashSetting.ON),
            FlashSetting.choices(selfie, CaptureMode.PHOTO)
        )
        assertTrue(FlashSetting.choices(selfie, CaptureMode.VIDEO).isEmpty())
        assertTrue(FlashSetting.choices(lens.copy(supportsFlash = false), CaptureMode.PHOTO).isEmpty())
        assertTrue(FlashSetting.choices(null, CaptureMode.PHOTO).isEmpty())
    }

    @Test
    fun `only one of HDR and low light can be on`() {
        val hdr = ActiveCameraParameters(nightMultiFrameEnabled = true).withHdr(true)
        assertTrue(hdr.hdrEnabled)
        assertFalse(hdr.nightMultiFrameEnabled)
        val lowLight = hdr.withLowLight(true)
        assertTrue(lowLight.nightMultiFrameEnabled)
        assertFalse(lowLight.hdrEnabled)
        assertTrue(lowLight.withHdr(false).nightMultiFrameEnabled)
    }

    @Test
    fun `automatic settings force nothing so flash and tap to focus keep working`() {
        assertEquals(CaptureOverrides(), CaptureOverrides.from(ActiveCameraParameters(), lens))
        for (flash in FlashSetting.entries) {
            val overrides = CaptureOverrides.from(ActiveCameraParameters(flashSetting = flash), lens)
            assertNull("Flash $flash must leave the AE mode to CameraX", overrides.aeMode)
        }
    }

    @Test
    fun `manual exposure is applied and kept inside the lens limits`() {
        val overrides = CaptureOverrides.from(
            ActiveCameraParameters(manualIso = 12_800, manualExposureTimeNs = 20_000_000L),
            lens
        )
        assertEquals(CaptureRequest.CONTROL_AE_MODE_OFF, overrides.aeMode)
        assertEquals(3200, overrides.iso)
        assertEquals(20_000_000L, overrides.exposureTimeNs)
    }

    @Test
    fun `manual focus and exposure lock are applied`() {
        val manual = CaptureOverrides.from(
            ActiveCameraParameters(focusMode = FocusModeSetting.MANUAL, manualFocusDiopters = 25f, aeLocked = true),
            lens
        )
        assertEquals(CaptureRequest.CONTROL_AF_MODE_OFF, manual.afMode)
        assertEquals(10f, manual.focusDistance!!, 0f)
        assertEquals(true, manual.aeLocked)
    }

    @Test
    fun `white balance presets the lens lacks are ignored`() {
        val supported = ActiveCameraParameters(wbPreset = WhiteBalancePreset.DAYLIGHT)
        val missing = ActiveCameraParameters(wbPreset = WhiteBalancePreset.CLOUDY)
        assertEquals(CaptureRequest.CONTROL_AWB_MODE_DAYLIGHT, CaptureOverrides.from(supported, lens).awbMode)
        assertNull(CaptureOverrides.from(missing, lens).awbMode)
    }

    @Test
    fun `low kelvin cools the picture like the tungsten preset`() {
        val tungsten = CaptureMath.whiteBalanceGains(2800, tint = 0f)
        val daylight = CaptureMath.whiteBalanceGains(6500, tint = 0f)
        assertTrue(tungsten.blue > tungsten.red)
        assertTrue(daylight.red > daylight.blue)

        val steps = (2200..9500 step 100).map { CaptureMath.whiteBalanceGains(it, 0f) }
        steps.zipWithNext { cool, warm ->
            assertTrue(warm.red >= cool.red)
            assertTrue(warm.blue <= cool.blue)
        }
    }

    @Test
    fun `hdr bracket spans two stops whatever the camera's step size`() {
        // Samsung cameras use 1/10 EV steps, most others 1/3 or 1/6.
        assertEquals(listOf(-20, 0, 20), CaptureMath.bracketIndices(0, IntRangeBounds(-20, 20), 0.1f))
        assertEquals(listOf(-6, 0, 6), CaptureMath.bracketIndices(0, IntRangeBounds(-9, 9), 1f / 3f))
        assertEquals(listOf(-4, 2, 4), CaptureMath.bracketIndices(2, IntRangeBounds(-4, 4), 1f / 3f))
    }

    @Test
    fun `sensor images are turned upright for every way of holding the phone`() {
        assertEquals(90, CaptureMath.imageRotation(90, 0, LensFacing.BACK))
        assertEquals(180, CaptureMath.imageRotation(90, 90, LensFacing.BACK))
        assertEquals(0, CaptureMath.imageRotation(90, 270, LensFacing.BACK))
        assertEquals(270, CaptureMath.imageRotation(270, 0, LensFacing.FRONT))
        assertEquals(180, CaptureMath.imageRotation(270, 90, LensFacing.FRONT))
    }

    @Test
    fun `device rotation maps to the opposite surface rotation`() {
        assertEquals(listOf(0, 3, 2, 1), listOf(0, 90, 180, 270).map(CaptureMath::surfaceRotationFor))
    }

    @Test
    fun `raw capture waits for exposure and focus`() {
        val converged = CaptureResult.CONTROL_AE_STATE_CONVERGED
        val focused = CaptureResult.CONTROL_AF_STATE_PASSIVE_FOCUSED
        assertTrue(DngCaptureSupport.hasSettled(converged, focused, framesSeen = 10))
        assertTrue("Legacy cameras report no state", DngCaptureSupport.hasSettled(null, null, framesSeen = 10))
        assertFalse(DngCaptureSupport.hasSettled(converged, focused, framesSeen = 1))
        assertFalse(
            DngCaptureSupport.hasSettled(CaptureResult.CONTROL_AE_STATE_SEARCHING, focused, framesSeen = 10)
        )
        assertFalse(
            DngCaptureSupport.hasSettled(converged, CaptureResult.CONTROL_AF_STATE_PASSIVE_SCAN, framesSeen = 10)
        )
    }

    @Test
    fun `combined camera zooms to the lens it stands in for`() {
        assertEquals(0.5f, CaptureMath.parentZoom(lensEquivalentMm = 13f, parentEquivalentMm = 26f), 0.001f)
        assertEquals(3f, CaptureMath.parentZoom(lensEquivalentMm = 78f, parentEquivalentMm = 26f), 0.001f)
        assertEquals(1f, CaptureMath.parentZoom(lensEquivalentMm = null, parentEquivalentMm = 26f), 0f)
        assertEquals(1f, CaptureMath.parentZoom(lensEquivalentMm = 26f, parentEquivalentMm = 0f), 0f)
    }
}
