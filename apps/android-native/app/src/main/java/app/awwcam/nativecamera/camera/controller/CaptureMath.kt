package app.awwcam.nativecamera.camera.controller

import app.awwcam.nativecamera.camera.capabilities.IntRangeBounds
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import kotlin.math.roundToInt

/** Orientation and exposure maths shared by the CameraX and Camera2 capture paths. */
object CaptureMath {
    /**
     * Converts the accelerometer reading (clockwise degrees the phone is turned
     * from upright) to the matching `Surface.ROTATION_*` value for CameraX.
     */
    fun surfaceRotationFor(deviceRotationDegrees: Int): Int =
        when (((deviceRotationDegrees % 360) + 360) % 360) {
            90 -> 3 // Surface.ROTATION_270
            180 -> 2 // Surface.ROTATION_180
            270 -> 1 // Surface.ROTATION_90
            else -> 0 // Surface.ROTATION_0
        }

    /** Zoom that makes a combined camera show the field of view of one of its lenses. */
    fun parentZoom(lensEquivalentMm: Float?, parentEquivalentMm: Float?): Float {
        if (lensEquivalentMm == null || parentEquivalentMm == null) return 1f
        if (lensEquivalentMm <= 0f || parentEquivalentMm <= 0f) return 1f
        return lensEquivalentMm / parentEquivalentMm
    }

    /** Clockwise rotation that makes a raw sensor image upright. */
    fun imageRotation(sensorOrientation: Int, deviceRotationDegrees: Int, facing: LensFacing): Int {
        val signed = if (facing == LensFacing.FRONT) -deviceRotationDegrees else deviceRotationDegrees
        return ((sensorOrientation + signed) % 360 + 360) % 360
    }

    /**
     * Exposure-compensation indices for a dark / normal / bright bracket.
     * Cameras differ widely in what one index means (1/2, 1/3, 1/6 or 1/10 EV),
     * so the spread is worked out in EV and then converted.
     */
    fun bracketIndices(
        currentIndex: Int,
        range: IntRangeBounds,
        stepEv: Float,
        spreadEv: Float = HDR_SPREAD_EV
    ): List<Int> {
        val delta = if (stepEv > 0f) (spreadEv / stepEv).roundToInt().coerceAtLeast(1) else 0
        val middle = currentIndex.coerceIn(range.min, range.max)
        return listOf(
            (middle - delta).coerceAtLeast(range.min),
            middle,
            (middle + delta).coerceAtMost(range.max)
        )
    }

    data class WhiteBalanceGains(val red: Float, val green: Float, val blue: Float)

    /**
     * Channel gains that neutralise light of [kelvin]. Warm light (low Kelvin) is
     * short of blue, so blue is boosted and the picture gets cooler, matching the
     * Tungsten preset and every other camera's Kelvin dial.
     *
     * The anchors are typical phone-sensor gains, not a calibration for one sensor.
     */
    fun whiteBalanceGains(kelvin: Int, tint: Float): WhiteBalanceGains {
        val mired = 1_000_000f / kelvin.coerceIn(2200, 9500)
        val warmth = (mired - DAYLIGHT_MIRED) / (TUNGSTEN_MIRED - DAYLIGHT_MIRED)
        return WhiteBalanceGains(
            red = (2.0f - 0.75f * warmth).coerceIn(1f, 3.5f),
            green = (1f - tint.coerceIn(-1f, 1f) * 0.25f).coerceIn(0.75f, 1.25f),
            blue = (1.5f + 1.1f * warmth).coerceIn(1f, 3.5f)
        )
    }

    const val HDR_SPREAD_EV = 2f
    private const val DAYLIGHT_MIRED = 1_000_000f / 6500f
    private const val TUNGSTEN_MIRED = 1_000_000f / 2856f
}
