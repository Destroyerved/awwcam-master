package app.awwcam.nativecamera.imaging.computational

import android.graphics.Bitmap
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Pure ARGB integer pixel buffer so all computational photography algorithms run
 * identically in Android runtime and pure JVM unit tests without Robolectric.
 */
data class FrameBuffer(
    val width: Int,
    val height: Int,
    val argb: IntArray
) {
    init {
        require(width > 0 && height > 0) { "Invalid dimensions ${width}x${height}" }
        require(argb.size == width * height) { "Buffer size ${argb.size} != ${width * height}" }
    }

    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is FrameBuffer) return false
        return width == other.width && height == other.height && argb.contentEquals(other.argb)
    }

    override fun hashCode(): Int {
        var result = width
        result = 31 * result + height
        result = 31 * result + argb.contentHashCode()
        return result
    }
}

fun Bitmap.toFrameBuffer(): FrameBuffer {
    val safeBitmap = if (config == Bitmap.Config.ARGB_8888) this else copy(Bitmap.Config.ARGB_8888, false)
    try {
        val pixels = IntArray(safeBitmap.width * safeBitmap.height)
        safeBitmap.getPixels(pixels, 0, safeBitmap.width, 0, 0, safeBitmap.width, safeBitmap.height)
        return FrameBuffer(safeBitmap.width, safeBitmap.height, pixels)
    } finally {
        if (safeBitmap !== this) safeBitmap.recycle()
    }
}

fun FrameBuffer.toBitmap(): Bitmap {
    val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    bmp.setPixels(argb, 0, width, 0, 0, width, height)
    return bmp
}

internal fun buildGaussianWeightLut(
    size: Int,
    invTwoSigmaSq: Float
): FloatArray {
    require(size >= 1) { "LUT size must be positive" }
    val lut = FloatArray(size + 1)
    for (i in 0..size) {
        val d = i.toFloat() / size
        lut[i] = exp(-(d * d) * invTwoSigmaSq)
    }
    return lut
}

/**
 * Separable 3x3 box blur written into [dst]. The horizontal pass is kept in three
 * rolling row buffers and the vertical pass reuses them, avoiding the extra
 * full-resolution temporary that the previous nested boxBlur3x3() calls allocated.
 */
internal fun boxBlur3x3Into(
    src: FloatArray,
    width: Int,
    height: Int,
    dst: FloatArray
) {
    require(width > 0 && height > 0) { "Invalid dimensions ${width}x${height}" }
    require(src.size == width * height && dst.size == src.size) { "Buffer size mismatch" }
    val inv9 = 1f / 9f
    fun horizontal(row: Int, out: FloatArray) {
        val base = row * width
        if (width == 1) {
            out[0] = src[base] * 3f
            return
        }
        out[0] = src[base] * 2f + src[base + 1]
        for (x in 1 until width - 1) {
            out[x] = src[base + x - 1] + src[base + x] + src[base + x + 1]
        }
        val last = width - 1
        out[last] = src[base + last - 1] + src[base + last] * 2f
    }
    var prev = FloatArray(width)
    var cur = FloatArray(width)
    var next = FloatArray(width)
    horizontal(0, prev)
    horizontal(0, cur)
    for (y in 0 until height) {
        horizontal(min(height - 1, y + 1), next)
        val outBase = y * width
        for (x in 0 until width) {
            dst[outBase + x] = (prev[x] + cur[x] + next[x]) * inv9
        }
        val recycle = prev
        prev = cur
        cur = next
        next = recycle
    }
}

/**
 * Two consecutive 3x3 clamped box blurs (equivalent to applying boxBlur3x3Into twice)
 * using only O(width) rolling row buffers instead of a second full-resolution array.
 * [dst] may alias [src]: each source row is consumed into the horizontal ring before
 * that destination row is written.
 */
