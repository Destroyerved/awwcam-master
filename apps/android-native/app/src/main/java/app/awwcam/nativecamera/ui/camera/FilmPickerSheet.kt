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
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt

/**
 * Compact film stock strip used on the viewfinder. Tapping the leading MIX
 * chip opens the full film browser (categories, favorites, strength).
 */
@Composable
fun FilmStrip(
    profiles: List<FilmProfile>,
    selectedProfileId: String,
    filmStrength: Float,
    onSelectProfile: (FilmProfile) -> Unit,
    onOpenPicker: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .padding(start = 12.dp, end = 8.dp)
                .defaultMinSize(
                    minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                    minHeight = DesignTokens.Spacing.MinTouchTargetDp
                )
                .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                .background(DesignTokens.Colors.BgSurfaceElevated)
                .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
                .clickable(onClick = onOpenPicker)
                .padding(horizontal = 10.dp, vertical = 8.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                    Icon(
                        imageVector = Icons.Default.Tune,
                        contentDescription = "Browse film stocks",
                        tint = DesignTokens.Colors.AccentFilmAmber,
                        modifier = Modifier.size(12.dp)
                    )
                    Text(
                        text = "MIX",
                        color = DesignTokens.Colors.TextSecondary,
                        fontSize = 8.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Text(
                    text = "${(filmStrength * 100).roundToInt()}%",
                    color = DesignTokens.Colors.TextPrimary,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        LazyRow(
            modifier = Modifier.weight(1f),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(end = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            items(profiles, key = { it.id }) { film ->
                CompactFilmCard(
                    profile = film,
                    selected = film.id == selectedProfileId,
                    onClick = { onSelectProfile(film) }
                )
            }
        }
    }
}

@Composable
private fun CompactFilmCard(
    profile: FilmProfile,
    selected: Boolean,
    onClick: () -> Unit
) {
    val accent = filmCategoryAccent(profile.category)
    Column(
        modifier = Modifier
            .width(76.dp)
            .defaultMinSize(minHeight = DesignTokens.Spacing.MinTouchTargetDp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (selected) DesignTokens.Colors.BgSurfaceOverlay else DesignTokens.Colors.BgSurface)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BorderSubtle,
                shape = RoundedCornerShape(DesignTokens.Radius.Md)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 7.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically)
    ) {
        Text(
            text = profile.code,
            color = accent.copy(alpha = 0.95f),
            fontSize = 9.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            maxLines = 1
        )
        Text(
            text = profile.name,
            color = DesignTokens.Colors.TextPrimary,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FilmPickerSheet(
    profiles: List<FilmProfile>,
    favoriteIds: Set<String>,
    selectedProfileId: String,
    filmStrength: Float,
    onSelectProfile: (FilmProfile) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onStrengthChange: (Float) -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var selectedCategory by remember { mutableStateOf("all") }
    val categories = remember(profiles) {
        listOf("all", "favorites") + profiles.map { it.category }.distinct()
    }
    val filteredProfiles = remember(profiles, favoriteIds, selectedCategory) {
        when (selectedCategory) {
            "all" -> profiles
            "favorites" -> profiles.filter { favoriteIds.contains(it.id) }
            else -> profiles.filter { it.category == selectedCategory }
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = DesignTokens.Colors.BgSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 16.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Film Stocks",
                color = DesignTokens.Colors.TextPrimary,
                fontSize = 18.sp,
                fontWeight = FontWeight.SemiBold
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                categories.forEach { cat ->
                    AwwcamChip(
                        label = cat.uppercase(),
                        selected = selectedCategory == cat,
                        onClick = { selectedCategory = cat }
                    )
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Film Strength", color = DesignTokens.Colors.TextSecondary, fontSize = 12.sp)
                    Text(
                        text = "${(filmStrength * 100).roundToInt()}%",
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
                Slider(
                    value = filmStrength,
                    onValueChange = onStrengthChange,
                    valueRange = 0f..1f,
                    colors = SliderDefaults.colors(
                        thumbColor = DesignTokens.Colors.AccentFilmAmber,
                        activeTrackColor = DesignTokens.Colors.AccentFilmAmber,
                        inactiveTrackColor = DesignTokens.Colors.BorderSubtle
                    )
                )
            }

            if (filteredProfiles.isEmpty()) {
                Text(
                    text = "No favorite films yet. Tap the star on a film to pin it here.",
                    color = DesignTokens.Colors.TextMuted,
                    fontSize = 12.sp
                )
            } else {
                filteredProfiles.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        pair.forEach { profile ->
                            FilmPickerCard(
                                profile = profile,
                                selected = profile.id == selectedProfileId,
                                isFavorite = favoriteIds.contains(profile.id),
                                onSelect = { onSelectProfile(profile) },
                                onToggleFavorite = { onToggleFavorite(profile.id) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        if (pair.size == 1) {
                            Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun FilmPickerCard(
    profile: FilmProfile,
    selected: Boolean,
    isFavorite: Boolean,
    onSelect: () -> Unit,
    onToggleFavorite: () -> Unit,
    modifier: Modifier = Modifier
) {
    val accent = filmCategoryAccent(profile.category)
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (selected) DesignTokens.Colors.BgSurfaceOverlay else DesignTokens.Colors.BgSurfaceElevated)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BorderSubtle,
                shape = RoundedCornerShape(DesignTokens.Radius.Md)
            )
            .clickable(onClick = onSelect)
            .padding(start = 10.dp, top = 8.dp, bottom = 8.dp, end = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = profile.code,
                color = accent,
                fontSize = 9.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = profile.name,
                color = DesignTokens.Colors.TextPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = profile.format,
                color = DesignTokens.Colors.TextMuted,
                fontSize = 9.sp,
                fontFamily = FontFamily.Monospace,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        IconButton(onClick = onToggleFavorite, modifier = Modifier.size(48.dp)) {
            Icon(
                imageVector = if (isFavorite) Icons.Default.Star else Icons.Default.StarBorder,
                contentDescription = if (isFavorite) "Remove from favorites" else "Add to favorites",
                tint = if (isFavorite) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

fun filmCategoryAccent(category: String): Color = when (category) {
    "retro" -> Color(0xFF7CC4D8)
    "analog" -> Color(0xFFE0A46B)
    "disposable" -> Color(0xFF7FC08C)
    "vintage" -> Color(0xFFD8BE8C)
    "cinematic" -> Color(0xFF67B7C2)
    "experimental" -> Color(0xFFD488C0)
    "black-and-white" -> Color(0xFFB8B8C0)
    else -> Color(0xFF9CC2AA)
}
