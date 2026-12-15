package app.awwcam.nativecamera.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.ui.theme.DesignTokens

/**
 * Shared pill/chip used for filters, presets, categories and option toggles.
 * Keeps a 48dp touch target around a compact visual pill and a consistent
 * darkroom palette across the camera, gallery, editor, settings and
 * control-layout screens.
 */
@Composable
fun AwwcamChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    accent: Color = DesignTokens.Colors.AccentFilmAmber,
    shape: Shape = RoundedCornerShape(DesignTokens.Radius.Pill),
    fontFamily: FontFamily = FontFamily.Monospace,
    enabled: Boolean = true
) {
    val active = selected && enabled
    Box(
        modifier = modifier
            .defaultMinSize(
                minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                minHeight = DesignTokens.Spacing.MinTouchTargetDp
            )
            .clip(shape)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(vertical = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .clip(shape)
                .background(if (active) accent else DesignTokens.Colors.BgSurfaceElevated)
                .border(
                    width = 1.dp,
                    color = if (active) accent else DesignTokens.Colors.BorderSubtle,
                    shape = shape
                )
                .padding(horizontal = 12.dp, vertical = 8.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = label,
                color = when {
                    active -> DesignTokens.Colors.BgCanvas
                    !enabled -> DesignTokens.Colors.TextMuted
                    else -> DesignTokens.Colors.TextSecondary
                },
                fontSize = 12.sp,
                fontFamily = fontFamily,
                fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                textAlign = TextAlign.Center
            )
        }
    }
}

/** Standard darkroom section card with an optional monospace section label. */
@Composable
fun DarkroomCard(
    modifier: Modifier = Modifier,
    title: String? = null,
    contentPadding: Dp = 14.dp,
    verticalSpacing: Dp = 10.dp,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(DesignTokens.Radius.Lg)
    val base = modifier
        .fillMaxWidth()
        .clip(shape)
        .background(DesignTokens.Colors.BgSurface)
        .border(1.dp, DesignTokens.Colors.BorderSubtle, shape)
    val clickableModifier = if (onClick != null) base.clickable(onClick = onClick) else base

    Column(
        modifier = clickableModifier.padding(contentPadding),
        verticalArrangement = Arrangement.spacedBy(verticalSpacing)
    ) {
        if (title != null) {
            Text(
                text = title,
                color = DesignTokens.Colors.AccentFilmAmber,
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.8.sp
            )
        }
        content()
    }
}

/** Small uppercase section label for grouped lists. */
@Composable
fun DarkroomSectionLabel(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = DesignTokens.Colors.AccentFilmAmber
) {
    Text(
        text = text,
        color = color,
        fontSize = 10.sp,
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Bold,
        letterSpacing = 0.8.sp,
        modifier = modifier
    )
}