internal fun boxBlur3x3TwiceInto(
    src: FloatArray,
    width: Int,
    height: Int,
    dst: FloatArray
) {
    require(width > 0 && height > 0) { "Invalid dimensions ${width}x${height}" }
    require(src.size == width * height && dst.size == src.size) { "Buffer size mismatch" }
    val inv3 = 1f / 3f

    // H ring: horizontally blurred source rows (clamped x), cached by clamped row index.
    val hRing = Array(3) { FloatArray(width) }
    val hIndices = IntArray(3) { -1 }
    fun getH(row: Int): FloatArray {
        val clamped = row.coerceIn(0, height - 1)
        val slot = clamped % 3
        if (hIndices[slot] != clamped) {
            val out = hRing[slot]
            val base = clamped * width
            if (width == 1) {
                out[0] = src[base]
            } else {
                out[0] = (src[base] * 2f + src[base + 1]) * inv3
                for (x in 1 until width - 1) {
                    out[x] = (src[base + x - 1] + src[base + x] + src[base + x + 1]) * inv3
                }
                val last = width - 1
                out[last] = (src[base + last - 1] + src[base + last] * 2f) * inv3
            }
            hIndices[slot] = clamped
        }
        return hRing[slot]
    }

    // B ring: first blur = vertical average of H rows, cached by clamped row index.
    val bRing = Array(3) { FloatArray(width) }
    val bIndices = IntArray(3) { -1 }
    fun getB(row: Int): FloatArray {
        val clamped = row.coerceIn(0, height - 1)
        val slot = clamped % 3
        if (bIndices[slot] != clamped) {
            val out = bRing[slot]
            val hTop = getH(clamped - 1)
            val hMid = getH(clamped)
            val hBot = getH(clamped + 1)
            for (x in 0 until width) {
                out[x] = (hTop[x] + hMid[x] + hBot[x]) * inv3
            }
            bIndices[slot] = clamped
        }
        return bRing[slot]
    }

    // HB ring: second blur's horizontal pass applied to first-blur rows.
    val hbRing = Array(3) { FloatArray(width) }
    val hbIndices = IntArray(3) { -1 }
    fun getHB(row: Int): FloatArray {
        val clamped = row.coerceIn(0, height - 1)
        val slot = clamped % 3
        if (hbIndices[slot] != clamped) {
            val out = hbRing[slot]
            val b = getB(clamped)
            if (width == 1) {
                out[0] = b[0]
            } else {
                out[0] = (b[0] * 2f + b[1]) * inv3
                for (x in 1 until width - 1) {
                    out[x] = (b[x - 1] + b[x] + b[x + 1]) * inv3
                }
                val last = width - 1
                out[last] = (b[last - 1] + b[last] * 2f) * inv3
            }
            hbIndices[slot] = clamped
        }
        return hbRing[slot]
    }

    for (y in 0 until height) {
        val bPrev = getHB(y - 1)
        val bCur = getHB(y)
        val bNext = getHB(y + 1)
        val outBase = y * width
        for (x in 0 until width) {
            dst[outBase + x] = (bPrev[x] + bCur[x] + bNext[x]) * inv3
        }
    }
}

object MultiFrameProcessor {

    private const val LUMA_FIXED_MAX = 4095
    private const val INV_LUMA_FIXED_MAX = 1f / LUMA_FIXED_MAX
    private const val GAUSSIAN_LUT_SIZE = 4096
    private val BYTE_TO_UNIT = FloatArray(256) { it / 255f }
    private val LUMA_R = 0.2126f * LUMA_FIXED_MAX / 255f
    private val LUMA_G = 0.7152f * LUMA_FIXED_MAX / 255f
    private val LUMA_B = 0.0722f * LUMA_FIXED_MAX / 255f

