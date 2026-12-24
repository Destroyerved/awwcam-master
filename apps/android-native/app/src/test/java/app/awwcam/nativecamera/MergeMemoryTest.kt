package app.awwcam.nativecamera

import app.awwcam.nativecamera.imaging.computational.FastToneLut
import app.awwcam.nativecamera.imaging.computational.FrameBuffer
import app.awwcam.nativecamera.imaging.computational.MergeKind
import app.awwcam.nativecamera.imaging.computational.MergeMemoryBudget
import app.awwcam.nativecamera.imaging.computational.MultiFrameProcessor
import app.awwcam.nativecamera.imaging.computational.boxBlur3x3Into
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

class MergeMemoryTest {

    private val mb = 1024L * 1024L

    @Test
    fun `flagship night and hdr shots keep full size with a large heap`() {
        assertEquals(1f, MergeMemoryBudget.scaleFor(MergeKind.BURST, 4, 4080, 3060, 460 * mb), 0f)
        assertEquals(1f, MergeMemoryBudget.scaleFor(MergeKind.HDR, 3, 4080, 3060, 460 * mb), 0f)
    }

    @Test
    fun `frames shrink just enough to fit when memory is short`() {
        for (free in listOf(60 * mb, 120 * mb, 200 * mb)) {
            val scale = MergeMemoryBudget.scaleFor(MergeKind.BURST, 4, 4080, 3060, free)
            assertTrue(scale in 0.1f..0.99f)
            val needed = MergeKind.BURST.bytesPerPixel(4) * (4080.0 * scale) * (3060.0 * scale)
            assertTrue("$needed bytes must fit in $free", needed <= free)
            assertTrue("Shrunk further than needed", needed >= free * 0.8)
        }
    }

    @Test
    fun `row by row hdr fusion gives exactly the result of full weight maps`() {
        for ((width, height) in listOf(1 to 1, 1 to 7, 7 to 1, 2 to 2, 37 to 23, 64 to 48)) {
            val random = Random(width * 31L + height)
            val frames = List(3) {
                FrameBuffer(width, height, IntArray(width * height) { random.nextInt() or (0xFF shl 24) })
            }
            assertArrayEquals(
                "${width}x$height",
                ReferenceHdrFusion.fuse(frames),
                MultiFrameProcessor.fuseHdrBrackets(frames).argb
            )
        }
    }
}

/** The original fusion, kept as the reference the memory-saving version must match bit for bit. */
private object ReferenceHdrFusion {
    private const val LUMA_FIXED_MAX = 4095
    private const val INV_LUMA_FIXED_MAX = 1f / LUMA_FIXED_MAX
    private val BYTE_TO_UNIT = FloatArray(256) { it / 255f }

    private fun fixedLuma(px: Int): Short {
        val r = (px ushr 16) and 0xFF
        val g = (px ushr 8) and 0xFF
        val b = px and 0xFF
        val y = 0.2126f * LUMA_FIXED_MAX / 255f * r +
            0.7152f * LUMA_FIXED_MAX / 255f * g +
            0.0722f * LUMA_FIXED_MAX / 255f * b
        return y.roundToInt().coerceIn(0, LUMA_FIXED_MAX).toShort()
    }

    fun fuse(frames: List<FrameBuffer>): IntArray {
        val contrastPower = 1f
        val saturationPower = 1f
        val exposednessPower = 1.2f
        val width = frames.first().width
        val height = frames.first().height
        val count = width * height
        val weights = Array(frames.size) { FloatArray(count) }
        val rawWeights = FloatArray(count)
        val invTwoExposeSq = 1.0f / (2.0f * 0.22f * 0.22f)
        val exposeLut = FloatArray(256) { i ->
            val v = i / 255f - 0.5f
            exp(-(v * v) * invTwoExposeSq)
        }
        val exposednessLut = if (exposednessPower == 1f) {
            null
        } else {
            FastToneLut.buildUnitPowerLut(exposednessPower)
        }
        val contrastIsLinear = contrastPower == 1f
        val saturationIsLinear = saturationPower == 1f
        val luma = ShortArray(count)

        for (fIdx in frames.indices) {
            val argb = frames[fIdx].argb
            for (i in 0 until count) luma[i] = fixedLuma(argb[i])

            for (y in 0 until height) {
                val yUp = max(0, y - 1)
                val yDn = min(height - 1, y + 1)
                val row = y * width
                val rowUp = yUp * width
                val rowDn = yDn * width
                for (x in 0 until width) {
                    val xLt = max(0, x - 1)
                    val xRt = min(width - 1, x + 1)
                    val idx = row + x

                    val px = argb[idx]
                    val rByte = (px ushr 16) and 0xFF
                    val gByte = (px ushr 8) and 0xFF
                    val bByte = px and 0xFF
                    val r = BYTE_TO_UNIT[rByte]
                    val g = BYTE_TO_UNIT[gByte]
                    val b = BYTE_TO_UNIT[bByte]

                    // 1. Local contrast (Laplacian response) in fixed-point luma units.
                    val lapFixed = abs(
                        4 * luma[idx].toInt() -
                            luma[row + xLt].toInt() -
                            luma[row + xRt].toInt() -
                            luma[rowUp + x].toInt() -
                            luma[rowDn + x].toInt()
                    )
                    val lap = lapFixed * INV_LUMA_FIXED_MAX
                    val cBase = lap + 1e-4f
                    val cW = if (contrastIsLinear) cBase else cBase.pow(contrastPower)

                    // 2. Saturation (RGB std dev)
                    val mean = (r + g + b) / 3f
                    val dr = r - mean
                    val dg = g - mean
                    val db = b - mean
                    val sat = sqrt((dr * dr + dg * dg + db * db) / 3f)
                    val sBase = sat + 1e-3f
                    val sW = if (saturationIsLinear) sBase else sBase.pow(saturationPower)

                    // 3. Well-exposedness (Gaussian peak at 0.5)
                    val eBase = exposeLut[rByte] * exposeLut[gByte] * exposeLut[bByte] + 1e-4f
                    val eW = if (exposednessLut == null) eBase else FastToneLut.applyUnitPowerLut(eBase, exposednessLut)

                    rawWeights[idx] = cW * sW * eW
                }
            }
            boxBlur3x3Into(rawWeights, width, height, weights[fIdx])
        }

        val out = IntArray(count)
        for (i in 0 until count) {
            var wSum = 0f
            for (fIdx in frames.indices) {
                wSum += weights[fIdx][i]
            }
            val invSum = if (wSum > 1e-6f) 1f / wSum else 1f / frames.size

            var accR = 0f
            var accG = 0f
            var accB = 0f
            for (fIdx in frames.indices) {
                val w = if (wSum > 1e-6f) weights[fIdx][i] * invSum else invSum
                val px = frames[fIdx].argb[i]
                accR += ((px ushr 16) and 0xFF) * w
                accG += ((px ushr 8) and 0xFF) * w
                accB += (px and 0xFF) * w
            }
            val r = accR.roundToInt().coerceIn(0, 255)
            val g = accG.roundToInt().coerceIn(0, 255)
            val b = accB.roundToInt().coerceIn(0, 255)
            out[i] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
        }
        return out
    }
}
