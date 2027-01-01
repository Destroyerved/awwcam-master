package app.awwcam.nativecamera.ui.camera

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.LabelledSlider
import app.awwcam.nativecamera.ui.components.LookPicture
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.components.lookCategoryLabel
import app.awwcam.nativecamera.ui.components.pictureId
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt

private const val FAVES = "faves"
private const val COLUMNS = 3

/** All looks, large enough to compare, with hearts for the ones to keep at hand. */
@Composable
fun LookPickerSheet(
    looks: List<FilmProfile>,
    favoriteIds: Set<String>,
    selectedId: String?,
    strength: Float,
    /** Null puts the look away. */
    onSelect: (FilmProfile?) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onStrengthChange: (Float) -> Unit,
    onDismiss: () -> Unit
) {
    // The order at the time of opening, so a card doesn't jump away when its heart is tapped.
    val shownLooks = remember(looks.size) { looks }
    val categories = remember(shownLooks) { shownLooks.map { it.category }.distinct().sorted() }
    var filter by remember { mutableStateOf<String?>(null) }
    val visible = when (filter) {
        null -> shownLooks
        FAVES -> shownLooks.filter { it.id in favoriteIds }
        else -> shownLooks.filter { it.category == filter }
    }
    val selected = shownLooks.firstOrNull { it.id == selectedId }

    AwwcamSheet(title = "Looks", onDismiss = onDismiss, isTall = true) {
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            AwwcamChip("All", selected = filter == null, onClick = { filter = null })
            AwwcamChip("Faves", selected = filter == FAVES, onClick = { filter = FAVES })
            categories.forEach { category ->
                AwwcamChip(lookCategoryLabel(category), selected = filter == category, onClick = { filter = category })
            }
        }

        if (selected != null) {
            InUse(selected, onPutAway = { onSelect(null) }) {
                LabelledSlider(
                    label = "Strength",
                    valueText = "${(strength * 100).roundToInt()}%",
                    value = strength,
                    range = 0.05f..1f,
                    onChange = onStrengthChange
                )
            }
        }

        if (visible.isEmpty()) {
            Text(
                "Nothing here yet. Tap the heart on a look you love and it moves to the front of the camera, too.",
                color = DesignTokens.Colors.TextSecondary,
                modifier = Modifier.padding(vertical = 24.dp)
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            visible.chunked(COLUMNS).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { look ->
                        LookCard(
                            look = look,
                            selected = look.id == selectedId,
                            isFavorite = look.id in favoriteIds,
                            onSelect = { onSelect(look) },
                            onToggleFavorite = { onToggleFavorite(look.id) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    repeat(COLUMNS - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** The look or camera you have now, with what can be changed about it. */
@Composable
internal fun InUse(profile: FilmProfile, onPutAway: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 8.dp)) {
                Text(
                    profile.displayName,
                    color = DesignTokens.Colors.TextPrimary,
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    profile.description,
                    color = DesignTokens.Colors.TextSecondary,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            TextButton(onClick = onPutAway) { Text("Put away", color = DesignTokens.Colors.AccentPink) }
        }
        Spacer(Modifier.height(8.dp))
        content()
    }
}

@Composable
private fun LookCard(
    look: FilmProfile,
    selected: Boolean,
    isFavorite: Boolean,
    onSelect: () -> Unit,
    onToggleFavorite: () -> Unit,
    modifier: Modifier = Modifier
) {
    val shape = RoundedCornerShape(DesignTokens.Radius.Md)
    Box(
        modifier = modifier
            .aspectRatio(0.8f)
            .clip(shape)
            .clickable(role = Role.Button, onClick = onSelect)
            .semantics { this.selected = selected }
            .border(3.dp, if (selected) DesignTokens.Colors.AccentPink else Color.Transparent, shape)
    ) {
        LookPicture(look.pictureId, Modifier.fillMaxSize())
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(0.55f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.78f))
            )
        )
        Text(
            look.displayName,
            color = Color.White,
            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.BottomStart).padding(horizontal = 10.dp, vertical = 8.dp)
        )
        IconButton(onClick = onToggleFavorite, modifier = Modifier.align(Alignment.TopEnd).size(44.dp)) {
            Icon(
                if (isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                contentDescription = if (isFavorite) "Remove ${look.displayName} from faves" else "Add ${look.displayName} to faves",
                tint = if (isFavorite) DesignTokens.Colors.AccentPink else Color.White,
                modifier = Modifier.size(22.dp)
            )
        }
    }
}
