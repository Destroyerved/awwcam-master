package app.awwcam.nativecamera.ui.camera

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.camera.controller.GridOverlayMode
import app.awwcam.nativecamera.camera.controller.LiveAnalysisMetrics
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.abs
import kotlin.math.roundToInt

@Composable
fun GridOverlay(mode: GridOverlayMode, modifier: Modifier = Modifier) {
    if (mode == GridOverlayMode.OFF) return
    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        val lineColor = Color.White.copy(alpha = 0.28f)
        val stroke = 1.dp.toPx()

        when (mode) {
            GridOverlayMode.THIRDS -> {
                for (i in 1..2) {
                    val x = w * (i / 3f)
                    val y = h * (i / 3f)
                    drawLine(lineColor, Offset(x, 0f), Offset(x, h), stroke)
                    drawLine(lineColor, Offset(0f, y), Offset(w, y), stroke)
                }
            }
            GridOverlayMode.GOLDEN -> {
                val p1 = 0.382f
                val p2 = 0.618f
                drawLine(lineColor, Offset(w * p1, 0f), Offset(w * p1, h), stroke)
                drawLine(lineColor, Offset(w * p2, 0f), Offset(w * p2, h), stroke)
                drawLine(lineColor, Offset(0f, h * p1), Offset(w, h * p1), stroke)
                drawLine(lineColor, Offset(0f, h * p2), Offset(w, h * p2), stroke)
            }
            GridOverlayMode.SQUARE -> {
                val side = minOf(w, h)
                val left = (w - side) / 2f
                val top = (h - side) / 2f
                drawRect(
                    color = Color.White.copy(alpha = 0.7f),
                    topLeft = Offset(left, top),
                    size = Size(side, side),
                    style = Stroke(width = 1.5.dp.toPx())
                )
            }
            GridOverlayMode.OFF -> Unit
        }
    }
}

/** A line that turns green as soon as the phone is straight. */
@Composable
fun HorizonLevelOverlay(rollDegrees: Float, modifier: Modifier = Modifier) {
    val isLevel = abs(rollDegrees) <= 1.2f
    val color = if (isLevel) DesignTokens.Colors.StatusSuccess else Color.White.copy(alpha = 0.9f)

    Canvas(modifier = modifier.size(150.dp, 90.dp)) {
        val fixed = Color.White.copy(alpha = 0.45f)
        val stroke = 2.dp.toPx()
        val half = 44.dp.toPx()
        val tick = 12.dp.toPx()
        drawLine(fixed, Offset(center.x - half - tick, center.y), Offset(center.x - half, center.y), stroke, StrokeCap.Round)
        drawLine(fixed, Offset(center.x + half, center.y), Offset(center.x + half + tick, center.y), stroke, StrokeCap.Round)
        rotate(rollDegrees) {
            val edge = half - 5.dp.toPx()
            drawLine(color, Offset(center.x - edge, center.y), Offset(center.x + edge, center.y), stroke, StrokeCap.Round)
        }
    }
}

@Composable
fun LiveHistogramHud(
    metrics: LiveAnalysisMetrics,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f), RoundedCornerShape(DesignTokens.Radius.Md))
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Canvas(modifier = Modifier.size(116.dp, 42.dp)) {
            val w = size.width
            val h = size.height
            val bins = metrics.lumaBins.size.coerceAtLeast(2)
            val stepX = w / (bins - 1)

            fun drawChannel(values: List<Float>, color: Color, fillAlpha: Float) {
                if (values.size < 2) return
                val linePath = Path()
                val fillPath = Path()
                fillPath.moveTo(0f, h)
                values.forEachIndexed { idx, v ->
                    val x = idx * stepX
                    val y = h - (v.coerceIn(0f, 1f) * h)
                    if (idx == 0) linePath.moveTo(x, y) else linePath.lineTo(x, y)
                    fillPath.lineTo(x, y)
                }
                fillPath.lineTo(w, h)
                fillPath.close()
                drawPath(fillPath, color = color.copy(alpha = fillAlpha))
                drawPath(linePath, color = color.copy(alpha = 0.85f), style = Stroke(1.dp.toPx()))
            }

            drawChannel(metrics.redBins, Color(0xFFEF4444), 0.14f)
            drawChannel(metrics.greenBins, Color(0xFF22C55E), 0.14f)
            drawChannel(metrics.blueBins, Color(0xFF38BDF8), 0.14f)
            drawChannel(metrics.lumaBins, Color.White, 0.22f)
        }
        Row(
            modifier = Modifier.width(116.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Bright ${metrics.highlightClippingPercent.roundToInt()}%",
                color = if (metrics.highlightClippingPercent > 5f) DesignTokens.Colors.AccentButter else DesignTokens.Colors.TextSecondary,
                style = MaterialTheme.typography.labelSmall
            )
            Text(
                text = "Sharp ${(metrics.focusPeakingScore * 100).roundToInt()}",
                color = DesignTokens.Colors.AccentIce,
                style = MaterialTheme.typography.labelSmall
            )
        }
    }
}

/** Shows where the picture was tapped, and how much brighter or darker it was made since. */
@Composable
fun FocusReticleOverlay(
    tapPoint: Offset?,
    aeLocked: Boolean,
    ev: Float,
    viewWidthPx: Float,
    viewHeightPx: Float
) {
    if (tapPoint == null) return
    val color = if (aeLocked) DesignTokens.Colors.AccentButter else Color.White
    val scale = remember(tapPoint) { Animatable(1.35f) }
    LaunchedEffect(tapPoint) { scale.animateTo(1f, spring(dampingRatio = Spring.DampingRatioMediumBouncy)) }
    val center = Offset(tapPoint.x * viewWidthPx, tapPoint.y * viewHeightPx)

    Canvas(Modifier.fillMaxSize()) {
        val half = 34.dp.toPx() * scale.value
        val corner = 11.dp.toPx()
        val stroke = 2.dp.toPx()
        // Only the corners of the square, so the subject stays visible
        for (sx in listOf(-1f, 1f)) for (sy in listOf(-1f, 1f)) {
            val x = center.x + sx * half
            val y = center.y + sy * half
            val path = Path().apply {
                moveTo(x - sx * corner, y)
                lineTo(x - sx * corner * 0.45f, y)
                quadraticTo(x, y, x, y - sy * corner * 0.45f)
                lineTo(x, y - sy * corner)
            }
            drawPath(path, color, style = Stroke(stroke, cap = StrokeCap.Round))
        }
    }
    val label = when {
        aeLocked -> "Locked"
        abs(ev) >= 0.05f -> "${if (ev > 0) "+" else ""}${"%.1f".format(ev)}"
        else -> return
    }
    Box(
        modifier = Modifier.offset {
            val gap = 44.dp.roundToPx()
            // Below the square, or above it when that would run off the picture
            val y = if (center.y + gap * 2 < viewHeightPx) center.y + gap else center.y - gap * 1.7f
            IntOffset(center.x.roundToInt() - 40.dp.roundToPx(), y.roundToInt())
        }.width(80.dp),
        contentAlignment = Alignment.Center
    ) {
        StatusBadge(label, color)
    }
}
