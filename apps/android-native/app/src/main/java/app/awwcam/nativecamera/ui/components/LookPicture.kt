package app.awwcam.nativecamera.ui.components

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter

/** Shown for "no look": the same scene, straight from the camera. */
const val NO_LOOK_PICTURE = "none"

/**
 * The same little scene shot with a look, so looks can be compared at a glance.
 * The pictures live in packages/film-profiles/pictures.
 */
@Composable
fun LookPicture(look: String, modifier: Modifier = Modifier) {
    val painter: Painter = rememberAsyncImagePainter("file:///android_asset/looks/$look.webp")
    Image(
        painter = painter,
        contentDescription = null,
        contentScale = ContentScale.Crop,
        modifier = modifier.background(DesignTokens.Colors.BgSurfaceElevated)
    )
}

/** A look people saved themselves has no picture of its own, so it borrows the one it came from. */
val FilmProfile.pictureId: String
    get() = baseProfileId ?: id

/** "SUNDAY 200" is printed on the film; in the app "Sunday 200" is easier to read. */
val FilmProfile.displayName: String
    get() = if (isCustom) name else name.split(' ').joinToString(" ") { word ->
        if (word in ABBREVIATIONS) word
        else word.split('-').joinToString("-") { it.lowercase().replaceFirstChar(Char::uppercase) }
    }

private val ABBREVIATIONS = setOf("CCD", "JPEG", "DSLR", "DV")

fun lookCategoryLabel(category: String): String = when (category) {
    "retro" -> "Retro CCD"
    "black-and-white" -> "B&W"
    else -> category.replaceFirstChar(Char::uppercase)
}
