package app.awwcam.nativecamera.ui.camera

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.camera.controller.GridOverlayMode
import app.awwcam.nativecamera.camera.controller.LiveAnalysisMetrics
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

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
                    color = DesignTokens.Colors.AccentFilmAmber.copy(alpha = 0.55f),
                    topLeft = Offset(left, top),
                    size = androidx.compose.ui.geometry.Size(side, side),
                    style = Stroke(width = 1.5.dp.toPx())
                )
            }
            GridOverlayMode.OFF -> Unit
        }
    }
}

@Composable
fun HorizonLevelOverlay(rollDegrees: Float, modifier: Modifier = Modifier) {
    val isLevel = abs(rollDegrees) <= 1.2f
    val color = if (isLevel) DesignTokens.Colors.StatusSuccess else DesignTokens.Colors.TextPrimary.copy(alpha = 0.85f)

    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.size(120.dp, 36.dp)) {
            val cx = size.width / 2f
            val cy = size.height / 2f
            val rad = Math.toRadians(rollDegrees.toDouble())
            val halfSpan = 42.dp.toPx()
            val gap = 12.dp.toPx()

            // Fixed horizontal reference ticks
            drawLine(
                color = Color.White.copy(alpha = 0.35f),
                start = Offset(cx - halfSpan - 8.dp.toPx(), cy),
                end = Offset(cx - halfSpan, cy),
                strokeWidth = 1.5.dp.toPx()
            )
            drawLine(
                color = Color.White.copy(alpha = 0.35f),
                start = Offset(cx + halfSpan, cy),
                end = Offset(cx + halfSpan + 8.dp.toPx(), cy),
                strokeWidth = 1.5.dp.toPx()
            )

            // Rotating horizon bar
            val dx = (cos(rad) * halfSpan).toFloat()
            val dy = (sin(rad) * halfSpan).toFloat()
            val gx = (cos(rad) * gap).toFloat()
            val gy = (sin(rad) * gap).toFloat()

            drawLine(color, Offset(cx - dx, cy - dy), Offset(cx - gx, cy - gy), 2.dp.toPx())
            drawLine(color, Offset(cx + gx, cy + gy), Offset(cx + dx, cy + dy), 2.dp.toPx())
            drawCircle(color = color, radius = 2.5.dp.toPx(), center = Offset(cx, cy))
        }
        Text(
            text = "${if (rollDegrees > 0) "+" else ""}${"%.1f".format(rollDegrees)}°",
            color = color,
            fontSize = 9.sp,
            fontFamily = FontFamily.Monospace,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(top = 24.dp)
        )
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
            .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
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
                text = "HI ${metrics.highlightClippingPercent.roundToInt()}%",
                color = if (metrics.highlightClippingPercent > 5f) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                fontSize = 9.sp,
                fontFamily = FontFamily.Monospace
            )
            Text(
                text = "EDGE ${(metrics.focusPeakingScore * 100).roundToInt()}",
                color = DesignTokens.Colors.AccentHudCyan,
                fontSize = 9.sp,
                fontFamily = FontFamily.Monospace
            )
        }
    }
}

@Composable
fun FocusReticleOverlay(
    tapPoint: Offset?,
    aeLocked: Boolean,
    evLabel: String,
    viewWidthPx: Float,
    viewHeightPx: Float
) {
    if (tapPoint == null) return
    val xPx = (tapPoint.x * viewWidthPx).roundToInt()
    val yPx = (tapPoint.y * viewHeightPx).roundToInt()
    val boxColor = if (aeLocked) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.AccentHudCyan

    Box(
        modifier = Modifier
            .offset { IntOffset(xPx - 44, yPx - 44) }
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .border(1.5.dp, boxColor, RoundedCornerShape(DesignTokens.Radius.Sm)),
                contentAlignment = Alignment.Center
            ) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .background(boxColor, RoundedCornerShape(50))
                )
            }
            Column(
                modifier = Modifier
                    .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f), RoundedCornerShape(DesignTokens.Radius.Sm))
                    .padding(horizontal = 4.dp, vertical = 2.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                if (aeLocked) {
                    Text(
                        text = "AE/AF",
                        color = DesignTokens.Colors.AccentFilmAmber,
                        fontSize = 8.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Text(
                    text = evLabel,
                    color = boxColor,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }
}
