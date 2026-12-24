package app.awwcam.nativecamera.camera.controller

import app.awwcam.nativecamera.imaging.CameraFormats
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
    /** CameraX photo streams are 4:3; video is 16:9. Both are shown upright. */
    private const val PHOTO_STREAM_ASPECT = 3f / 4f
    private const val VIDEO_STREAM_ASPECT = 9f / 16f

    /** Width / height of the viewfinder on the portrait screen. */
    fun screenAspect(aspectRatio: String, isVideo: Boolean, deviceRotationDegrees: Int): Float {
        if (isVideo) return VIDEO_STREAM_ASPECT
        val sceneIsPortrait = deviceRotationDegrees % 180 == 0
        val sceneRatio = CameraFormats.sceneCropRatio(aspectRatio, sceneIsPortrait)
            ?: return PHOTO_STREAM_ASPECT
        return if (sceneIsPortrait) sceneRatio else 1f / sceneRatio
    }

    /**
     * Fits a picture of [aspect] on the screen, centred between the top bar and
     * the capture deck when there is room and overlapping them when there is not.
     */
    fun fit(screenWidth: Int, screenHeight: Int, topBar: Int, bottomDeck: Int, aspect: Float): ViewfinderFrame {
        if (screenWidth <= 0 || screenHeight <= 0 || aspect <= 0f) {
            return ViewfinderFrame(0, 0, screenWidth.coerceAtLeast(0), screenHeight.coerceAtLeast(0))
        }
        var width = screenWidth
        var height = (width / aspect).roundToInt()
        if (height > screenHeight) {
            height = screenHeight
            width = (height * aspect).roundToInt()
        }
        width = width.coerceIn(1, screenWidth)
        height = height.coerceIn(1, screenHeight)

        val clearHeight = screenHeight - topBar - bottomDeck
        val top = if (height <= clearHeight) {
            topBar + (clearHeight - height) / 2
        } else {
            minOf(topBar, screenHeight - height)
        }
        return ViewfinderFrame((screenWidth - width) / 2, top.coerceAtLeast(0), width, height)
    }

    /**
     * Converts a tap on the viewfinder (0..1) to the matching point of the whole
     * camera picture, which can extend past the edges of a cropped viewfinder.
     */
    fun toStreamPoint(x: Float, y: Float, viewAspect: Float, isVideo: Boolean): Pair<Float, Float> {
        val (scaleX, scaleY) = visibleFraction(
            contentAspect = if (isVideo) VIDEO_STREAM_ASPECT else PHOTO_STREAM_ASPECT,
            viewAspect = viewAspect
        )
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
