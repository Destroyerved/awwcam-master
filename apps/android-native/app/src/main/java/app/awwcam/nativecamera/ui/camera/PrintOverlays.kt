package app.awwcam.nativecamera.ui.camera

import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.camera.controller.ViewfinderFrame
import app.awwcam.nativecamera.imaging.DateStamp
import app.awwcam.nativecamera.imaging.PrintFrame

/** The paper around the live picture, which the saved photo has as well. */
@Composable
internal fun PrintPaper(print: PrintFrame, place: ViewfinderFrame) {
    with(LocalDensity.current) {
        Box(
            Modifier
                .offset { IntOffset(place.left, place.top) }
                .size(place.width.toDp(), place.height.toDp())
                .background(
                    Brush.verticalGradient(listOf(Color(print.paperTop), Color(print.paperBottom))),
                    RoundedCornerShape(5.dp)
                )
        )
    }
}

/** The date where it will be on the photo, which is the lower right corner however the phone is held. */
@Composable
internal fun LiveDateStamp(color: String?, deviceRotation: Int) {
    val tint = remember(color) { DateStamp.parseColor(color) }
    Canvas(Modifier.fillMaxSize()) {
        drawIntoCanvas { canvas ->
            val paper = canvas.nativeCanvas
            val sideways = deviceRotation % 180 != 0
            paper.save()
            when (deviceRotation) {
                90 -> paper.translate(0f, size.height)
                180 -> paper.translate(size.width, size.height)
                270 -> paper.translate(size.width, 0f)
            }
            paper.rotate(-deviceRotation.toFloat())
            DateStamp.draw(
                paper,
                width = if (sideways) size.height else size.width,
                height = if (sideways) size.width else size.height,
                timestampMs = System.currentTimeMillis(),
                color = tint
            )
            paper.restore()
        }
    }
}

/** Selfie cameras have no flash, so the whole screen lights up as brightly as it can. */
@Composable
internal fun ScreenLight(activity: Activity?) {
    DisposableEffect(activity) {
        fun setBrightness(value: Float) {
            val window = activity?.window ?: return
            window.attributes = window.attributes.apply { screenBrightness = value }
        }
        setBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL)
        onDispose { setBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE) }
    }
    Box(Modifier.fillMaxSize().background(Color(0xFFFFF7EE)))
}
