package app.awwcam.nativecamera.ui.camera

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FormatCategory
import app.awwcam.nativecamera.imaging.FormatPreset
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.SectionTitle
import app.awwcam.nativecamera.ui.theme.DesignTokens

private const val COLUMNS = 4

/** Every picture shape, drawn the way it looks while the phone is held the way it is now. */
@Composable
internal fun ShapeSheet(
    title: String,
    selected: String,
    deviceRotation: Int,
    onSelect: (String) -> Unit,
    onDismiss: () -> Unit
) {
    AwwcamSheet(title = title, onDismiss = onDismiss) {
        FormatCategory.entries.forEach { category ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SectionTitle(category.title)
                CameraFormats.presets.filter { it.category == category }.chunked(COLUMNS).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { preset ->
                            ShapeTile(
                                preset = preset,
                                aspect = ViewfinderGeometry.screenAspect(preset.id, deviceRotation),
                                selected = preset.id == selected,
                                onClick = { onSelect(preset.id) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        repeat(COLUMNS - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ShapeTile(
    preset: FormatPreset,
    aspect: Float,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier
) {
    val content = if (selected) DesignTokens.Colors.Ink else DesignTokens.Colors.TextPrimary
    val label = CameraFormats.chipLabel(preset.id)
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (selected) DesignTokens.Colors.AccentBlush else DesignTokens.Colors.BgSurfaceElevated)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                this.selected = selected
                contentDescription = "$label, ${preset.name}"
            }
            .padding(horizontal = 4.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(Modifier.fillMaxWidth().height(46.dp), contentAlignment = Alignment.Center) {
            val longEdge = 44.dp
            Box(
                Modifier
                    .size(
                        width = if (aspect >= 1f) longEdge else longEdge * aspect,
                        height = if (aspect >= 1f) longEdge / aspect else longEdge
                    )
                    .clip(RoundedCornerShape(5.dp))
                    .background(if (selected) DesignTokens.Colors.AccentPink else Color.Transparent)
                    .border(2.dp, if (selected) Color.Transparent else content, RoundedCornerShape(5.dp))
            )
        }
        Text(
            label,
            color = content,
            textAlign = TextAlign.Center,
            maxLines = 1,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
            modifier = Modifier.padding(top = 6.dp)
        )
        Text(
            preset.name,
            color = if (selected) DesignTokens.Colors.Ink else DesignTokens.Colors.TextSecondary,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.labelSmall
        )
    }
}
