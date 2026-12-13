package app.awwcam.nativecamera.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

private val AwwcamDarkColorScheme = darkColorScheme(
    primary = DesignTokens.Colors.AccentShutter,
    onPrimary = DesignTokens.Colors.TextPrimary,
    primaryContainer = DesignTokens.Colors.BgSurfaceElevated,
    onPrimaryContainer = DesignTokens.Colors.TextPrimary,
    secondary = DesignTokens.Colors.AccentFilmAmber,
    onSecondary = DesignTokens.Colors.BgCanvas,
    secondaryContainer = DesignTokens.Colors.BgSurfaceOverlay,
    onSecondaryContainer = DesignTokens.Colors.AccentFilmAmber,
    tertiary = DesignTokens.Colors.AccentHudCyan,
    onTertiary = DesignTokens.Colors.BgCanvas,
    background = DesignTokens.Colors.BgCanvas,
    onBackground = DesignTokens.Colors.TextPrimary,
    surface = DesignTokens.Colors.BgSurface,
    onSurface = DesignTokens.Colors.TextPrimary,
    surfaceVariant = DesignTokens.Colors.BgSurfaceElevated,
    onSurfaceVariant = DesignTokens.Colors.TextSecondary,
    outline = DesignTokens.Colors.BorderSubtle,
    outlineVariant = DesignTokens.Colors.BorderStrong,
    error = DesignTokens.Colors.StatusDanger,
    onError = DesignTokens.Colors.TextPrimary
)

private val AwwcamTypography = Typography(
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        letterSpacing = (-0.2).sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        letterSpacing = 0.6.sp
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Normal,
        fontSize = 10.sp,
        letterSpacing = 0.5.sp
    )
)

@Composable
fun AwwcamTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = AwwcamDarkColorScheme,
        typography = AwwcamTypography,
        content = content
    )
}