    /**
     * Multi-frame alignment + luminance-weighted ghost-rejecting temporal merge (MFNR).
     * 1. Scores every frame via center-weighted Laplacian sharpness and selects sharpest anchor.
     * 2. Estimates translational sub-frame offset (dx, dy in [-6..6]) per frame using normalized SAD on luma.
     * 3. Merges aligned frames with robust Gaussian similarity weighting to suppress sensor noise
     *    while rejecting moving objects (ghost rejection).
     */
    fun mergeNoiseReductionFrames(
        frames: List<FrameBuffer>,
        motionRejectionSigma: Float = 0.14f,
        maxAlignmentShiftPx: Int = 6
    ): FrameBuffer {
        require(frames.isNotEmpty()) { "At least one frame is required for MFNR" }
        if (frames.size == 1) return frames.first()

        val width = frames.first().width
        val height = frames.first().height
        frames.forEach {
            require(it.width == width && it.height == height) {
                "All MFNR frames must have identical dimensions"
            }
        }

        // 12-bit fixed point luma keeps alignment/ghost rejection accurate while
        // using 2 bytes per pixel instead of 4 (48 MB -> 24 MB per 12 MP frame).
        val lumas = Array(frames.size) { extractFixedLuma(frames[it]) }
        val refIndex = lumas.indices.maxByOrNull {
            computeLaplacianSharpness(lumas[it], width, height)
        } ?: 0
        val refFrame = frames[refIndex]
        val refLuma = lumas[refIndex]

        val offsets = Array(frames.size) { idx ->
            if (idx == refIndex) 0 to 0
            else estimateGlobalTranslation(refLuma, lumas[idx], width, height, maxAlignmentShiftPx)
        }

        val frameArgbs = Array(frames.size) { frames[it].argb }
        val rowBases = Array(frames.size) { fIdx ->
            val dy = offsets[fIdx].second
            IntArray(height) { y -> (y + dy).coerceIn(0, height - 1) * width }
        }
        val columnIndices = Array(frames.size) { fIdx ->
            val dx = offsets[fIdx].first
            IntArray(width) { x -> (x + dx).coerceIn(0, width - 1) }
        }

        val pixelCount = width * height
        val out = IntArray(pixelCount)
        val invTwoSigmaSq = 1.0f / (2.0f * max(0.01f, motionRejectionSigma) * max(0.01f, motionRejectionSigma))
        val gaussianLut = buildGaussianWeightLut(GAUSSIAN_LUT_SIZE, invTwoSigmaSq)
        val lutLast = gaussianLut.lastIndex

        for (y in 0 until height) {
            val rowOffset = y * width
            for (x in 0 until width) {
                val pIdx = rowOffset + x
                val refPx = refFrame.argb[pIdx]
                val refL = refLuma[pIdx].toInt()

                var sumR = 0f
                var sumG = 0f
                var sumB = 0f
                var sumW = 0f

                for (fIdx in frames.indices) {
                    val sIdx = rowBases[fIdx][y] + columnIndices[fIdx][x]
                    val weight = if (fIdx == refIndex) {
                        1.0f
                    } else {
                        val diffL = (lumas[fIdx][sIdx].toInt() - refL) * INV_LUMA_FIXED_MAX
                        val lutIndex = (abs(diffL) * lutLast + 0.5f).toInt().coerceIn(0, lutLast)
                        gaussianLut[lutIndex]
                    }

                    val px = frameArgbs[fIdx][sIdx]
                    sumR += ((px ushr 16) and 0xFF) * weight
                    sumG += ((px ushr 8) and 0xFF) * weight
                    sumB += (px and 0xFF) * weight
                    sumW += weight
                }

                val invW = if (sumW > 1e-6f) 1f / sumW else 1f
                val r = (sumR * invW).roundToInt().coerceIn(0, 255)
                val g = (sumG * invW).roundToInt().coerceIn(0, 255)
                val b = (sumB * invW).roundToInt().coerceIn(0, 255)
                val a = (refPx ushr 24) and 0xFF
                out[pIdx] = (a shl 24) or (r shl 16) or (g shl 8) or b
            }
        }

        return FrameBuffer(width, height, out)
    }

