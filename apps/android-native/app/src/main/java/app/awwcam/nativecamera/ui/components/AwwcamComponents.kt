package app.awwcam.nativecamera.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.ui.theme.DesignTokens

private val Pill = RoundedCornerShape(DesignTokens.Radius.Pill)

/** Round-ended choice. The pill looks small but the whole 48dp around it can be tapped. */
@Composable
fun AwwcamChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val active = selected && enabled
    Box(
        modifier = modifier
            .defaultMinSize(
                minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                minHeight = DesignTokens.Spacing.MinTouchTargetDp
            )
            .clip(Pill)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { this.selected = active },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            color = when {
                active -> DesignTokens.Colors.Ink
                !enabled -> DesignTokens.Colors.TextMuted
                else -> DesignTokens.Colors.TextPrimary
            },
            style = MaterialTheme.typography.labelMedium,
            maxLines = 1,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .clip(Pill)
                .background(if (active) DesignTokens.Colors.AccentBlush else DesignTokens.Colors.BgSurfaceElevated)
                .padding(horizontal = 14.dp, vertical = 8.dp)
        )
    }
}

/** The one thing to do next on a screen. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icon: ImageVector? = null
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 52.dp),
        shape = Pill,
        contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = DesignTokens.Colors.AccentPinkDeep,
            contentColor = Color.White,
            disabledContainerColor = DesignTokens.Colors.BgSurfaceOverlay,
            disabledContentColor = DesignTokens.Colors.TextMuted
        )
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.padding(end = 8.dp).size(20.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun SecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = Pill,
        border = BorderStroke(1.dp, DesignTokens.Colors.BorderStrong),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = DesignTokens.Colors.TextPrimary)
    ) {
        Text(text, style = MaterialTheme.typography.labelMedium)
    }
}

/** Icon on a dark disc, readable on top of any picture. */
@Composable
fun GlassIconButton(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    iconSize: Dp = 24.dp,
    tint: Color = DesignTokens.Colors.TextPrimary,
    background: Color = Color.Transparent
) {
    IconButton(onClick = onClick, modifier = modifier.size(size).clip(CircleShape).background(background)) {
        Icon(icon, contentDescription = label, tint = tint, modifier = Modifier.size(iconSize))
    }
}

/** Rounded block that groups things that belong together. */
@Composable
fun AwwcamCard(
    modifier: Modifier = Modifier,
    title: String? = null,
    contentPadding: Dp = 18.dp,
    verticalSpacing: Dp = 14.dp,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val base = modifier
        .fillMaxWidth()
        .clip(RoundedCornerShape(DesignTokens.Radius.Lg))
        .background(DesignTokens.Colors.BgSurface)
    Column(
        modifier = (if (onClick != null) base.clickable(onClick = onClick) else base).padding(contentPadding),
        verticalArrangement = Arrangement.spacedBy(verticalSpacing)
    ) {
        if (title != null) SectionTitle(title)
        content()
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        color = DesignTokens.Colors.AccentBlush,
        style = MaterialTheme.typography.titleSmall,
        modifier = modifier.semantics { heading() }
    )
}

/** Panel from the bottom with a title, optionally with something at its right edge. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AwwcamSheet(
    title: String,
    onDismiss: () -> Unit,
    /** Stays as tall as the screen, so that nothing moves when a filter leaves only a few things. */
    isTall: Boolean = false,
    action: @Composable RowScope.() -> Unit = {},
    content: @Composable ColumnScope.() -> Unit
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = DesignTokens.Colors.BgSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (isTall) Modifier.fillMaxHeight() else Modifier)
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    title,
                    color = DesignTokens.Colors.TextPrimary,
                    style = MaterialTheme.typography.headlineSmall,
                    modifier = Modifier.weight(1f).semantics { heading() }
                )
                action()
            }
            content()
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AwwcamTopBar(title: String, onBack: () -> Unit, actions: @Composable RowScope.() -> Unit = {}) {
    TopAppBar(
        title = { Text(title, style = MaterialTheme.typography.titleLarge, maxLines = 1) },
        navigationIcon = {
            GlassIconButton(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onBack)
        },
        actions = actions,
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = DesignTokens.Colors.BgCanvas,
            titleContentColor = DesignTokens.Colors.TextPrimary
        )
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AwwcamSlider(
    value: Float,
    onValueChange: (Float) -> Unit,
    valueRange: ClosedFloatingPointRange<Float>,
    modifier: Modifier = Modifier
) {
    val colors = SliderDefaults.colors(
        activeTrackColor = DesignTokens.Colors.AccentPink,
        inactiveTrackColor = DesignTokens.Colors.BorderStrong
    )
    Slider(
        value = value,
        onValueChange = onValueChange,
        valueRange = valueRange,
        modifier = modifier,
        thumb = { Box(Modifier.size(24.dp).shadow(3.dp, CircleShape).background(Color.White, CircleShape)) },
        track = { state ->
            SliderDefaults.Track(
                sliderState = state,
                modifier = Modifier.height(6.dp),
                colors = colors,
                drawStopIndicator = null,
                thumbTrackGapSize = 0.dp
            )
        }
    )
}

/** Slider with its name on the left and its value on the right. */
@Composable
fun LabelledSlider(
    label: String,
    valueText: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    onChange: (Float) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, color = DesignTokens.Colors.TextSecondary, style = MaterialTheme.typography.labelMedium)
            Text(valueText, color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.labelMedium)
        }
        AwwcamSlider(value, onChange, range)
    }
}

@Composable
fun SwitchRow(
    title: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
            .clickable(role = Role.Switch) { onCheckedChange(!checked) }
            .semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.titleSmall)
            if (subtitle != null) {
                Text(subtitle, color = DesignTokens.Colors.TextMuted, style = MaterialTheme.typography.bodySmall)
            }
        }
        AwwcamSwitch(checked, onCheckedChange)
    }
}

@Composable
fun AwwcamSwitch(checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Color.White,
            checkedTrackColor = DesignTokens.Colors.AccentPink,
            uncheckedThumbColor = DesignTokens.Colors.TextMuted,
            uncheckedTrackColor = DesignTokens.Colors.BgSurfaceElevated,
            uncheckedBorderColor = DesignTokens.Colors.BorderStrong
        )
    )
}

/** Short news from the app, shown above whichever screen is open. */
@Composable
fun MessagePill(message: String, modifier: Modifier = Modifier) {
    Text(
        text = message,
        color = DesignTokens.Colors.Ink,
        style = MaterialTheme.typography.labelMedium.copy(fontSize = 14.sp),
        textAlign = TextAlign.Center,
        modifier = modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(DesignTokens.Colors.AccentBlush)
            .padding(horizontal = 18.dp, vertical = 11.dp)
    )
}
