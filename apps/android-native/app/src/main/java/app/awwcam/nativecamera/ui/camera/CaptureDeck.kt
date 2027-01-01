package app.awwcam.nativecamera.ui.camera

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Cached
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.ui.components.CameraPicture
import app.awwcam.nativecamera.ui.components.LookPicture
import app.awwcam.nativecamera.ui.components.NO_LOOK_PICTURE
import app.awwcam.nativecamera.ui.components.PhotoPicture
import app.awwcam.nativecamera.ui.components.ProfilePicture
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.theme.Chrome
import app.awwcam.nativecamera.ui.theme.DesignTokens
import app.awwcam.nativecamera.ui.theme.Gloss

/**
 * The looks or the cameras as little pictures, whichever was picked from last. Two tiles that
 * stay put open the full lists, the next one takes plain photos. Tapping the one that is
 * already on brings up its strength.
 */
@Composable
internal fun LookStrip(
    profiles: List<FilmProfile>,
    showsCameras: Boolean,
    /** Stands for all cameras on the first tile. */
    cameraOnTile: FilmProfile?,
    favoriteIds: Set<String>,
    selectedId: String?,
    onSelect: (FilmProfile?) -> Unit,
    onAdjust: () -> Unit,
    onOpenCameras: () -> Unit,
    onOpenLooks: () -> Unit,
    modifier: Modifier = Modifier
) {
    val list = rememberLazyListState()
    LaunchedEffect(selectedId, profiles) {
        // Keep the current one in sight when it was changed by swiping. "None" comes before the others.
        val index = profiles.indexOfFirst { it.id == selectedId } + 1
        val shown = list.layoutInfo.visibleItemsInfo
        val isWhole = shown.any {
            it.index == index && it.offset >= 0 && it.offset + it.size <= list.layoutInfo.viewportEndOffset
        }
        if (!isWhole) list.animateScrollToItem(index, scrollOffset = -list.layoutInfo.viewportSize.width / 3)
    }

    Row(modifier.fillMaxWidth().padding(start = 8.dp)) {
        // These two stay put while the others scroll, so both full lists are always one tap away.
        StripTile(label = "Cameras", description = "Pick a camera", selected = false, onClick = onOpenCameras) {
            if (cameraOnTile != null) CameraPicture(cameraOnTile, Modifier.fillMaxSize(), inset = 3.dp)
        }
        StripTile(label = "Looks", description = "Browse all looks", selected = false, onClick = onOpenLooks) {
            Box(Modifier.fillMaxSize().background(DesignTokens.Colors.BgSurfaceElevated), Alignment.Center) {
                Icon(
                    Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = DesignTokens.Colors.AccentPink,
                    modifier = Modifier.size(26.dp)
                )
            }
        }
        Box(
            Modifier.padding(start = 4.dp, top = 9.dp).size(width = 1.5.dp, height = 40.dp)
                .background(DesignTokens.Colors.BorderSubtle, CircleShape)
        )
        LazyRow(
            state = list,
            modifier = Modifier.padding(start = 4.dp),
            contentPadding = PaddingValues(end = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            item(key = NO_LOOK_PICTURE) {
                StripTile(
                    label = if (showsCameras) "No camera" else "No look",
                    selected = selectedId == null,
                    onClick = { onSelect(null) }
                ) {
                    LookPicture(NO_LOOK_PICTURE, Modifier.fillMaxSize())
                }
            }
            items(profiles, key = { it.id }) { look ->
                val selected = look.id == selectedId
                StripTile(
                    label = look.displayName,
                    description = if (selected) "${look.displayName}, change strength" else look.displayName,
                    selected = selected,
                    onClick = { if (selected) onAdjust() else onSelect(look) }
                ) {
                    ProfilePicture(look, Modifier.fillMaxSize())
                    if (selected) {
                        Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.34f)), Alignment.Center) {
                            Icon(Icons.Rounded.Tune, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
                        }
                    } else if (look.id in favoriteIds) {
                        Icon(
                            Icons.Rounded.Favorite,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.align(Alignment.TopEnd).padding(5.dp).size(13.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun StripTile(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    description: String = label,
    picture: @Composable BoxScope.() -> Unit
) {
    val gap by animateDpAsState(if (selected) 4.5.dp else 0.dp, label = "gap")
    val ring by animateColorAsState(
        if (selected) DesignTokens.Colors.AccentPink else Color.Transparent,
        label = "ring"
    )
    Column(
        modifier = Modifier
            .width(68.dp)
            // Square at the bottom, or the corners cut off the ends of the name
            .clip(RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomStart = 4.dp, bottomEnd = 4.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = description
                this.selected = selected
            },
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(58.dp)
                .border(2.5.dp, ring, RoundedCornerShape(18.dp))
                .padding(gap)
                .clip(RoundedCornerShape(if (selected) 13.dp else 16.dp)),
            content = picture
        )
        Text(
            text = label,
            color = if (selected) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextSecondary,
            style = MaterialTheme.typography.labelSmall.copy(
                fontSize = 10.5.sp,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
            ),
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            // A long name glides past while its look is on
            modifier = Modifier.padding(start = 2.dp, top = 4.dp, end = 2.dp, bottom = 2.dp).then(if (selected) Modifier.basicMarquee() else Modifier)
        )
    }
}

@Composable
internal fun ModeRow(
    selected: CaptureMode,
    enabled: Boolean,
    onSelect: (CaptureMode) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        CaptureMode.entries.forEach { mode ->
            val active = mode == selected
            Box(
                modifier = Modifier
                    .height(DesignTokens.Spacing.MinTouchTargetDp)
                    .clip(CircleShape)
                    .clickable(enabled = enabled, role = Role.Tab) { onSelect(mode) }
                    .semantics { this.selected = active },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = mode.label,
                    color = when {
                        active -> DesignTokens.Colors.Ink
                        enabled -> DesignTokens.Colors.TextSecondary
                        else -> DesignTokens.Colors.TextMuted
                    },
                    style = MaterialTheme.typography.labelMedium.copy(fontSize = 14.sp),
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(if (active) DesignTokens.Colors.AccentBlush else Color.Transparent)
                        .padding(horizontal = 15.dp, vertical = 6.dp)
                )
            }
        }
    }
}

@Composable
internal fun ShutterRow(
    mode: CaptureMode,
    isRecording: Boolean,
    isBusy: Boolean,
    isCountingDown: Boolean,
    photoCount: Int,
    latestPhoto: PhotoEntity?,
    onPress: () -> Unit,
    onHold: () -> Unit,
    onOpenPhotos: () -> Unit,
    onFlip: () -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth().padding(horizontal = 34.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        LatestPhoto(latestPhoto, photoCount, onOpenPhotos)
        ShutterButton(mode, isRecording, isBusy, isCountingDown, onPress, onHold)
        FlipButton(enabled = !isRecording, onFlip)
    }
}

/** The last photo, which hops a little when a new one lands. */
@Composable
private fun LatestPhoto(photo: PhotoEntity?, photoCount: Int, onClick: () -> Unit) {
    val hop = remember { Animatable(1f) }
    val known = remember { arrayOfNulls<String>(1).also { it[0] = photo?.id } }
    LaunchedEffect(photo?.id) {
        if (photo?.id != known[0]) {
            known[0] = photo?.id
            hop.snapTo(0.72f)
            hop.animateTo(1f, spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium))
        }
    }
    val shape = RoundedCornerShape(DesignTokens.Radius.Md)
    val spokenCount = when (photoCount) {
        0 -> "Your photos"
        1 -> "Your photos, 1 saved"
        else -> "Your photos, $photoCount saved"
    }
    Box(
        modifier = Modifier
            .size(54.dp)
            .scale(hop.value)
            .clip(shape)
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics {
                contentDescription = spokenCount
                // Screen readers say the new number after each photo.
                liveRegion = LiveRegionMode.Polite
            },
        contentAlignment = Alignment.Center
    ) {
        if (photo != null) {
            PhotoPicture(photo, thumbnail = true, Modifier.fillMaxSize().border(2.dp, Color.White, shape))
        } else {
            Icon(
                Icons.Rounded.PhotoLibrary,
                contentDescription = null,
                tint = DesignTokens.Colors.TextSecondary,
                modifier = Modifier.size(24.dp)
            )
        }
    }
}

@Composable
private fun ShutterButton(
    mode: CaptureMode,
    isRecording: Boolean,
    isBusy: Boolean,
    isCountingDown: Boolean,
    onPress: () -> Unit,
    onHold: () -> Unit
) {
    val isVideo = mode == CaptureMode.VIDEO
    // Night joins its four photos into one, so there is no burst.
    val canBurst = !isVideo && mode != CaptureMode.NIGHT
    var pressed by remember { mutableStateOf(false) }
    val currentOnPress by rememberUpdatedState(onPress)
    val currentOnHold by rememberUpdatedState(onHold)
    val coreSize by animateDpAsState(
        when {
            isRecording -> 30.dp
            pressed -> 56.dp
            else -> 64.dp
        },
        label = "core"
    )
    val corner by animateDpAsState(if (isRecording) 9.dp else 32.dp, label = "corner")
    val label = when {
        isCountingDown -> "Cancel the countdown"
        !isVideo -> "Take photo"
        isRecording -> "Stop recording"
        else -> "Record video"
    }

    Box(
        modifier = Modifier
            .size(82.dp)
            // The finger detector below is invisible to screen readers, so they get their own actions.
            .semantics {
                contentDescription = label
                role = Role.Button
                onClick {
                    currentOnPress()
                    true
                }
                if (canBurst) {
                    onLongClick("Take 4 photos in a row") {
                        currentOnHold()
                        true
                    }
                }
            }
            .clip(CircleShape)
            .border(5.dp, Chrome, CircleShape)
            .pointerInput(Unit) {
                detectTapGestures(
                    onPress = {
                        pressed = true
                        tryAwaitRelease()
                        pressed = false
                    },
                    onTap = { currentOnPress() },
                    onLongPress = { currentOnHold() }
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(coreSize)
                .clip(RoundedCornerShape(corner))
                .background(if (isVideo) SolidColor(RECORD_RED) else Gloss)
                .drawBehind {
                    // A soft reflection, as on a candy-coated button
                    if (!isRecording) {
                        drawOval(
                            Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.55f), Color.Transparent)),
                            topLeft = Offset(size.width * 0.2f, size.height * 0.07f),
                            size = size.copy(width = size.width * 0.6f, height = size.height * 0.34f)
                        )
                    }
                }
        )
        if (isBusy) BusyRing()
    }
}

/** Runs around the shutter while a photo is being developed. */
@Composable
private fun BusyRing() {
    val angle by rememberInfiniteTransition(label = "busy").animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing)),
        label = "angle"
    )
    Box(
        Modifier.fillMaxSize().rotate(angle).drawBehind {
            val stroke = 5.dp.toPx()
            drawArc(
                color = DesignTokens.Colors.AccentPink,
                startAngle = -90f,
                sweepAngle = 100f,
                useCenter = false,
                topLeft = Offset(stroke / 2, stroke / 2),
                size = size.copy(width = size.width - stroke, height = size.height - stroke),
                style = Stroke(stroke, cap = StrokeCap.Round)
            )
        }
    )
}

@Composable
private fun FlipButton(enabled: Boolean, onFlip: () -> Unit) {
    var turns by remember { mutableStateOf(0) }
    val angle by animateFloatAsState(
        turns * -180f,
        spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "turn"
    )
    Box(
        modifier = Modifier
            .size(54.dp)
            .clip(CircleShape)
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .clickable(enabled = enabled, role = Role.Button) {
                turns++
                onFlip()
            }
            .semantics { contentDescription = "Switch between front and back camera" },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            Icons.Rounded.Cached,
            contentDescription = null,
            tint = if (enabled) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextMuted,
            modifier = Modifier.size(28.dp).rotate(angle)
        )
    }
}

private val RECORD_RED = Color(0xFFFF3B3F)
