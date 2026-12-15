package app.awwcam.nativecamera.ui.procontrols

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.BookmarkAdd
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.DarkroomCard
import app.awwcam.nativecamera.ui.components.DarkroomSectionLabel
import app.awwcam.nativecamera.ui.theme.DesignTokens

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ControlLayoutEditorScreen(
    viewModel: MainViewModel,
    onBack: () -> Unit
) {
    val layout by viewModel.controlLayout.collectAsState()
    val customPresets by viewModel.customControlPresets.collectAsState()
    val resolvedControls by viewModel.resolvedControls.collectAsState()
    var showSaveDialog by remember { mutableStateOf(false) }
    var presetNameInput by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf<ControlCategory?>(null) }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            "Control Layout",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "Preset: ${layout.presetName}",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = DesignTokens.Colors.TextPrimary)
                    }
                },
                actions = {
                    IconButton(onClick = { showSaveDialog = true }) {
                        Icon(Icons.Default.BookmarkAdd, contentDescription = "Save Custom Preset", tint = DesignTokens.Colors.AccentFilmAmber)
                    }
                    IconButton(onClick = { viewModel.restoreDefaultControlLayout() }) {
                        Icon(Icons.Default.RestartAlt, contentDescription = "Restore Default", tint = DesignTokens.Colors.TextSecondary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = DesignTokens.Colors.BgSurface)
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                DarkroomCard(title = "PRESETS") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        ControlPresetId.entries.filter { it != ControlPresetId.CUSTOM }.forEach { preset ->
                            AwwcamChip(
                                label = preset.displayName,
                                selected = layout.presetId == preset,
                                onClick = { viewModel.selectControlPreset(preset) },
                                shape = RoundedCornerShape(DesignTokens.Radius.Md),
                                fontFamily = FontFamily.SansSerif
                            )
                        }
                    }

                    if (customPresets.isNotEmpty()) {
                        DarkroomSectionLabel("SAVED CUSTOM PRESETS", color = DesignTokens.Colors.TextMuted)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            customPresets.keys.forEach { name ->
                                val active = layout.presetId == ControlPresetId.CUSTOM && layout.presetName == name
                                AwwcamChip(
                                    label = name,
                                    selected = active,
                                    onClick = { viewModel.applyCustomControlPreset(name) },
                                    accent = DesignTokens.Colors.AccentHudCyan,
                                    shape = RoundedCornerShape(DesignTokens.Radius.Md),
                                    fontFamily = FontFamily.SansSerif
                                )
                            }
                        }
                    }
                }
            }

            item {
                DarkroomCard(title = "BEHAVIOR") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                            Text(
                                "Hide Advanced Pro Controls",
                                color = DesignTokens.Colors.TextPrimary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium
                            )
                            Text(
                                "Keeps ISO, shutter, focus distance, Kelvin WB & RAW out of the Pro sheet.",
                                color = DesignTokens.Colors.TextMuted,
                                fontSize = 11.sp
                            )
                        }
                        Switch(
                            checked = layout.hideAdvancedControls,
                            onCheckedChange = viewModel::setHideAdvancedControls,
                            colors = SwitchDefaults.colors(checkedThumbColor = DesignTokens.Colors.AccentFilmAmber)
                        )
                    }
                    Text(
                        "${layout.enabledControls.size} of ${ProControlId.entries.size} controls enabled • ${layout.quickAccessControls.size} pinned",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }

            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DarkroomSectionLabel("CONTROLS")
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AwwcamChip(
                            label = "All",
                            selected = selectedCategory == null,
                            onClick = { selectedCategory = null },
                            shape = RoundedCornerShape(DesignTokens.Radius.Md),
                            fontFamily = FontFamily.SansSerif
                        )
                        ControlCategory.entries.forEach { category ->
                            AwwcamChip(
                                label = category.title,
                                selected = selectedCategory == category,
                                onClick = { selectedCategory = category },
                                shape = RoundedCornerShape(DesignTokens.Radius.Md),
                                fontFamily = FontFamily.SansSerif
                            )
                        }
                    }
                    Text(
                        "Use the row menu to reorder, pin to Quick Controls, or hide a control.",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 11.sp
                    )
                }
            }

            val categoriesToShow = selectedCategory?.let { listOf(it) } ?: ControlCategory.entries.toList()
            categoriesToShow.forEach { category ->
                val controlsInCategory = resolvedControls.filter { it.id.category == category }
                if (controlsInCategory.isNotEmpty()) {
                    item(key = "cat_${category.name}") {
                        DarkroomSectionLabel(
                            text = category.title.uppercase(),
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }
                    items(controlsInCategory, key = { it.id.name }) { control ->
                        ControlLayoutRow(
                            control = control,
                            onMove = { delta -> viewModel.moveControl(control.id, delta) },
                            onTogglePin = { viewModel.toggleQuickAccessPin(control.id) },
                            onToggleEnabled = { enabled -> viewModel.toggleControlEnabled(control.id, enabled) }
                        )
                    }
                }
            }

            item { Spacer(Modifier.height(16.dp)) }
        }
    }

    if (showSaveDialog) {
        AlertDialog(
            onDismissRequest = { showSaveDialog = false },
            containerColor = DesignTokens.Colors.BgSurfaceElevated,
            title = { Text("Save Custom Layout Preset", color = DesignTokens.Colors.TextPrimary) },
            text = {
                OutlinedTextField(
                    value = presetNameInput,
                    onValueChange = { presetNameInput = it },
                    label = { Text("Preset Name") },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.saveCustomControlPreset(presetNameInput)
                        presetNameInput = ""
                        showSaveDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentFilmAmber)
                ) {
                    Text("Save", color = DesignTokens.Colors.BgCanvas)
                }
            },
            dismissButton = {
                TextButton(onClick = { showSaveDialog = false }) {
                    Text("Cancel", color = DesignTokens.Colors.TextSecondary)
                }
            }
        )
    }
}

