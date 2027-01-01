package app.awwcam.nativecamera.camera.controller

import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.PaperMargins
import kotlin.math.abs
import kotlin.math.roundToInt

/** Position of the live picture on the screen, in pixels. */
data class ViewfinderFrame(val left: Int, val top: Int, val width: Int, val height: Int)

/**
 * Layout maths that keeps the viewfinder honest: it is shaped like the photo
 * that will be saved, and the camera stream is cropped (never stretched) to fill it.
 *
 * The camera screen is locked to portrait, so "screen" always means a portrait
 * phone, while the scene can be landscape when the phone is held sideways.
 */
object ViewfinderGeometry {
    /** Camera streams shown upright: the whole sensor (4:3), or 16:9 for tall video. */
    const val FULL_STREAM_ASPECT = 3f / 4f
    const val WIDE_STREAM_ASPECT = 9f / 16f
    private const val WIDE_STREAM_LIMIT = 0.6f

    /** Width / height of the picture on the portrait screen, for photos and video alike. */
    fun screenAspect(aspectRatio: String, deviceRotationDegrees: Int): Float {
        val sceneIsPortrait = deviceRotationDegrees % 180 == 0
        val sceneRatio = CameraFormats.sceneCropRatio(aspectRatio, sceneIsPortrait)
            ?: return FULL_STREAM_ASPECT
        return if (sceneIsPortrait) sceneRatio else 1f / sceneRatio
    }

    /**
     * Shape of the camera stream a picture of [viewAspect] is cut from. 16:9 video has
     * its own stream with more detail; anything less tall is cut from the whole sensor
     * picture, so a clip shows as much of the scene as a photo in the same format.
     */
    fun streamAspect(isVideo: Boolean, viewAspect: Float): Float =
        if (isVideo && viewAspect < WIDE_STREAM_LIMIT) WIDE_STREAM_ASPECT else FULL_STREAM_ASPECT

    /**
     * Fits a picture of [aspect] between the top bar and the capture deck. The whole
     * picture stays visible: if a part were hidden behind the controls, tall formats
     * would all look the same and photos would contain things nobody saw.
     */
    fun fit(screenWidth: Int, screenHeight: Int, topBar: Int, bottomDeck: Int, aspect: Float): ViewfinderFrame {
        val clearHeight = screenHeight - topBar - bottomDeck
        if (screenWidth <= 0 || clearHeight <= 0 || aspect <= 0f) {
            return ViewfinderFrame(0, 0, screenWidth.coerceAtLeast(0), screenHeight.coerceAtLeast(0))
        }
        val width = minOf(screenWidth, (clearHeight * aspect).roundToInt()).coerceAtLeast(1)
        val height = (width / aspect).roundToInt().coerceIn(1, clearHeight)
        return ViewfinderFrame(
            left = (screenWidth - width) / 2,
            top = topBar + (clearHeight - height) / 2,
            width = width,
            height = height
        )
    }

    /** Where the paper of a print and the picture on it go when they have to fit together. */
    fun fitPrint(
        screenWidth: Int,
        screenHeight: Int,
        topBar: Int,
        bottomDeck: Int,
        aspect: Float,
        margins: PaperMargins
    ): Pair<ViewfinderFrame, ViewfinderFrame> {
        // Measured in short sides of the picture, like the margins.
        val width = if (aspect >= 1f) aspect else 1f
        val height = if (aspect >= 1f) 1f else 1f / aspect
        val paperWidth = width + margins.left + margins.right
        val paperHeight = height + margins.top + margins.bottom
        val paper = fit(screenWidth, screenHeight, topBar, bottomDeck, paperWidth / paperHeight)
        val unit = paper.width / paperWidth
        return paper to ViewfinderFrame(
            left = paper.left + (margins.left * unit).roundToInt(),
            top = paper.top + (margins.top * unit).roundToInt(),
            width = (width * unit).roundToInt().coerceAtLeast(1),
            height = (height * unit).roundToInt().coerceAtLeast(1)
        )
    }

    /**
     * Converts a tap on the viewfinder (0..1) to the matching point of the whole
     * camera picture, which can extend past the edges of a cropped viewfinder.
     */
    fun toStreamPoint(x: Float, y: Float, viewAspect: Float, streamAspect: Float): Pair<Float, Float> {
        val (scaleX, scaleY) = visibleFraction(contentAspect = streamAspect, viewAspect = viewAspect)
        return (0.5f + (x - 0.5f) * scaleX) to (0.5f + (y - 0.5f) * scaleY)
    }

    /** How much of the camera picture stays visible in each direction after cropping. */
    private fun visibleFraction(contentAspect: Float, viewAspect: Float): Pair<Float, Float> = when {
        contentAspect <= 0f || viewAspect <= 0f -> 1f to 1f
        contentAspect > viewAspect -> (viewAspect / contentAspect) to 1f
        else -> 1f to (contentAspect / viewAspect)
    }

    /**
     * Column-major texture matrix that centre-crops a stream of [contentAspect]
     * to fill a view of [viewAspect] without distorting it.
     */
    fun centerCropMatrix(contentAspect: Float, viewAspect: Float, out: FloatArray) {
        val (scaleX, scaleY) = visibleFraction(contentAspect, viewAspect)
        out.fill(0f)
        out[0] = scaleX
        out[5] = scaleY
        out[10] = 1f
        out[12] = (1f - scaleX) / 2f
        out[13] = (1f - scaleY) / 2f
        out[15] = 1f
    }

    /**
     * Aspect of the upright picture inside a camera buffer. The SurfaceTexture
     * transform says whether the buffer is stored sideways, which is the usual
     * case because phone sensors are mounted at 90 degrees.
     */
    fun uprightStreamAspect(bufferWidth: Int, bufferHeight: Int, transform: FloatArray): Float {
        if (bufferWidth <= 0 || bufferHeight <= 0) return 0f
        val sideways = abs(transform[1]) > abs(transform[0])
        return if (sideways) bufferHeight.toFloat() / bufferWidth else bufferWidth.toFloat() / bufferHeight
    }
}
