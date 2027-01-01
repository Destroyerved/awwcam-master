package app.awwcam.nativecamera.imaging

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import kotlin.math.min
import kotlin.math.roundToInt

/** Paper around the picture on each side, as part of the picture's short side. */
data class PaperMargins(val left: Float, val top: Float, val right: Float, val bottom: Float) {
    /** The margins as seen on the portrait screen while the phone is turned by [degrees]. */
    fun onScreen(degrees: Int): PaperMargins = when (degrees) {
        90 -> PaperMargins(left = top, top = right, right = bottom, bottom = left)
        180 -> PaperMargins(left = right, top = bottom, right = left, bottom = top)
        270 -> PaperMargins(left = bottom, top = left, right = top, bottom = right)
        else -> this
    }
}

/** The paper some cameras print on. It is part of the saved photo and can be taken off in the editor. */
enum class PrintFrame(val id: String, val margins: PaperMargins, val paperTop: Int, val paperBottom: Int) {
    INSTANT("instant", PaperMargins(0.06f, 0.065f, 0.06f, 0.24f), 0xFFFBF9F5.toInt(), 0xFFF0ECE4.toInt()),
    BORDER("border", PaperMargins(0.045f, 0.045f, 0.045f, 0.045f), 0xFFF8F1E2.toInt(), 0xFFEEE4D0.toInt());

    /** Returns a print of [picture]. The picture itself stays as it is. */
    fun print(picture: Bitmap): Bitmap {
        val unit = min(picture.width, picture.height)
        val left = (margins.left * unit).roundToInt()
        val top = (margins.top * unit).roundToInt()
        val width = picture.width + left + (margins.right * unit).roundToInt()
        val height = picture.height + top + (margins.bottom * unit).roundToInt()
        val print = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(print)
        val paper = Paint(Paint.DITHER_FLAG).apply {
            shader = LinearGradient(0f, 0f, 0f, height.toFloat(), paperTop, paperBottom, Shader.TileMode.CLAMP)
        }
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paper)
        canvas.drawBitmap(picture, left.toFloat(), top.toFloat(), null)
        // The picture lies a little deeper than the paper
        val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = (unit * 0.003f).coerceAtLeast(1f)
            color = Color.argb(70, 60, 40, 40)
        }
        canvas.drawRect(
            left.toFloat(), top.toFloat(), (left + picture.width).toFloat(), (top + picture.height).toFloat(), edge
        )
        return print
    }

    companion object {
        const val NONE = "none"

        fun of(id: String?): PrintFrame? = entries.firstOrNull { it.id == id }
    }
}