@Composable
private fun ControlLayoutRow(
    control: ResolvedProControl,
    onMove: (Int) -> Unit,
    onTogglePin: () -> Unit,
    onToggleEnabled: (Boolean) -> Unit
) {
    var menuExpanded by remember(control.id) { mutableStateOf(false) }
    val isUnavailable = control.availability is ControlAvailability.Unavailable
    val availabilityNote = when (val availability = control.availability) {
        is ControlAvailability.Available ->
            if (!control.isEnabledInLayout) "Hidden from Pro sheet" else null
        is ControlAvailability.AutoOnly -> "${availability.badge} • ${availability.reason}"
        is ControlAvailability.Unavailable -> "Unavailable • ${availability.shortReason}"
    }
    val shape = RoundedCornerShape(DesignTokens.Radius.Md)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(DesignTokens.Colors.BgSurface)
            .border(1.dp, DesignTokens.Colors.BorderSubtle, shape)
            .padding(start = 12.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 4.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = control.id.label,
                    color = if (control.isEnabledInLayout) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextMuted,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (control.id.isAdvanced) {
                    Text(
                        text = "PRO",
                        color = DesignTokens.Colors.AccentHudCyan,
                        fontSize = 9.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold
                    )
                }
                if (control.isPinnedQuickAccess) {
                    Icon(
                        imageVector = Icons.Default.PushPin,
                        contentDescription = "Pinned to Quick Controls",
                        tint = DesignTokens.Colors.AccentFilmAmber,
                        modifier = Modifier.size(12.dp)
                    )
                }
            }
            availabilityNote?.let { note ->
                Text(
                    text = note,
                    color = if (isUnavailable) DesignTokens.Colors.StatusWarning else DesignTokens.Colors.TextMuted,
                    fontSize = 11.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        Box {
            IconButton(
                onClick = { menuExpanded = true },
                modifier = Modifier.size(DesignTokens.Spacing.MinTouchTargetDp)
            ) {
                Icon(
                    imageVector = Icons.Default.MoreVert,
                    contentDescription = "Control actions",
                    tint = DesignTokens.Colors.TextSecondary
                )
            }
            DropdownMenu(
                expanded = menuExpanded,
                onDismissRequest = { menuExpanded = false },
                containerColor = DesignTokens.Colors.BgSurfaceElevated
            ) {
                DropdownMenuItem(
                    text = { Text("Move up", color = DesignTokens.Colors.TextPrimary) },
                    leadingIcon = {
                        Icon(Icons.Default.ArrowUpward, contentDescription = null, tint = DesignTokens.Colors.TextSecondary)
                    },
                    onClick = {
                        menuExpanded = false
                        onMove(-1)
                    }
                )
                DropdownMenuItem(
                    text = { Text("Move down", color = DesignTokens.Colors.TextPrimary) },
                    leadingIcon = {
                        Icon(Icons.Default.ArrowDownward, contentDescription = null, tint = DesignTokens.Colors.TextSecondary)
                    },
                    onClick = {
                        menuExpanded = false
                        onMove(+1)
                    }
                )
                DropdownMenuItem(
                    text = {
                        Text(
                            if (control.isPinnedQuickAccess) "Unpin from Quick Controls" else "Pin to Quick Controls",
                            color = DesignTokens.Colors.TextPrimary
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Default.PushPin,
                            contentDescription = null,
                            tint = if (control.isPinnedQuickAccess) DesignTokens.Colors.AccentFilmAmber
                            else DesignTokens.Colors.TextSecondary
                        )
                    },
                    onClick = {
                        menuExpanded = false
                        onTogglePin()
                    }
                )
            }
        }

        Switch(
            checked = control.isEnabledInLayout,
            onCheckedChange = onToggleEnabled,
            colors = SwitchDefaults.colors(checkedThumbColor = DesignTokens.Colors.AccentShutter)
        )
    }
}
