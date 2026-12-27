package app.awwcam.nativecamera.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.R

/** Wide and loud: titles, look names, the countdown. Never small print. */
val Unbounded = FontFamily(Font(R.font.unbounded_bold, FontWeight.Bold))

val Figtree = FontFamily(
    Font(R.font.figtree_regular, FontWeight.Normal),
    Font(R.font.figtree_medium, FontWeight.Medium),
    Font(R.font.figtree_semibold, FontWeight.SemiBold),
    Font(R.font.figtree_bold, FontWeight.Bold)
)

/** Polished metal, for the ring around the shutter button. */
val Chrome: Brush = Brush.sweepGradient(
    0.00f to Color(0xFFFFFFFF),
    0.14f to Color(0xFFB59FAB),
    0.30f to Color(0xFFFFF3F7),
    0.46f to Color(0xFF8C7682),
    0.62f to Color(0xFFFFFFFF),
    0.78f to Color(0xFFA38E99),
    1.00f to Color(0xFFFFFFFF)
)

/** The pink of the logo, light at the top like gloss. */
val Gloss: Brush = Brush.verticalGradient(listOf(Color(0xFFFF7DB1), DesignTokens.Colors.AccentPink, Color(0xFFF5186C)))

/** Bold heading in the display font. */
fun titleStyle(size: TextUnit) = TextStyle(
    fontFamily = Unbounded,
    fontWeight = FontWeight.Bold,
    fontSize = size,
    lineHeight = size * 1.25f,
    letterSpacing = (-0.3).sp
)

private val AwwcamColors = darkColorScheme(
    primary = DesignTokens.Colors.AccentPink,
    onPrimary = Color.White,
    primaryContainer = DesignTokens.Colors.BgSurfaceElevated,
    onPrimaryContainer = DesignTokens.Colors.TextPrimary,
    secondary = DesignTokens.Colors.AccentBlush,
    onSecondary = DesignTokens.Colors.Ink,
    secondaryContainer = DesignTokens.Colors.BgSurfaceOverlay,
    onSecondaryContainer = DesignTokens.Colors.AccentBlush,
    tertiary = DesignTokens.Colors.AccentButter,
    onTertiary = DesignTokens.Colors.Ink,
    background = DesignTokens.Colors.BgCanvas,
    onBackground = DesignTokens.Colors.TextPrimary,
    surface = DesignTokens.Colors.BgSurface,
    onSurface = DesignTokens.Colors.TextPrimary,
    surfaceVariant = DesignTokens.Colors.BgSurfaceElevated,
    onSurfaceVariant = DesignTokens.Colors.TextSecondary,
    outline = DesignTokens.Colors.BorderStrong,
    outlineVariant = DesignTokens.Colors.BorderSubtle,
    error = DesignTokens.Colors.StatusDanger,
    onError = DesignTokens.Colors.Ink
)

private fun text(size: Int, weight: FontWeight = FontWeight.Normal, line: Int = (size * 1.4f).toInt()) =
    TextStyle(fontFamily = Figtree, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp)

private val AwwcamTypography = Typography(
    headlineMedium = titleStyle(22.sp),
    headlineSmall = titleStyle(18.sp),
    titleLarge = titleStyle(17.sp),
    titleMedium = text(16, FontWeight.SemiBold),
    titleSmall = text(14, FontWeight.SemiBold),
    // The style plain Text() gets
    bodyLarge = text(15),
    bodyMedium = text(14),
    bodySmall = text(13),
    labelLarge = text(15, FontWeight.Bold),
    labelMedium = text(13, FontWeight.SemiBold),
    labelSmall = text(11, FontWeight.Medium)
)

private val AwwcamShapes = Shapes(
    small = RoundedCornerShape(DesignTokens.Radius.Sm),
    medium = RoundedCornerShape(DesignTokens.Radius.Md),
    large = RoundedCornerShape(DesignTokens.Radius.Lg),
    extraLarge = RoundedCornerShape(DesignTokens.Radius.Lg)
)

@Composable
fun AwwcamTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AwwcamColors,
        typography = AwwcamTypography,
        shapes = AwwcamShapes,
        content = content
    )
}
