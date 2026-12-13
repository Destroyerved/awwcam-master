package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.computational.FrameBuffer
import app.awwcam.nativecamera.imaging.computational.MultiFrameProcessor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.pow
import kotlin.random.Random

class MultiFrameProcessorTest {

    @Test
    fun `mergeNoiseReductionFrames measurably reduces pixel noise variance`() {
        val w = 32
        val h = 32
        val rng = Random(42)
        val cleanGray = 128

        val noisyFrames = List(5) {
            val px = IntArray(w * h) {
                val noise = (rng.nextFloat() * 44f - 22f).toInt()
                val v = (cleanGray + noise).coerceIn(0, 255)
                (0xFF shl 24) or (v shl 16) or (v shl 8) or v
            }
            FrameBuffer(w, h, px)
        }

        fun redVariance(buf: FrameBuffer): Double {
            val vals = buf.argb.map { ((it ushr 16) and 0xFF).toDouble() }
            val mean = vals.average()
            return vals.sumOf { (it - mean).pow(2) } / vals.size
        }

        val singleVar = redVariance(noisyFrames.first())
        val merged = MultiFrameProcessor.mergeNoiseReductionFrames(noisyFrames)
        val mergedVar = redVariance(merged)

        assertTrue("Expected merged variance ($mergedVar) < single frame variance ($singleVar)", mergedVar < singleVar * 0.45)
    }

    @Test
    fun `fuseHdrBrackets preserves both deep shadows and bright highlights`() {
        val w = 24
        val h = 24
        // Left half is dark scene detail, right half is bright scene detail
        fun makeBracket(shift: Int): FrameBuffer {
            val px = IntArray(w * h) { idx ->
                val x = idx % w
                val base = if (x < w / 2) 35 else 225
                val detail = if ((idx / w + x) % 2 == 0) 14 else -14
                val v = (base + shift + detail).coerceIn(0, 255)
                (0xFF shl 24) or (v shl 16) or (v shl 8) or v
            }
            return FrameBuffer(w, h, px)
        }

        val under = makeBracket(-80) // protects highlights (right half around ~145)
        val mid = makeBracket(0)
        val over = makeBracket(+80)  // lifts shadows (left half around ~115)

        val fused = MultiFrameProcessor.fuseHdrBrackets(listOf(under, mid, over))

        // Check left half is brighter than clipped black and right half isn't clipped to 255
        val leftSample = (fused.argb[12 * w + 4] ushr 16) and 0xFF
        val rightSample = (fused.argb[12 * w + 18] ushr 16) and 0xFF
        assertTrue("Left shadow should be lifted ($leftSample)", leftSample in 45..180)
        assertTrue("Right highlight should remain unclipped ($rightSample)", rightSample in 130..235)
    }

    @Test
    fun `applyHighlightShadowRecovery lifts dark pixels and compresses bright pixels`() {
        val w = 16
        val h = 16
        val px = IntArray(w * h) { idx ->
            val x = idx % w
            val v = if (x < w / 2) 28 else 242
            (0xFF shl 24) or (v shl 16) or (v shl 8) or v
        }
        val input = FrameBuffer(w, h, px)
        val out = MultiFrameProcessor.applyHighlightShadowRecovery(
            frame = input,
            shadowLift = 0.6f,
            highlightCompress = 0.5f
        )

        val liftedDark = (out.argb[8 * w + 2] ushr 16) and 0xFF
        val compressedBright = (out.argb[8 * w + 12] ushr 16) and 0xFF
        assertEquals(w, out.width)
        assertTrue("Expected shadow pixel lifted from 28 -> $liftedDark", liftedDark > 28)
        assertTrue("Expected highlight pixel compressed from 242 -> $compressedBright", compressedBright < 242)
    }

    @Test
    fun `processNightBurst merges noisy low-light burst and lifts shadow visibility`() {
        val w = 24
        val h = 24
        val rng = Random(99)
        val burst = List(4) {
            val px = IntArray(w * h) {
                val n = (rng.nextFloat() * 16f - 8f).toInt()
                val v = (24 + n).coerceIn(0, 255)
                (0xFF shl 24) or (v shl 16) or (v shl 8) or v
            }
            FrameBuffer(w, h, px)
        }
        val result = MultiFrameProcessor.processNightBurst(burst)
        val meanLuma = result.argb.map { ((it ushr 16) and 0xFF) }.average()
        assertTrue("Night burst should lift dark shadow mean ($meanLuma > 24)", meanLuma > 28.0)
    }
}
