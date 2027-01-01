package app.awwcam.nativecamera.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter

/**
 * The body of a camera on a soft glow of its own color. The pictures are our own 3D models,
 * made by packages/film-profiles/art.
 */
@Composable
fun CameraPicture(camera: FilmProfile, modifier: Modifier = Modifier, inset: Dp = 0.dp) {
    val glow = remember(camera.id) { glowOf(camera) }
    Box(
        modifier = modifier
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .drawBehind {
                drawRect(
                    Brush.radialGradient(
                        0f to glow.copy(alpha = 0.95f),
                        0.5f to glow.copy(alpha = 0.5f),
                        1f to glow.copy(alpha = 0.12f),
                        center = Offset(size.width / 2, size.height * 0.46f),
                        radius = size.maxDimension * 0.72f
                    )
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Image(
            painter = rememberAsyncImagePainter("file:///android_asset/cameras/${camera.pictureId}.webp"),
            contentDescription = null,
            contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize().padding(inset)
        )
    }
}

/** A photo taken with the camera: the same scene for every one of them. */
@Composable
fun CameraShot(camera: FilmProfile, modifier: Modifier = Modifier) {
    Image(
        painter = rememberAsyncImagePainter("file:///android_asset/shots/${camera.pictureId}.webp"),
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = modifier
    )
}

/** Cameras and looks in the same little square. */
@Composable
fun ProfilePicture(profile: FilmProfile, modifier: Modifier = Modifier) {
    if (profile.camera != null) CameraPicture(profile, modifier) else LookPicture(profile.pictureId, modifier)
}

private fun glowOf(camera: FilmProfile): Color =
    runCatching { Color(android.graphics.Color.parseColor(camera.camera?.glow)) }
        .getOrDefault(DesignTokens.Colors.AccentPink)

/** "2004 · 5 MP pocket digicam", or what a look does. */
val FilmProfile.note: String
    get() = camera?.let { "${it.year} · ${it.kind}" } ?: description

fun cameraGroupLabel(group: String): String = when (group) {
    "digicam" -> "Digicams"
    "dslr" -> "DSLR"
    "instant" -> "Instant"
    "film" -> "Film"
    "vintage" -> "Vintage"
    "video" -> "Video"
    else -> group.replaceFirstChar(Char::uppercase)
}
