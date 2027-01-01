package app.awwcam.nativecamera.ui.camera

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.CameraPicture
import app.awwcam.nativecamera.ui.components.CameraShot
import app.awwcam.nativecamera.ui.components.LabelledSlider
import app.awwcam.nativecamera.ui.components.SwitchRow
import app.awwcam.nativecamera.ui.components.cameraGroupLabel
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.components.note
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

private const val FAVES = "faves"
private const val COLUMNS = 2
private const val FIRST_ROWS = 4
private const val ROW_DELAY_MS = 50L

/** A shelf of cameras. Each card shows the camera and a photo it took. */
@Composable
internal fun CameraPickerSheet(
    cameras: List<FilmProfile>,
    favoriteIds: Set<String>,
    selectedId: String?,
    strength: Float,
    printFrame: Boolean,
    onSelect: (FilmProfile) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onStrengthChange: (Float) -> Unit,
    onPrintFrameChange: (Boolean) -> Unit,
    onDismiss: () -> Unit
) {
    // The order at the time of opening, so a card doesn't jump away when its heart is tapped.
    val shelf = remember(cameras.size) { cameras }
    val groups = remember(shelf) { GROUP_ORDER.filter { group -> shelf.any { it.camera?.group == group } } }
    var filter by remember { mutableStateOf<String?>(null) }
    val visible = when (filter) {
        null -> shelf
        FAVES -> shelf.filter { it.id in favoriteIds }
        else -> shelf.filter { it.camera?.group == filter }
    }
    val selected = shelf.firstOrNull { it.id == selectedId }
    // The sheet slides up with the cameras you see first. The ones further down follow.
    var rows by remember { mutableIntStateOf(FIRST_ROWS) }
    LaunchedEffect(shelf) {
        while (rows * COLUMNS < shelf.size) {
            delay(ROW_DELAY_MS)
            rows++
        }
    }

    AwwcamSheet(title = "Pick your camera", onDismiss = onDismiss) {
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            AwwcamChip("All", selected = filter == null, onClick = { filter = null })
            AwwcamChip("Faves", selected = filter == FAVES, onClick = { filter = FAVES })
            groups.forEach { group ->
                AwwcamChip(cameraGroupLabel(group), selected = filter == group, onClick = { filter = group })
            }
        }

        if (selected != null) {
            InHand(selected, strength, printFrame, onStrengthChange, onPrintFrameChange)
        }

        if (visible.isEmpty()) {
            Text(
                "Nothing here yet. Tap the heart on a camera you love and it moves to the front, too.",
                color = DesignTokens.Colors.TextSecondary,
                modifier = Modifier.padding(vertical = 24.dp)
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            visible.chunked(COLUMNS).take(rows).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { camera ->
                        CameraCard(
                            camera = camera,
                            selected = camera.id == selectedId,
                            isFavorite = camera.id in favoriteIds,
                            onSelect = { onSelect(camera) },
                            onToggleFavorite = { onToggleFavorite(camera.id) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    repeat(COLUMNS - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** The camera in use, with what can be changed about it. */
@Composable
private fun InHand(
    camera: FilmProfile,
    strength: Float,
    printFrame: Boolean,
    onStrengthChange: (Float) -> Unit,
    onPrintFrameChange: (Boolean) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Text(camera.displayName, color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.titleMedium)
        Text(
            camera.description,
            color = DesignTokens.Colors.TextSecondary,
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.padding(bottom = 8.dp)
        )
        if (camera.camera?.frame != PrintFrame.NONE) {
            SwitchRow(
                title = "White paper border",
                checked = printFrame,
                onCheckedChange = onPrintFrameChange
            )
        }
        LabelledSlider(
            label = "Strength",
            valueText = "${(strength * 100).roundToInt()}%",
            value = strength,
            range = 0.05f..1f,
            onChange = onStrengthChange
        )
    }
}

@Composable
private fun CameraCard(
    camera: FilmProfile,
    selected: Boolean,
    isFavorite: Boolean,
    onSelect: () -> Unit,
    onToggleFavorite: () -> Unit,
    modifier: Modifier = Modifier
) {
    val shape = RoundedCornerShape(DesignTokens.Radius.Md)
    Column(
        modifier = modifier
            .clip(shape)
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .clickable(role = Role.Button, onClick = onSelect)
            .semantics(mergeDescendants = true) { this.selected = selected }
            .border(3.dp, if (selected) DesignTokens.Colors.AccentPink else Color.Transparent, shape)
    ) {
        Box(Modifier.fillMaxWidth().aspectRatio(1.06f)) {
            CameraPicture(camera, Modifier.fillMaxSize(), inset = 10.dp)
            CameraShot(
                camera,
                Modifier
                    .align(Alignment.BottomStart)
                    .padding(start = 9.dp, bottom = 8.dp)
                    .rotate(-7f)
                    .shadow(6.dp, RoundedCornerShape(3.dp))
                    .background(Color.White, RoundedCornerShape(3.dp))
                    .padding(2.dp)
                    .width(44.dp)
                    .height(50.dp)
            )
            IconButton(onClick = onToggleFavorite, modifier = Modifier.align(Alignment.TopEnd).size(44.dp)) {
                Icon(
                    if (isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                    contentDescription = if (isFavorite) "Remove ${camera.displayName} from faves"
                    else "Add ${camera.displayName} to faves",
                    tint = if (isFavorite) DesignTokens.Colors.AccentPink else Color.White,
                    modifier = Modifier.size(22.dp)
                )
            }
        }
        Column(Modifier.heightIn(min = 68.dp).padding(horizontal = 12.dp, vertical = 9.dp)) {
            Text(
                camera.displayName,
                color = DesignTokens.Colors.TextPrimary,
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                camera.note,
                color = DesignTokens.Colors.TextSecondary,
                style = MaterialTheme.typography.labelSmall,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

private val GROUP_ORDER = listOf("digicam", "instant", "dslr", "film", "vintage", "video")
