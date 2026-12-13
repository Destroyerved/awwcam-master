// GENERATED FILE — DO NOT EDIT MANUALLY.
// Source of truth: packages/design-tokens/tokens.json
// Regenerate via: node scripts/sync-shared-assets.mjs

package app.awwcam.nativecamera.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

object DesignTokens {
    object Colors {
        val BgCanvas: Color = Color(0xFF0A0A0A)
        val BgSurface: Color = Color(0xFF141412)
        val BgSurfaceElevated: Color = Color(0xFF1E1E1C)
        val BgSurfaceOverlay: Color = Color(0xFF2A2A26)
        val BorderSubtle: Color = Color(0xFF2E2E2A)
        val BorderStrong: Color = Color(0xFF474742)
        val TextPrimary: Color = Color(0xFFF5F5F0)
        val TextSecondary: Color = Color(0xFFB0B0A8)
        val TextMuted: Color = Color(0xFF8A8A82)
        val AccentShutter: Color = Color(0xFFE8492A)
        val AccentFilmAmber: Color = Color(0xFFF59E0B)
        val AccentHudCyan: Color = Color(0xFF00F0FF)
        val StatusSuccess: Color = Color(0xFF22C55E)
        val StatusWarning: Color = Color(0xFFF59E0B)
        val StatusDanger: Color = Color(0xFFEF4444)
    }

    object Spacing {
        val Xs: Dp = 4.dp
        val Sm: Dp = 8.dp
        val Md: Dp = 12.dp
        val Lg: Dp = 16.dp
        val Xl: Dp = 24.dp
        val Xxl: Dp = 32.dp
        val MinTouchTargetDp: Dp = 48.dp
    }

    object Radius {
        val None: Dp = 0.dp
        val Sm: Dp = 2.dp
        val Md: Dp = 6.dp
        val Lg: Dp = 12.dp
        val Pill: Dp = 9999.dp
    }

    object Motion {
        const val FadeFastMs: Int = 120
        const val FadeMs: Int = 150
        const val ViewfinderMs: Int = 200
        const val ShutterMs: Int = 220
        const val SnapMs: Int = 280
    }

    object Typography {
        const val FontSans: String = "Inter"
        const val FontHud: String = "Barlow Condensed"
        const val FontMono: String = "JetBrains Mono"
    }
}
