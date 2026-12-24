package app.awwcam.nativecamera.ui.camera

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
import androidx.compose.ui.input.pointer.positionChanged
import kotlin.math.abs

private enum class ViewfinderDrag { UNDECIDED, VERTICAL, HORIZONTAL, PINCH }

/**
 * Pinch, vertical drag and horizontal swipe on the viewfinder, decided in one place.
 *
 * Separate pinch and drag detectors fight over the same fingers: whichever
 * claims the touch first cancels the other, so a pinch would stop zooming as
 * soon as a finger had moved a few millimetres. Here a second finger always
 * turns the gesture into a pinch, and it stays one until every finger is lifted.
 */
@Composable
internal fun Modifier.viewfinderGestures(
    onZoom: (Float) -> Unit,
    onVerticalDrag: (Float) -> Unit,
    onHorizontalSwipe: (Float) -> Unit
): Modifier {
    val currentOnZoom by rememberUpdatedState(onZoom)
    val currentOnVerticalDrag by rememberUpdatedState(onVerticalDrag)
    val currentOnHorizontalSwipe by rememberUpdatedState(onHorizontalSwipe)

    return pointerInput(Unit) {
        awaitEachGesture {
            awaitFirstDown(requireUnconsumed = false)
            var drag = ViewfinderDrag.UNDECIDED
            var travel = Offset.Zero

            while (true) {
                val event = awaitPointerEvent()
                val pressed = event.changes.filter { it.pressed }
                if (pressed.isEmpty()) break

                if (pressed.size > 1) {
                    drag = ViewfinderDrag.PINCH
                    val zoom = event.calculateZoom()
                    if (zoom != 1f) currentOnZoom(zoom)
                    event.changes.forEach { if (it.positionChanged()) it.consume() }
                    continue
                }
                if (drag == ViewfinderDrag.PINCH) continue

                val change = pressed.first()
                val step = change.positionChange()
                travel += step
                if (drag == ViewfinderDrag.UNDECIDED && travel.getDistance() > viewConfiguration.touchSlop) {
                    drag = if (abs(travel.y) > abs(travel.x)) ViewfinderDrag.VERTICAL else ViewfinderDrag.HORIZONTAL
                }
                if (drag != ViewfinderDrag.UNDECIDED) change.consume()
                if (drag == ViewfinderDrag.VERTICAL) currentOnVerticalDrag(step.y)
            }

            if (drag == ViewfinderDrag.HORIZONTAL) currentOnHorizontalSwipe(travel.x)
        }
    }
}
