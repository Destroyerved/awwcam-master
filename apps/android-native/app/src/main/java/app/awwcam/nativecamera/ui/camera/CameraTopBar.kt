package app.awwcam.nativecamera.ui.camera

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FlashAuto
import androidx.compose.material.icons.rounded.FlashOff
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Timer10
import androidx.compose.material.icons.rounded.Timer3
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.theme.DesignTokens

internal val TOP_BAR_HEIGHT = 56.dp

/** Flash, timer, shape and options: everything people change between two photos. */
@Composable
internal fun CameraTopBar(
    params: ActiveCameraParameters,
    flashChoices: List<FlashSetting>,
    optionsActive: Boolean,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onPickRatio: () -> Unit,
    onOpenOptions: () -> Unit
) {
    TopRow {
        if (flashChoices.isNotEmpty()) {
            val flash = params.flashSetting.takeIf { it in flashChoices } ?: FlashSetting.OFF
            GlassIconButton(
                icon = when (flash) {
                    FlashSetting.OFF -> Icons.Rounded.FlashOff
                    FlashSetting.AUTO -> Icons.Rounded.FlashAuto
                    FlashSetting.ON -> Icons.Rounded.FlashOn
                    FlashSetting.TORCH -> Icons.Rounded.FlashlightOn
                },
                label = "Flash: " + flash.label.lowercase(),
                tint = activeTint(flash != FlashSetting.OFF),
                onClick = {
                    val next = flashChoices[(flashChoices.indexOf(flash) + 1) % flashChoices.size]
                    onUpdateParams { it.copy(flashSetting = next) }
                }
            )
        } else {
            Spacer(Modifier.size(48.dp))
        }
        GlassIconButton(
            icon = when (params.timerSeconds) {
                0 -> Icons.Rounded.Timer
                3 -> Icons.Rounded.Timer3
                else -> Icons.Rounded.Timer10
            },
            label = if (params.timerSeconds == 0) "Timer: off" else "Timer: ${params.timerSeconds} seconds",
            tint = activeTint(params.timerSeconds > 0),
            onClick = { onUpdateParams { it.copy(timerSeconds = nextTimer(it.timerSeconds)) } }
        )
        RatioButton(CameraFormats.chipLabel(params.activeAspectRatio), onPickRatio)
        GlassIconButton(
            icon = Icons.Rounded.Tune,
            label = "Camera options",
            tint = activeTint(optionsActive),
            onClick = onOpenOptions
        )
    }
}

/** The everyday shapes, in place of the top bar so the picture stays in full view. */
@Composable
internal fun RatioPicker(selected: String, onSelect: (String) -> Unit, onMore: () -> Unit, onClose: () -> Unit) {
    BackHandler(onBack = onClose)
    val ratios = CameraFormats.quickPicks.let { if (selected in it) it else listOf(selected) + it }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(TOP_BAR_HEIGHT)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ratios.forEach { ratio ->
            AwwcamChip(CameraFormats.chipLabel(ratio), selected = ratio == selected, onClick = { onSelect(ratio) })
        }
        AwwcamChip("More", selected = false, onClick = onMore)
    }
}

/** How long the clip is. The other controls are locked while recording, so they make way. */
@Composable
internal fun RecordingTime(durationMs: Long) {
    val seconds = (durationMs / 1000L).toInt()
    TopRow(Arrangement.Center) {
        Row(
            modifier = Modifier
                .clip(CircleShape)
                .background(DesignTokens.Colors.BgSurfaceElevated)
                .padding(horizontal = 14.dp, vertical = 7.dp)
                .semantics(mergeDescendants = true) { contentDescription = "Recording" },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(Modifier.size(9.dp).background(DesignTokens.Colors.StatusDanger, CircleShape))
            Text(
                "%d:%02d".format(seconds / 60, seconds % 60),
                color = DesignTokens.Colors.TextPrimary,
                style = MaterialTheme.typography.labelLarge.copy(fontFeatureSettings = "tnum")
            )
        }
    }
}

/** Says how to get out of the countdown, in place of buttons that would get in its way. */
@Composable
internal fun CountdownHint() {
    TopRow(Arrangement.Center) { StatusBadge("Tap the shutter to cancel") }
}

/** Small reminder of a setting that changes the photo and is easy to forget. */
@Composable
internal fun StatusBadge(text: String, color: Color = DesignTokens.Colors.AccentButter) {
    Text(
        text = text,
        color = color,
        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
        modifier = Modifier
            .clip(CircleShape)
            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f))
            .padding(horizontal = 10.dp, vertical = 5.dp)
    )
}

@Composable
private fun TopRow(
    arrangement: Arrangement.Horizontal = Arrangement.SpaceBetween,
    content: @Composable RowScope.() -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth().height(TOP_BAR_HEIGHT).padding(horizontal = 14.dp),
        horizontalArrangement = arrangement,
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

@Composable
private fun RatioButton(label: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .height(48.dp)
            .widthIn(min = 64.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = "Photo shape: $label" },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = DesignTokens.Colors.TextPrimary,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold, fontSize = 13.sp),
            maxLines = 1,
            modifier = Modifier
                .border(1.5.dp, DesignTokens.Colors.TextPrimary, RoundedCornerShape(8.dp))
                .padding(horizontal = 7.dp, vertical = 3.dp)
        )
    }
}

private fun activeTint(active: Boolean) =
    if (active) DesignTokens.Colors.AccentButter else DesignTokens.Colors.TextPrimary

private fun nextTimer(seconds: Int): Int = when (seconds) {
    0 -> 3
    3 -> 10
    else -> 0
}
