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
    val pixels = IntArray(safeBitmap.width * safeBitmap.height)
    safeBitmap.getPixels(pixels, 0, safeBitmap.width, 0, 0, safeBitmap.width, safeBitmap.height)
    return FrameBuffer(safeBitmap.width, safeBitmap.height, pixels)
}

fun FrameBuffer.toBitmap(): Bitmap {
    val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    bmp.setPixels(argb, 0, width, 0, 0, width, height)
    return bmp
}

object MultiFrameProcessor {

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

        val lumas = frames.map { extractNormalizedLuma(it) }
        val refIndex = lumas.indices.maxByOrNull { computeLaplacianSharpness(lumas[it], width, height) } ?: 0
        val refFrame = frames[refIndex]
        val refLuma = lumas[refIndex]

        val offsets = frames.indices.map { idx ->
            if (idx == refIndex) 0 to 0
            else estimateGlobalTranslation(refLuma, lumas[idx], width, height, maxAlignmentShiftPx)
        }

        val pixelCount = width * height
        val out = IntArray(pixelCount)
        val invTwoSigmaSq = 1.0f / (2.0f * max(0.01f, motionRejectionSigma) * max(0.01f, motionRejectionSigma))

        for (y in 0 until height) {
            val rowOffset = y * width
            for (x in 0 until width) {
                val pIdx = rowOffset + x
                val refPx = refFrame.argb[pIdx]
                val refL = refLuma[pIdx]

                var sumR = 0f
                var sumG = 0f
                var sumB = 0f
                var sumW = 0f

                for (fIdx in frames.indices) {
                    val (dx, dy) = offsets[fIdx]
                    val sx = (x + dx).coerceIn(0, width - 1)
                    val sy = (y + dy).coerceIn(0, height - 1)
                    val sIdx = sy * width + sx

                    val diffL = lumas[fIdx][sIdx] - refL
                    val weight = if (fIdx == refIndex) {
                        1.0f
                    } else {
                        exp(-(diffL * diffL) * invTwoSigmaSq)
                    }

                    val px = frames[fIdx].argb[sIdx]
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

        val weights = Array(frames.size) { FloatArray(count) }
        val invTwoExposeSq = 1.0f / (2.0f * 0.22f * 0.22f)

        for (fIdx in frames.indices) {
            val argb = frames[fIdx].argb
            val luma = extractNormalizedLuma(frames[fIdx])
            val rawW = weights[fIdx]

            for (y in 0 until height) {
                val yUp = max(0, y - 1)
                val yDn = min(height - 1, y + 1)
                for (x in 0 until width) {
                    val xLt = max(0, x - 1)
                    val xRt = min(width - 1, x + 1)
                    val idx = y * width + x

                    val px = argb[idx]
                    val r = ((px ushr 16) and 0xFF) / 255f
                    val g = ((px ushr 8) and 0xFF) / 255f
                    val b = (px and 0xFF) / 255f

                    // 1. Local contrast (Laplacian response)
                    val lap = abs(
                        4f * luma[idx] -
                            luma[y * width + xLt] -
                            luma[y * width + xRt] -
                            luma[yUp * width + x] -
                            luma[yDn * width + x]
                    )
                    val cW = (lap + 1e-4f).pow(contrastPower)

                    // 2. Saturation (RGB std dev)
                    val mean = (r + g + b) / 3f
                    val sat = sqrt(((r - mean) * (r - mean) + (g - mean) * (g - mean) + (b - mean) * (b - mean)) / 3f)
                    val sW = (sat + 1e-3f).pow(saturationPower)

                    // 3. Well-exposedness (Gaussian peak at 0.5)
                    val er = exp(-((r - 0.5f) * (r - 0.5f)) * invTwoExposeSq)
                    val eg = exp(-((g - 0.5f) * (g - 0.5f)) * invTwoExposeSq)
                    val eb = exp(-((b - 0.5f) * (b - 0.5f)) * invTwoExposeSq)
                    val eW = (er * eg * eb + 1e-4f).pow(exposednessPower)

                    rawW[idx] = cW * sW * eW
                }
            }
        }

        // Spatial 3x3 smoothing of weights to prevent exposure seams/halos
        val smoothedWeights = Array(frames.size) { idx -> boxBlur3x3(weights[idx], width, height) }

        val out = IntArray(count)
        for (i in 0 until count) {
            var wSum = 0f
            for (fIdx in frames.indices) {
                wSum += smoothedWeights[fIdx][i]
            }
            val invSum = if (wSum > 1e-6f) 1f / wSum else 1f / frames.size

            var accR = 0f
            var accG = 0f
            var accB = 0f
            for (fIdx in frames.indices) {
                val w = if (wSum > 1e-6f) smoothedWeights[fIdx][i] * invSum else invSum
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
        val luma = extractNormalizedLuma(frame)
        val baseLuma = boxBlur3x3(boxBlur3x3(luma, width, height), width, height)
        val out = IntArray(count)

        val clampedShadow = shadowLift.coerceIn(-0.5f, 1.0f)
        val clampedHighlight = highlightCompress.coerceIn(0f, 1.0f)

        for (i in 0 until count) {
            val px = frame.argb[i]
            val a = (px ushr 24) and 0xFF
            val r = ((px ushr 16) and 0xFF) / 255f
            val g = ((px ushr 8) and 0xFF) / 255f
            val b = (px and 0xFF) / 255f

            val l = max(1e-4f, luma[i])
            val bl = baseLuma[i]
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
        val out = IntArray(w * h)
        for (y in 0 until h) {
            for (x in 0 until w) {
                val idx = y * w + x
                val px = frame.argb[idx]
                val r = ((px ushr 16) and 0xFF).toFloat()
                val g = ((px ushr 8) and 0xFF).toFloat()
                val b = (px and 0xFF).toFloat()
                val luma = (0.2126f * r + 0.7152f * g + 0.0722f * b) / 255f

                if (luma > 0.30f || x == 0 || y == 0 || x == w - 1 || y == h - 1) {
                    out[idx] = px
                    continue
                }

                // Smooth chroma difference (R-G, B-G) in shadows while preserving crisp luminance
                var sumRg = 0f
                var sumBg = 0f
                for (dy in -1..1) {
                    for (dx in -1..1) {
                        val n = frame.argb[(y + dy) * w + (x + dx)]
                        val nr = ((n ushr 16) and 0xFF).toFloat()
                        val ng = ((n ushr 8) and 0xFF).toFloat()
                        val nb = (n and 0xFF).toFloat()
                        sumRg += (nr - ng)
                        sumBg += (nb - ng)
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
                out[idx] = (a shl 24) or (fr shl 16) or (g.roundToInt() shl 8) or fb
            }
        }
        return FrameBuffer(w, h, out)
    }

    private fun extractNormalizedLuma(frame: FrameBuffer): FloatArray {
        val out = FloatArray(frame.argb.size)
        for (i in frame.argb.indices) {
            val px = frame.argb[i]
            val r = ((px ushr 16) and 0xFF) / 255f
            val g = ((px ushr 8) and 0xFF) / 255f
            val b = (px and 0xFF) / 255f
            out[i] = 0.2126f * r + 0.7152f * g + 0.0722f * b
        }
        return out
    }

    private fun computeLaplacianSharpness(luma: FloatArray, width: Int, height: Int): Float {
        if (width < 3 || height < 3) return 0f
        var sum = 0.0
        var sumSq = 0.0
        var count = 0
        val stepX = max(1, width / 64)
        val stepY = max(1, height / 64)
        for (y in 1 until height - 1 step stepY) {
            for (x in 1 until width - 1 step stepX) {
                val c = luma[y * width + x]
                val lap = 4f * c - luma[y * width + x - 1] - luma[y * width + x + 1] -
                    luma[(y - 1) * width + x] - luma[(y + 1) * width + x]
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
        refLuma: FloatArray,
        targetLuma: FloatArray,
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

        for (dy in -maxShift..maxShift step 2) {
            for (dx in -maxShift..maxShift step 2) {
                var sad = 0f
                var samples = 0
                for (y in margin until (height - margin) step stepY) {
                    val rowRef = y * width
                    val rowTarget = (y + dy) * width
                    for (x in margin until (width - margin) step stepX) {
                        sad += abs(refLuma[rowRef + x] - targetLuma[rowTarget + x + dx])
                        samples++
                    }
                }
                val avgSad = if (samples > 0) sad / samples else Float.MAX_VALUE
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
                var sad = 0f
                var samples = 0
                for (y in margin until (height - margin) step stepY) {
                    val rowRef = y * width
                    val rowTarget = (y + dy) * width
                    for (x in margin until (width - margin) step stepX) {
                        sad += abs(refLuma[rowRef + x] - targetLuma[rowTarget + x + dx])
                        samples++
                    }
                }
                val avgSad = if (samples > 0) sad / samples else Float.MAX_VALUE
                if (avgSad < bestSad) {
                    bestSad = avgSad
                    refinedDx = dx
                    refinedDy = dy
                }
            }
        }
        return refinedDx to refinedDy
    }

    private fun boxBlur3x3(src: FloatArray, width: Int, height: Int): FloatArray {
        val out = FloatArray(src.size)
        for (y in 0 until height) {
            val y0 = max(0, y - 1)
            val y2 = min(height - 1, y + 1)
            for (x in 0 until width) {
                val x0 = max(0, x - 1)
                val x2 = min(width - 1, x + 1)
                val sum = src[y0 * width + x0] + src[y0 * width + x] + src[y0 * width + x2] +
                    src[y * width + x0] + src[y * width + x] + src[y * width + x2] +
                    src[y2 * width + x0] + src[y2 * width + x] + src[y2 * width + x2]
                out[y * width + x] = sum / 9f
            }
        }
        return out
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
