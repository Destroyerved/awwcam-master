package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.controller.ViewfinderFrame
import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.PrintFrame
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ViewfinderGeometryTest {

    @Test
    fun `viewfinder has the shape of the photo that will be saved`() {
        assertEquals(3f / 4f, aspect("4:3", rotation = 0), 0.001f)
        assertEquals(2f / 3f, aspect("3:2", rotation = 0), 0.001f)
        assertEquals(1f, aspect("1:1", rotation = 0), 0.001f)
        assertEquals(3f / 4f, aspect("original", rotation = 0), 0.001f)
    }

    @Test
    fun `a print fits on the screen and the picture on it keeps its shape`() {
        val margins = PrintFrame.INSTANT.margins
        for (aspect in listOf(0.75f, 1f, 1.43f)) {
            val (paper, picture) = ViewfinderGeometry.fitPrint(1080, 2340, 200, 760, aspect, margins)
            assertTrue("$paper", paper.width <= 1080 && paper.top >= 200 && paper.top + paper.height <= 2340 - 760)
            assertEquals(aspect, picture.width.toFloat() / picture.height, 0.01f)
            assertTrue(picture.left > paper.left && picture.top > paper.top)
            val below = paper.top + paper.height - picture.top - picture.height
            assertTrue("The wide border belongs below the picture", below > 2 * (picture.top - paper.top))
        }
    }

    @Test
    fun `the wide border of a print stays below the scene when the phone is turned`() {
        val margins = PrintFrame.INSTANT.margins
        assertEquals(margins, margins.onScreen(0))
        // Turned to the left, the left edge of the phone points down; turned to the right, the right edge does.
        assertEquals(margins.bottom, margins.onScreen(270).left, 0f)
        assertEquals(margins.bottom, margins.onScreen(90).right, 0f)
        assertEquals(margins.bottom, margins.onScreen(180).top, 0f)
        for (turn in listOf(0, 90, 180, 270)) {
            val all = margins.onScreen(turn).let { listOf(it.left, it.top, it.right, it.bottom) }
            assertEquals(listOf(margins.left, margins.top, margins.right, margins.bottom).sorted(), all.sorted())
        }
    }

    @Test
    fun `landscape formats look the same on screen however the phone is held`() {
        for (format in listOf("4:3", "3:2", "16:9", "1:1")) {
            assertEquals(aspect(format, rotation = 0), aspect(format, rotation = 90), 0.001f)
        }
    }

    @Test
    fun `portrait formats turn when the phone is held sideways`() {
        assertEquals(4f / 5f, aspect("4:5", rotation = 0), 0.001f)
        assertEquals(5f / 4f, aspect("4:5", rotation = 270), 0.001f)
    }

    @Test
    fun `cinema formats are wide however the phone is held`() {
        assertEquals(2.39f, aspect("2.39:1", rotation = 0), 0.001f)
        assertEquals(1f / 2.39f, aspect("2.39:1", rotation = 90), 0.001f)
        assertEquals(1.43f, CameraFormats.sceneCropRatio("1.43:1", sceneIsPortrait = true)!!, 0.001f)
    }

    @Test
    fun `video uses its own 16 by 9 stream only for tall clips`() {
        val wide = ViewfinderGeometry.WIDE_STREAM_ASPECT
        val full = ViewfinderGeometry.FULL_STREAM_ASPECT
        assertEquals(wide, ViewfinderGeometry.streamAspect(isVideo = true, aspect("16:9", rotation = 0)), 0f)
        for (format in listOf("4:3", "3:2", "1:1", "4:5", "2.39:1")) {
            assertEquals(format, full, ViewfinderGeometry.streamAspect(isVideo = true, aspect(format, rotation = 0)), 0f)
        }
        assertEquals(full, ViewfinderGeometry.streamAspect(isVideo = false, aspect("16:9", rotation = 0)), 0f)
    }

    @Test
    fun `photo fills the width when there is room`() {
        val frame = ViewfinderGeometry.fit(1080, 2340, topBar = 200, bottomDeck = 640, aspect = 3f / 4f)
        assertEquals(ViewfinderFrame(left = 0, top = 230, width = 1080, height = 1440), frame)
    }

    @Test
    fun `no part of any format is hidden behind the controls`() {
        // Galaxy S24 FE-like and small phones, with room for the lens and film rows.
        for ((height, topBar, deck) in listOf(Triple(2340, 236, 720), Triple(1800, 200, 640))) {
            for (rotation in listOf(0, 90)) {
                for (preset in CameraFormats.presets) {
                    val wanted = aspect(preset.id, rotation)
                    val frame = ViewfinderGeometry.fit(1080, height, topBar, deck, wanted)
                    val label = "${preset.id} at $rotation on $height: $frame"
                    assertTrue(label, frame.top >= topBar && frame.top + frame.height <= height - deck)
                    assertTrue(label, frame.left >= 0 && frame.left + frame.width <= 1080)
                    assertEquals(label, wanted, frame.width.toFloat() / frame.height, 0.01f)
                }
            }
        }
    }

    @Test
    fun `tall formats can be told apart on screen`() {
        val widths = listOf("4:3", "3:2", "16:9").map {
            ViewfinderGeometry.fit(1080, 2340, topBar = 236, bottomDeck = 720, aspect = aspect(it, rotation = 0)).width
        }
        assertTrue("$widths", widths[0] > widths[1] && widths[1] > widths[2])
    }

    @Test
    fun `a screen without room for a picture does not crash`() {
        val frame = ViewfinderGeometry.fit(1080, 700, topBar = 200, bottomDeck = 640, aspect = 0.75f)
        assertEquals(ViewfinderFrame(0, 0, 1080, 700), frame)
    }

    @Test
    fun `camera picture is cropped evenly and never stretched`() {
        val m = FloatArray(16)
        // 3:4 picture in a 9:19.5 view: only the sides are cut.
        ViewfinderGeometry.centerCropMatrix(contentAspect = 0.75f, viewAspect = 9f / 19.5f, out = m)
        assertEquals((9f / 19.5f) / 0.75f, m[0], 0.0001f)
        assertEquals(1f, m[5], 0.0001f)
        assertEquals((1f - m[0]) / 2f, m[12], 0.0001f)

        // One texture unit must cover the same number of scene pixels both ways.
        val shownAspect = 0.75f * m[0] / m[5]
        assertEquals(9f / 19.5f, shownAspect, 0.0001f)

        ViewfinderGeometry.centerCropMatrix(contentAspect = 0.75f, viewAspect = 0.75f, out = m)
        assertEquals(1f, m[0], 0.0001f)
        assertEquals(1f, m[5], 0.0001f)
    }

    @Test
    fun `sideways sensor buffers are recognised as portrait pictures`() {
        val rotated = FloatArray(16).also { it[1] = -1f; it[4] = 1f }
        val straight = FloatArray(16).also { it[0] = 1f; it[5] = -1f }
        assertEquals(0.75f, ViewfinderGeometry.uprightStreamAspect(1440, 1080, rotated), 0.001f)
        assertEquals(4f / 3f, ViewfinderGeometry.uprightStreamAspect(1440, 1080, straight), 0.001f)
    }

    @Test
    fun `taps on a cropped viewfinder map to the visible part of the picture`() {
        val (cx, cy) = ViewfinderGeometry.toStreamPoint(0.5f, 0.5f, viewAspect = 1f, streamAspect = ViewfinderGeometry.FULL_STREAM_ASPECT)
        assertEquals(0.5f, cx, 0.0001f)
        assertEquals(0.5f, cy, 0.0001f)

        // A square view hides 1/8 of a 3:4 picture at the top and at the bottom.
        val (_, top) = ViewfinderGeometry.toStreamPoint(0f, 0f, viewAspect = 1f, streamAspect = ViewfinderGeometry.FULL_STREAM_ASPECT)
        assertEquals(0.125f, top, 0.0001f)
    }

    @Test
    fun `scene crop follows the phone orientation`() {
        assertEquals(3f / 4f, CameraFormats.sceneCropRatio("4:3", sceneIsPortrait = true)!!, 0.001f)
        assertEquals(4f / 3f, CameraFormats.sceneCropRatio("4:3", sceneIsPortrait = false)!!, 0.001f)
        assertNull(CameraFormats.sceneCropRatio("original", sceneIsPortrait = true))
        assertTrue(CameraFormats.sceneCropRatio("9:16", sceneIsPortrait = false)!! < 1f)
    }

    private fun aspect(format: String, rotation: Int) =
        ViewfinderGeometry.screenAspect(format, deviceRotationDegrees = rotation)
}
