package app.awwcam.nativecamera.imaging

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.min

/** The glowing date in the corner of a photo, made of little light bars like on the real ones. */
object DateStamp {
    const val AMBER = "#FF8A24"

    private const val ALL_OFF = 0

    // Bars: 1 top, 2 upper right, 4 lower right, 8 bottom, 16 lower left, 32 upper left, 64 middle
    private val DIGITS = intArrayOf(63, 6, 91, 79, 102, 109, 125, 7, 127, 111)

    fun text(timestampMs: Long): String = SimpleDateFormat("''yy MM dd", Locale.US).format(Date(timestampMs))

    fun parseColor(value: String?): Int =
        runCatching { Color.parseColor(value) }.getOrDefault(Color.parseColor(AMBER))

    /** Draws the date into the lower right corner of a picture of [width] by [height]. */
    fun draw(canvas: Canvas, width: Float, height: Float, timestampMs: Long, color: Int) {
        val tall = min(width, height) * 0.042f
        val wide = tall * 0.5f
        val bar = tall * 0.13f
        val stamp = text(timestampMs)
        fun advance(char: Char) = when (char) {
            ' ' -> tall * 0.45f
            '\'' -> tall * 0.3f
            else -> wide + tall * 0.26f
        }

        val bars = Path()
        var x = 0f
        for (char in stamp) {
            if (char == '\'') {
                bars.moveTo(x + bar, 0f)
                bars.lineTo(x + bar * 0.7f, tall * 0.24f)
            } else {
                addDigit(bars, x, wide, tall, bar, DIGITS.getOrElse(char - '0') { ALL_OFF })
            }
            x += advance(char)
        }

        canvas.save()
        canvas.translate(width - width * 0.06f - x, height - height * 0.06f - tall)
        canvas.skew(-0.09f, 0f)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
        }
        fun layer(thickness: Float, alpha: Int, tint: Int = color) {
            paint.strokeWidth = bar * thickness
            paint.color = tint
            paint.alpha = alpha
            canvas.drawPath(bars, paint)
        }
        layer(4.6f, 22)
        layer(3.2f, 40)
        layer(2f, 84)
        layer(1f, 255)
        layer(0.4f, 150, Color.rgb(255, 240, 214))
        canvas.restore()
    }

    private fun addDigit(path: Path, x: Float, wide: Float, tall: Float, bar: Float, lit: Int) {
        val gap = bar * 0.75f
        val middle = tall / 2
        fun line(bit: Int, x1: Float, y1: Float, x2: Float, y2: Float) {
            if (lit and bit == 0) return
            path.moveTo(x + x1, y1)
            path.lineTo(x + x2, y2)
        }
        line(1, gap, 0f, wide - gap, 0f)
        line(2, wide, gap, wide, middle - gap)
        line(4, wide, middle + gap, wide, tall - gap)
        line(8, gap, tall, wide - gap, tall)
        line(16, 0f, middle + gap, 0f, tall - gap)
        line(32, 0f, gap, 0f, middle - gap)
        line(64, gap, middle, wide - gap, middle)
    }
}
