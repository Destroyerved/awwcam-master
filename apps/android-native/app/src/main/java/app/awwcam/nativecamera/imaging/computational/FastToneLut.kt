package app.awwcam.nativecamera.imaging.computational

import kotlin.math.pow

/**
 * Small linear-interpolated lookup table for x^p on the unit interval.
 *
 * The multi-exposure fusion weight calculation evaluates exposedness^power for every
 * pixel of every bracket. Interpolating a 4096-sample table is visually identical to
 * pow() while avoiding millions of transcendental calls on a 12 MP capture.
 */
internal object FastToneLut {
    const val DEFAULT_SIZE = 4096

    fun buildUnitPowerLut(power: Float, size: Int = DEFAULT_SIZE): FloatArray {
        require(size >= 1) { "LUT size must be positive" }
        val lut = FloatArray(size + 1)
        val p = power.coerceAtLeast(0f)
        for (i in 0..size) {
            val x = i.toFloat() / size
            lut[i] = x.pow(p)
        }
        return lut
    }

    fun applyUnitPowerLut(value: Float, lut: FloatArray): Float {
        val clamped = value.coerceIn(0f, 1f)
        val last = lut.lastIndex
        if (last <= 0) return lut[0]
        val position = clamped * last
        val index = position.toInt()
        if (index >= last) return lut[last]
        val fraction = position - index
        return lut[index] + (lut[index + 1] - lut[index]) * fraction
    }
}
