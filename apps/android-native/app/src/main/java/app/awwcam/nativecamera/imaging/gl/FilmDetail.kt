package app.awwcam.nativecamera.imaging.gl

import app.awwcam.nativecamera.imaging.FilmProfile
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * How many pixels a picture is developed at. Noise, grain and soft edges are as large as a
 * pixel, so on the 12 or 50 megapixels of a phone they would be too fine to see. Developed
 * at the size the old camera had, a saved photo looks the way it did in the viewfinder.
 */
internal object FilmDetail {
    private const val DIGICAM = 1_536
    private const val FILM = 2_160

    /** Even a picture from a webcam is saved large enough for any screen. */
    private const val SMALLEST_PHOTO = 1_600

    data class Size(val width: Int, val height: Int) {
        val shortSide: Int get() = min(width, height)
    }

    /** Pixels along the short side, or the largest number when nothing should be lost. */
    fun of(profile: FilmProfile): Int = when {
        profile.detail > 0 -> profile.detail
        profile.category == "natural" -> Int.MAX_VALUE
        profile.engineGroup == "ccd" -> DIGICAM
        else -> FILM
    }

    fun gradeSize(width: Int, height: Int, profile: FilmProfile): Size = shrink(width, height, of(profile))

    fun photoSize(width: Int, height: Int, profile: FilmProfile): Size =
        shrink(width, height, max(of(profile), SMALLEST_PHOTO))

    /** Effects measured in pixels shrink along when there are fewer than the camera had. */
    fun effectScale(width: Int, height: Int, profile: FilmProfile): Float =
        if (profile.detail > 0) min(1f, min(width, height).toFloat() / profile.detail) else 1f

    private fun shrink(width: Int, height: Int, shortSide: Int): Size {
        val short = min(width, height)
        if (short <= shortSide) return Size(width, height)
        val scale = shortSide.toFloat() / short
        return Size((width * scale).roundToInt().coerceAtLeast(1), (height * scale).roundToInt().coerceAtLeast(1))
    }
}
