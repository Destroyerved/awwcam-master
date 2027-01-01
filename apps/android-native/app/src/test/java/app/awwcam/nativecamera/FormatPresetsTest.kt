package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FormatCategory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FormatPresetsTest {

    @Test
    fun `includes every standard web format preset including IMAX and cinema categories`() {
        val expectedIds = setOf(
            "1:1", "4:3", "5:4", "3:2", "16:9",
            "3:4", "2:3", "4:5", "9:16",
            "1.33:1", "1.37:1", "1.66:1", "1.85:1", "2:1",
            "1.43:1", "1.90:1",
            "2.20:1", "2.35:1", "2.39:1", "2.55:1", "2.76:1", "3:1",
            "original"
        )
        assertEquals(expectedIds, CameraFormats.presets.map { it.id }.toSet())
    }

    @Test
    fun `every category has presets and resolves back to its category`() {
        FormatCategory.entries.forEach { category ->
            val presets = CameraFormats.presets.filter { it.category == category }
            assertTrue("Missing presets for $category", presets.isNotEmpty())
            presets.forEach { preset ->
                assertEquals(category, CameraFormats.categoryOf(preset.id))
            }
        }
    }

    @Test
    fun `crop ratios cover IMAX and wide cinema standards`() {
        assertEquals(1.43f, CameraFormats.cropRatioFor("1.43:1")!!, 0.0001f)
        assertEquals(1.90f, CameraFormats.cropRatioFor("1.90:1")!!, 0.0001f)
        assertEquals(1.85f, CameraFormats.cropRatioFor("1.85:1")!!, 0.0001f)
        assertEquals(2.35f, CameraFormats.cropRatioFor("2.35:1")!!, 0.0001f)
        assertEquals(2.39f, CameraFormats.cropRatioFor("2.39:1")!!, 0.0001f)
        assertEquals(2.76f, CameraFormats.cropRatioFor("2.76:1")!!, 0.0001f)
        assertEquals(3f, CameraFormats.cropRatioFor("3:1")!!, 0.0001f)
    }

    @Test
    fun `every preset resolves to a matching numeric ratio`() {
        CameraFormats.presets.forEach { preset ->
            val actual = CameraFormats.cropRatioFor(preset.id)
            if (preset.numericRatio == null) {
                assertNull("${preset.id} should disable cropping", actual)
            } else {
                assertNotNull("${preset.id} should crop", actual)
                assertEquals(preset.numericRatio!!, actual!!, 0.0001f)
            }
        }
    }

    @Test
    fun `original and unknown legacy formats behave predictably`() {
        assertNull(CameraFormats.cropRatioFor("original"))
        assertNull(CameraFormats.parseRatio("Original"))
        assertEquals(4f / 3f, CameraFormats.cropRatioFor("legacy-unknown")!!, 0.0001f)
        assertEquals(21f / 9f, CameraFormats.parseRatio("21:9")!!, 0.0001f)
    }

    @Test
    fun `IMAX and native formats have clear compact labels`() {
        assertEquals("IMAX 1.43", CameraFormats.chipLabel("1.43:1"))
        assertEquals("IMAX 1.90", CameraFormats.chipLabel("1.90:1"))
        assertEquals("Full", CameraFormats.chipLabel("original"))
        assertEquals("4:3", CameraFormats.chipLabel("4:3"))
        assertEquals("NATIVE", CameraFormats.readout("original"))
        assertEquals("1.43:1 IMAX Full Frame", CameraFormats.label("1.43:1"))
    }

    @Test
    fun `manual format choice survives film switches`() {
        assertEquals(
            "1.43:1",
            CameraFormats.aspectRatioForFilmChange(
                currentAspectRatio = "1.43:1",
                chosenByUser = false,
                previousFilmFormat = "4:3",
                nextFilmFormat = "3:2"
            )
        )
        assertEquals(
            "3:2",
            CameraFormats.aspectRatioForFilmChange(
                currentAspectRatio = "4:3",
                chosenByUser = false,
                previousFilmFormat = "4:3",
                nextFilmFormat = "3:2"
            )
        )
        assertEquals(
            "3:2",
            CameraFormats.aspectRatioForFilmChange(
                currentAspectRatio = "16:9",
                chosenByUser = false,
                previousFilmFormat = null,
                nextFilmFormat = "3:2"
            )
        )
    }

    @Test
    fun `a picked format is kept even when it equals the film's own format`() {
        assertEquals(
            "4:3",
            CameraFormats.aspectRatioForFilmChange(
                currentAspectRatio = "4:3",
                chosenByUser = true,
                previousFilmFormat = "4:3",
                nextFilmFormat = "3:2"
            )
        )
    }

    @Test
    fun `photos and videos remember their own format`() {
        val photo = ActiveCameraParameters().withAspectRatio("1:1")
        assertEquals("1:1", photo.activeAspectRatio)
        assertTrue(photo.aspectRatioChosen)

        val video = photo.copy(captureMode = CaptureMode.VIDEO)
        assertEquals("16:9", video.activeAspectRatio)
        val picked = video.withAspectRatio("4:3")
        assertEquals("4:3", picked.activeAspectRatio)
        assertEquals("1:1", picked.copy(captureMode = CaptureMode.PHOTO).activeAspectRatio)
    }

    @Test
    fun `quick picks are real formats`() {
        for (id in CameraFormats.quickPicks) assertNotNull(id, CameraFormats.preset(id))
    }

    @Test
    fun `IMAX is one tap away from 4 to 3`() {
        assertTrue("4:3" in CameraFormats.quickPicks)
        assertTrue(CameraFormats.quickPicks.any { CameraFormats.categoryOf(it) == FormatCategory.IMAX })
    }
}
