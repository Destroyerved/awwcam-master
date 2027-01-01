package app.awwcam.nativecamera.ui.procontrols

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowDownward
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.procontrols.pinned
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamCard
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.AwwcamSwitch
import app.awwcam.nativecamera.ui.components.AwwcamTopBar
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.SectionTitle
import app.awwcam.nativecamera.ui.components.SwitchRow
import app.awwcam.nativecamera.ui.theme.DesignTokens

/** Which camera tools are shown, which are pinned to Pro mode, and in what order. */
@Composable
fun ControlLayoutEditorScreen(viewModel: MainViewModel, onBack: () -> Unit) {
    val layout by viewModel.controlLayout.collectAsState()
    val savedSets by viewModel.customControlPresets.collectAsState()
    val controls by viewModel.resolvedControls.collectAsState()
    var showSaveDialog by remember { mutableStateOf(false) }
    var category by remember { mutableStateOf<ControlCategory?>(null) }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            AwwcamTopBar("Camera tools", onBack) {
                GlassIconButton(Icons.Rounded.BookmarkAdd, "Save this set of tools", { showSaveDialog = true })
                GlassIconButton(Icons.Rounded.RestartAlt, "Back to the standard tools", viewModel::restoreDefaultControlLayout)
            }
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(top = padding.calculateTopPadding()),
            contentPadding = PaddingValues(
                start = 14.dp,
                end = 14.dp,
                top = 6.dp,
                bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
            ),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                AwwcamCard(title = "Ready-made sets") {
                    ChipRow {
                        ControlPresetId.entries.filter { it != ControlPresetId.CUSTOM }.forEach { preset ->
                            AwwcamChip(
                                preset.displayName,
                                selected = layout.presetId == preset,
                                onClick = { viewModel.selectControlPreset(preset) }
                            )
                        }
                        savedSets.keys.forEach { name ->
                            AwwcamChip(
                                name,
                                selected = layout.presetId == ControlPresetId.CUSTOM && layout.presetName == name,
                                onClick = { viewModel.applyCustomControlPreset(name) }
                            )
                        }
                    }
                    SwitchRow(
                        title = "Hide the technical ones",
                        subtitle = "ISO, shutter speed, focus distance, color temperature and RAW",
                        checked = layout.hideAdvancedControls,
                        onCheckedChange = viewModel::setHideAdvancedControls
                    )
                }
            }
            item {
                Column {
                    ChipRow {
                        AwwcamChip("All", selected = category == null, onClick = { category = null })
                        ControlCategory.entries.forEach { entry ->
                            AwwcamChip(entry.title, selected = category == entry, onClick = { category = entry })
                        }
                    }
                    Text(
                        "Pinned tools are on the camera screen in Pro mode, in the order you see here.",
                        color = DesignTokens.Colors.TextMuted,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(start = 4.dp, top = 4.dp)
                    )
                }
            }
            val pinned = controls.pinned(layout)
            if (category == null && pinned.isNotEmpty()) {
                item(key = "title_pinned") {
                    SectionTitle("Pinned", Modifier.padding(start = 4.dp, top = 10.dp))
                }
                items(pinned, key = { "pinned_${it.id.name}" }) { control ->
                    ToolRow(
                        control = control,
                        onMove = { delta -> viewModel.movePinnedControl(control.id, delta) },
                        onTogglePin = { viewModel.toggleQuickAccessPin(control.id) },
                        onToggleShown = { shown -> viewModel.toggleControlEnabled(control.id, shown) }
                    )
                }
            }
            ControlCategory.entries.filter { category == null || it == category }.forEach { group ->
                val inGroup = controls.filter { it.id.category == group }
                if (inGroup.isNotEmpty()) {
                    item(key = "title_${group.name}") {
                        SectionTitle(group.title, Modifier.padding(start = 4.dp, top = 10.dp))
                    }
                    items(inGroup, key = { it.id.name }) { control ->
                        ToolRow(
                            control = control,
                            onMove = { delta -> viewModel.moveControl(control.id, delta) },
                            onTogglePin = { viewModel.toggleQuickAccessPin(control.id) },
                            onToggleShown = { shown -> viewModel.toggleControlEnabled(control.id, shown) }
                        )
                    }
                }
            }
        }
    }

    if (showSaveDialog) {
        SaveSetDialog(
            onSave = { name ->
                viewModel.saveCustomControlPreset(name)
                showSaveDialog = false
            },
            onDismiss = { showSaveDialog = false }
        )
    }
}

@Composable
private fun ChipRow(content: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) { content() }
}

@Composable
private fun SaveSetDialog(onSave: (String) -> Unit, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = DesignTokens.Colors.BgSurfaceElevated,
        title = { Text("Save this set of tools", style = MaterialTheme.typography.titleLarge) },
        text = {
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name") }, singleLine = true)
        },
        confirmButton = { PrimaryButton("Save", { onSave(name) }, enabled = name.isNotBlank()) },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = DesignTokens.Colors.TextSecondary) }
        }
    )
}

@Composable
private fun ToolRow(
    control: ResolvedProControl,
    onMove: (Int) -> Unit,
    onTogglePin: () -> Unit,
    onToggleShown: (Boolean) -> Unit
) {
    val availability = control.availability
    val note = when (availability) {
        is ControlAvailability.Available -> control.id.description
        is ControlAvailability.AutoOnly -> availability.reason
        is ControlAvailability.Unavailable -> availability.shortReason
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(DesignTokens.Colors.BgSurface)
            .padding(start = 16.dp, end = 10.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                control.id.label,
                color = if (control.isEnabledInLayout) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.titleSmall
            )
            Text(
                note,
                color = DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        GlassIconButton(
            Icons.Rounded.PushPin,
            if (control.isPinnedQuickAccess) "Unpin ${control.id.label}" else "Pin ${control.id.label}",
            onTogglePin,
            size = 44.dp,
            iconSize = 20.dp,
            tint = if (control.isPinnedQuickAccess) DesignTokens.Colors.AccentPink else DesignTokens.Colors.BorderStrong
        )
        MoveMenu(control.id.label, onMove)
        AwwcamSwitch(control.isEnabledInLayout, onToggleShown)
    }
}

@Composable
private fun MoveMenu(label: String, onMove: (Int) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        GlassIconButton(Icons.Rounded.MoreVert, "Move $label", { open = true }, size = 44.dp, iconSize = 20.dp)
        DropdownMenu(open, onDismissRequest = { open = false }, containerColor = DesignTokens.Colors.BgSurfaceElevated) {
            DropdownMenuItem(
                text = { Text("Move up") },
                leadingIcon = { Icon(Icons.Rounded.ArrowUpward, contentDescription = null) },
                onClick = { open = false; onMove(-1) }
            )
            DropdownMenuItem(
                text = { Text("Move down") },
                leadingIcon = { Icon(Icons.Rounded.ArrowDownward, contentDescription = null) },
                onClick = { open = false; onMove(+1) }
            )
        }
    }
}
