package app.awwcam.nativecamera.imaging.gl

import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.max

/**
 * CPU-side Gaussian blur weights shared by the real-time and offscreen GL pipelines.
 *
 * The shader used to evaluate exp() for every tap of every fragment. Pre-computing the
 * normalized kernel once on the CPU produces identical weights while removing 33
 * transcendental operations per fragment (66 per pixel across the two blur passes).
 */
object GaussianBlurKernel {
    const val MAX_HALF_TAPS = 16
    const val MAX_RADIUS = 24f
    const val WEIGHT_COUNT = MAX_HALF_TAPS * 2 + 1

    private val defaultWeightCache = ConcurrentHashMap<Float, FloatArray>()

    fun weightsForRadius(radius: Float, maxHalfTaps: Int = MAX_HALF_TAPS): FloatArray {
        require(maxHalfTaps >= 1) { "maxHalfTaps must be positive" }
        val clampedRadius = radius.coerceIn(1f, MAX_RADIUS)
        if (maxHalfTaps != MAX_HALF_TAPS) return computeWeights(clampedRadius, maxHalfTaps)
        return defaultWeightCache.computeIfAbsent(clampedRadius) {
            computeWeights(it, MAX_HALF_TAPS)
        }
    }

    private fun computeWeights(radius: Float, maxHalfTaps: Int): FloatArray {
        val count = maxHalfTaps * 2 + 1
        val weights = FloatArray(count)
        val r = radius.coerceIn(1f, MAX_RADIUS)
        val sigma = max(0.8f, r * 0.45f)
        val twoSigmaSq = 2.0 * sigma.toDouble() * sigma.toDouble()
        val integerRadius = ceil(r).toInt()
        var sum = 0.0
        for (i in -maxHalfTaps..maxHalfTaps) {
            if (abs(i) > integerRadius) continue
            val fi = i.toDouble()
            val w = exp(-(fi * fi) / twoSigmaSq)
            val index = i + maxHalfTaps
            weights[index] = w.toFloat()
            sum += weights[index].toDouble()
        }
        if (sum > 0.0) {
            val inv = (1.0 / sum).toFloat()
            for (i in weights.indices) {
                weights[i] *= inv
            }
        }
        return weights
    }
}
