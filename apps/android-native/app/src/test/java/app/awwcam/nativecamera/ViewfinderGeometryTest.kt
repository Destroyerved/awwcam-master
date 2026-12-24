package app.awwcam.nativecamera

import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.imaging.CameraFormats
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
    fun `landscape formats look the same on screen however the phone is held`() {
        for (format in listOf("4:3", "3:2", "16:9", "2.39:1", "1:1")) {
            assertEquals(aspect(format, rotation = 0), aspect(format, rotation = 90), 0.001f)
        }
    }

    @Test
    fun `portrait formats turn when the phone is held sideways`() {
        assertEquals(4f / 5f, aspect("4:5", rotation = 0), 0.001f)
        assertEquals(5f / 4f, aspect("4:5", rotation = 270), 0.001f)
    }

    @Test
    fun `video ignores the photo format`() {
        assertEquals(9f / 16f, ViewfinderGeometry.screenAspect("1:1", isVideo = true, deviceRotationDegrees = 0), 0.001f)
    }

    @Test
    fun `photo sits between the bars when there is room`() {
        val frame = ViewfinderGeometry.fit(1080, 2340, topBar = 200, bottomDeck = 640, aspect = 3f / 4f)
        assertEquals(1080, frame.width)
        assertEquals(1440, frame.height)
        assertEquals(230, frame.top)
    }

    @Test
    fun `tall pictures overlap the bars but stay on screen`() {
        val frame = ViewfinderGeometry.fit(1080, 2340, topBar = 200, bottomDeck = 640, aspect = 9f / 16f)
        assertEquals(1920, frame.height)
        assertEquals(200, frame.top)

        val small = ViewfinderGeometry.fit(1080, 1800, topBar = 200, bottomDeck = 640, aspect = 9f / 16f)
        assertEquals(1800, small.height)
        assertEquals(0, small.top)
        assertEquals((1080 - small.width) / 2, small.left)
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
        val (cx, cy) = ViewfinderGeometry.toStreamPoint(0.5f, 0.5f, viewAspect = 1f, isVideo = false)
        assertEquals(0.5f, cx, 0.0001f)
        assertEquals(0.5f, cy, 0.0001f)

        // A square view hides 1/8 of a 3:4 picture at the top and at the bottom.
        val (_, top) = ViewfinderGeometry.toStreamPoint(0f, 0f, viewAspect = 1f, isVideo = false)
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
        ViewfinderGeometry.screenAspect(format, isVideo = false, deviceRotationDegrees = rotation)
}