    /**
     * Mertens-inspired multi-exposure fusion for bracketed HDR captures.
     * Combines contrast (Laplacian), saturation (RGB std-dev), and well-exposedness
     * (Gaussian around 0.5) across brackets, spatially smooths weight maps to prevent halos,
     * and blends linearly to preserve shadow detail and highlight roll-off simultaneously.
     *
     * Weights are produced a few rows at a time. Keeping full-size weight maps for three
     * 12.5 MP brackets took about 400 MB of heap, more than Android gives most apps.
     */
    fun fuseHdrBrackets(
        frames: List<FrameBuffer>,
        contrastPower: Float = 1.0f,
        saturationPower: Float = 1.0f,
        exposednessPower: Float = 1.2f
    ): FrameBuffer {
        require(frames.isNotEmpty()) { "At least one bracket frame is required for HDR fusion" }
        if (frames.size == 1) return frames.first()

        val width = frames.first().width
        val height = frames.first().height
        val count = width * height
        frames.forEach {
            require(it.width == width && it.height == height) {
                "All HDR bracket frames must share dimensions"
            }
        }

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
        val brackets = Array(frames.size) {
            BracketWeights(frames[it], exposeLut, exposednessLut, contrastPower, saturationPower)
        }

        val out = IntArray(count)
        for (y in 0 until height) {
            for (bracket in brackets) bracket.advanceTo(y)
            val row = y * width
            for (x in 0 until width) {
                var wSum = 0f
                for (bracket in brackets) wSum += bracket.weights[x]
                val invSum = if (wSum > 1e-6f) 1f / wSum else 1f / frames.size

                var accR = 0f
                var accG = 0f
                var accB = 0f
                for (fIdx in frames.indices) {
                    val w = if (wSum > 1e-6f) brackets[fIdx].weights[x] * invSum else invSum
                    val px = frames[fIdx].argb[row + x]
                    accR += ((px ushr 16) and 0xFF) * w
                    accG += ((px ushr 8) and 0xFF) * w
                    accB += (px and 0xFF) * w
                }
                val r = accR.roundToInt().coerceIn(0, 255)
                val g = accG.roundToInt().coerceIn(0, 255)
                val b = accB.roundToInt().coerceIn(0, 255)
                out[row + x] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }

        return FrameBuffer(width, height, out)
    }

    /**
     * Local luminance-ratio tone recovery: lifts deep shadows and softly compresses specular highlights
     * without introducing color shifts or halo ringing.
     */
    fun applyHighlightShadowRecovery(
        frame: FrameBuffer,
        shadowLift: Float = 0.35f,
        highlightCompress: Float = 0.28f
    ): FrameBuffer {
        val width = frame.width
        val height = frame.height
        val count = width * height
        val lumaScratch = FloatArray(count)
        fillNormalizedLuma(frame, lumaScratch)
        // Double 3x3 blur performed in place with rolling row buffers: no second
        // full-resolution float allocation is required.
        boxBlur3x3TwiceInto(lumaScratch, width, height, lumaScratch)
        val out = IntArray(count)

        val clampedShadow = shadowLift.coerceIn(-0.5f, 1.0f)
        val clampedHighlight = highlightCompress.coerceIn(0f, 1.0f)

        for (i in 0 until count) {
            val px = frame.argb[i]
            val a = (px ushr 24) and 0xFF
            val r = BYTE_TO_UNIT[(px ushr 16) and 0xFF]
            val g = BYTE_TO_UNIT[(px ushr 8) and 0xFF]
            val b = BYTE_TO_UNIT[px and 0xFF]

            val l = max(1e-4f, 0.2126f * r + 0.7152f * g + 0.0722f * b)
            val bl = lumaScratch[i]
            val toneRef = bl * 0.65f + l * 0.35f

            // Shadow mask: strong below 0.38, tapers cleanly to 0 by 0.55
            val shadowMask = smoothstep01(0.55f, 0.05f, toneRef)
            // Highlight mask: strong above 0.65
            val highlightMask = smoothstep01(0.55f, 0.98f, toneRef)

            val lifted = l + shadowMask * clampedShadow * (0.45f - l).coerceAtLeast(0f)
            val recovered = lifted - highlightMask * clampedHighlight * (lifted - 0.55f).coerceAtLeast(0f)
            val ratio = (recovered / l).coerceIn(0.35f, 2.6f)

            val nr = ((r * ratio) * 255f).roundToInt().coerceIn(0, 255)
            val ng = ((g * ratio) * 255f).roundToInt().coerceIn(0, 255)
            val nb = ((b * ratio) * 255f).roundToInt().coerceIn(0, 255)
            out[i] = (a shl 24) or (nr shl 16) or (ng shl 8) or nb
        }

        return FrameBuffer(width, height, out)
    }

    /**
     * Computational Night Sight / Night Burst pipeline:
     * 1. Multi-frame temporal alignment & noise reduction merge
     * 2. Local shadow recovery & specular highlight roll-off
     * 3. Gentle chroma noise smoothing in dark regions
     */
    fun processNightBurst(
        frames: List<FrameBuffer>,
        shadowLift: Float = 0.42f,
        highlightCompress: Float = 0.30f
    ): FrameBuffer {
        val merged = mergeNoiseReductionFrames(frames, motionRejectionSigma = 0.16f)
        val recovered = applyHighlightShadowRecovery(
            frame = merged,
            shadowLift = shadowLift,
            highlightCompress = highlightCompress
        )
        return chromaDenoiseShadows(recovered)
    }

    private fun chromaDenoiseShadows(frame: FrameBuffer): FrameBuffer {
        val w = frame.width
        val h = frame.height
        val argb = frame.argb
        val out = IntArray(w * h)
        for (y in 0 until h) {
            for (x in 0 until w) {
                val idx = y * w + x
                val px = argb[idx]
                val r = (px ushr 16) and 0xFF
                val g = (px ushr 8) and 0xFF
                val b = px and 0xFF
                val luma = 0.2126f * BYTE_TO_UNIT[r] +
                    0.7152f * BYTE_TO_UNIT[g] +
                    0.0722f * BYTE_TO_UNIT[b]

                if (luma > 0.30f || x == 0 || y == 0 || x == w - 1 || y == h - 1) {
                    out[idx] = px
                    continue
                }

                // Smooth chroma difference (R-G, B-G) in shadows while preserving crisp luminance.
                // All neighbour math stays in integers; only the final blend uses floats.
                var sumRg = 0
                var sumBg = 0
                for (ny in y - 1..y + 1) {
                    val row = ny * w + (x - 1)
                    for (offset in 0..2) {
                        val n = argb[row + offset]
                        val nr = (n ushr 16) and 0xFF
                        val ng = (n ushr 8) and 0xFF
                        val nb = n and 0xFF
                        sumRg += nr - ng
                        sumBg += nb - ng
                    }
                }
                val avgRg = sumRg / 9f
                val avgBg = sumBg / 9f
                val blend = smoothstep01(0.30f, 0.05f, luma) * 0.55f
                val targetR = g + avgRg
                val targetB = g + avgBg
                val fr = (r * (1f - blend) + targetR * blend).roundToInt().coerceIn(0, 255)
                val fb = (b * (1f - blend) + targetB * blend).roundToInt().coerceIn(0, 255)
                val a = (px ushr 24) and 0xFF
                out[idx] = (a shl 24) or (fr shl 16) or (g shl 8) or fb
            }
        }
        return FrameBuffer(w, h, out)
    }

    /**
     * Blurred fusion weights of one bracket, one row at a time. Rows must be
     * requested in order; only three rows of luma and weights are kept.
     */
    private class BracketWeights(
        private val frame: FrameBuffer,
        private val exposeLut: FloatArray,
        private val exposednessLut: FloatArray?,
        private val contrastPower: Float,
        private val saturationPower: Float
    ) {
        private val width = frame.width
        private val lastRow = frame.height - 1
        private val lumaRows = Array(3) { IntArray(width) }
        private var lumaReady = -1
        private val rowSums = Array(3) { FloatArray(width) }
        private var rowSumsReady = -1
        private val raw = FloatArray(width)

        /** Weights of the row passed to [advanceTo]. */
        val weights = FloatArray(width)

        fun advanceTo(y: Int) {
            val below = min(lastRow, y + 1)
            while (rowSumsReady < below) computeRowSum(++rowSumsReady)
            val prev = rowSums[max(0, y - 1) % 3]
            val cur = rowSums[y % 3]
            val next = rowSums[below % 3]
            val inv9 = 1f / 9f
            for (x in 0 until width) weights[x] = (prev[x] + cur[x] + next[x]) * inv9
        }

        private fun computeLuma(y: Int) {
            val row = y * width
            val out = lumaRows[y % 3]
            for (x in 0 until width) out[x] = fixedLuma(frame.argb[row + x])
        }

        private fun computeRowSum(y: Int) {
            val below = min(lastRow, y + 1)
            while (lumaReady < below) computeLuma(++lumaReady)
            val luma = lumaRows[y % 3]
            val lumaUp = lumaRows[max(0, y - 1) % 3]
            val lumaDown = lumaRows[below % 3]
            val row = y * width

            for (x in 0 until width) {
                val px = frame.argb[row + x]
                val rByte = (px ushr 16) and 0xFF
                val gByte = (px ushr 8) and 0xFF
                val bByte = px and 0xFF
                val r = BYTE_TO_UNIT[rByte]
                val g = BYTE_TO_UNIT[gByte]
                val b = BYTE_TO_UNIT[bByte]

                // 1. Local contrast (Laplacian response) in fixed-point luma units.
                val lapFixed = abs(
                    4 * luma[x] -
                        luma[max(0, x - 1)] -
                        luma[min(width - 1, x + 1)] -
                        lumaUp[x] -
                        lumaDown[x]
                )
                val lap = lapFixed * INV_LUMA_FIXED_MAX
                val cBase = lap + 1e-4f
                val cW = if (contrastPower == 1f) cBase else cBase.pow(contrastPower)

                // 2. Saturation (RGB std dev)
                val mean = (r + g + b) / 3f
                val dr = r - mean
                val dg = g - mean
                val db = b - mean
                val sat = sqrt((dr * dr + dg * dg + db * db) / 3f)
                val sBase = sat + 1e-3f
                val sW = if (saturationPower == 1f) sBase else sBase.pow(saturationPower)

                // 3. Well-exposedness (Gaussian peak at 0.5)
                val eBase = exposeLut[rByte] * exposeLut[gByte] * exposeLut[bByte] + 1e-4f
                val eW = if (exposednessLut == null) eBase else FastToneLut.applyUnitPowerLut(eBase, exposednessLut)

                raw[x] = cW * sW * eW
            }

            // Horizontal part of the 3x3 blur that hides seams between brackets.
            val out = rowSums[y % 3]
            if (width == 1) {
                out[0] = raw[0] * 3f
                return
            }
            out[0] = raw[0] * 2f + raw[1]
            for (x in 1 until width - 1) out[x] = raw[x - 1] + raw[x] + raw[x + 1]
            out[width - 1] = raw[width - 2] + raw[width - 1] * 2f
        }
    }

    private fun fixedLuma(px: Int): Int {
        val r = (px ushr 16) and 0xFF
        val g = (px ushr 8) and 0xFF
        val b = px and 0xFF
        return (LUMA_R * r + LUMA_G * g + LUMA_B * b)
            .roundToInt()
            .coerceIn(0, LUMA_FIXED_MAX)
    }

    private fun fillFixedLuma(frame: FrameBuffer, out: ShortArray) {
        val argb = frame.argb
        for (i in argb.indices) {
            out[i] = fixedLuma(argb[i]).toShort()
        }
    }

    private fun extractFixedLuma(frame: FrameBuffer): ShortArray {
        val out = ShortArray(frame.argb.size)
        fillFixedLuma(frame, out)
        return out
    }

    private fun fillNormalizedLuma(frame: FrameBuffer, out: FloatArray) {
        val argb = frame.argb
        for (i in argb.indices) {
            val px = argb[i]
            val r = BYTE_TO_UNIT[(px ushr 16) and 0xFF]
            val g = BYTE_TO_UNIT[(px ushr 8) and 0xFF]
            val b = BYTE_TO_UNIT[px and 0xFF]
            out[i] = 0.2126f * r + 0.7152f * g + 0.0722f * b
        }
    }

    private fun computeLaplacianSharpness(luma: ShortArray, width: Int, height: Int): Float {
        if (width < 3 || height < 3) return 0f
        var sum = 0.0
        var sumSq = 0.0
        var count = 0
        val stepX = max(1, width / 64)
        val stepY = max(1, height / 64)
        for (y in 1 until height - 1 step stepY) {
            for (x in 1 until width - 1 step stepX) {
                val c = luma[y * width + x].toInt()
                val lap = (4 * c - luma[y * width + x - 1] - luma[y * width + x + 1] -
                    luma[(y - 1) * width + x] - luma[(y + 1) * width + x]).toDouble()
                sum += lap
                sumSq += lap * lap
                count++
            }
        }
        if (count == 0) return 0f
        val mean = sum / count
        return (sumSq / count - mean * mean).toFloat()
    }

    private fun estimateGlobalTranslation(
        refLuma: ShortArray,
        targetLuma: ShortArray,
        width: Int,
        height: Int,
        maxShift: Int
    ): Pair<Int, Int> {
        if (width < 16 || height < 16 || maxShift <= 0) return 0 to 0
        val stepX = max(2, width / 40)
        val stepY = max(2, height / 40)
        val margin = maxShift + 1
        var bestDx = 0
        var bestDy = 0
        var bestSad = Float.MAX_VALUE

        fun evaluate(dx: Int, dy: Int): Float {
            var sad = 0f
            var samples = 0
            for (y in margin until (height - margin) step stepY) {
                val rowRef = y * width
                val rowTarget = (y + dy) * width
                for (x in margin until (width - margin) step stepX) {
                    val diff = refLuma[rowRef + x] - targetLuma[rowTarget + x + dx]
                    sad += abs(diff)
                    samples++
                }
            }
            return if (samples > 0) sad / samples else Float.MAX_VALUE
        }

        for (dy in -maxShift..maxShift step 2) {
            for (dx in -maxShift..maxShift step 2) {
                val avgSad = evaluate(dx, dy)
                if (avgSad < bestSad) {
                    bestSad = avgSad
                    bestDx = dx
                    bestDy = dy
                }
            }
        }

        // Refine +/-1px around best coarse offset
        var refinedDx = bestDx
        var refinedDy = bestDy
        for (dy in (bestDy - 1)..(bestDy + 1)) {
            for (dx in (bestDx - 1)..(bestDx + 1)) {
                if (abs(dx) > maxShift || abs(dy) > maxShift) continue
                val avgSad = evaluate(dx, dy)
                if (avgSad < bestSad) {
                    bestSad = avgSad
                    refinedDx = dx
                    refinedDy = dy
                }
            }
        }
        return refinedDx to refinedDy
    }

    private fun smoothstep01(edge0: Float, edge1: Float, x: Float): Float {
        val t = if (edge0 == edge1) {
            if (x >= edge1) 1f else 0f
        } else {
            ((x - edge0) / (edge1 - edge0)).coerceIn(0f, 1f)
        }
        return t * t * (3f - 2f * t)
    }
}
