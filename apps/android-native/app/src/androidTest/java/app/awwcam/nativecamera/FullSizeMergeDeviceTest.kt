package app.awwcam.nativecamera

import androidx.test.ext.junit.runners.AndroidJUnit4
import app.awwcam.nativecamera.imaging.computational.FrameBuffer
import app.awwcam.nativecamera.imaging.computational.MultiFrameProcessor
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** Night and HDR merges at the 12.5 MP size flagship main cameras produce. */
@RunWith(AndroidJUnit4::class)
class FullSizeMergeDeviceTest {

    private val width = 4080
    private val height = 3060

    @Test
    fun nightBurstFitsInMemory() {
        val merged = MultiFrameProcessor.processNightBurst(frames(4))
        assertEquals(width, merged.width)
    }

    @Test
    fun hdrBracketFitsInMemory() {
        val merged = MultiFrameProcessor.fuseHdrBrackets(frames(3))
        assertEquals(width, merged.width)
    }

    private fun frames(count: Int) = List(count) { f ->
        FrameBuffer(width, height, IntArray(width * height) { i -> (0xFF shl 24) or ((i + f * 9) and 0xFFFFFF) })
    }
}
