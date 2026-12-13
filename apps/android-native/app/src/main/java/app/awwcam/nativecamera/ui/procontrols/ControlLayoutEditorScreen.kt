package app.awwcam.nativecamera.ui.procontrols

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.ui.MainViewModel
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

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Camera Control Layout", color = DesignTokens.Colors.TextPrimary, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Text("Preset: ${layout.presetName}", color = DesignTokens.Colors.TextMuted, fontSize = 11.sp)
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
                .padding(padding)
                .padding(horizontal = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            item {
                Spacer(Modifier.height(4.dp))
                Text("BUILT-IN PRESETS", color = DesignTokens.Colors.TextMuted, fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    ControlPresetId.entries.filter { it != ControlPresetId.CUSTOM }.forEach { preset ->
                        val active = layout.presetId == preset
                        Text(
                            text = preset.displayName,
                            color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                                .background(if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BgSurfaceElevated)
                                .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
                                .clickable { viewModel.selectControlPreset(preset) }
                                .padding(horizontal = 12.dp, vertical = 8.dp)
                        )
                    }
                }
            }

            if (customPresets.isNotEmpty()) {
                item {
                    Text("SAVED CUSTOM PRESETS", color = DesignTokens.Colors.TextMuted, fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        customPresets.keys.forEach { name ->
                            val active = layout.presetId == ControlPresetId.CUSTOM && layout.presetName == name
                            Text(
                                text = name,
                                color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.AccentHudCyan,
                                fontSize = 12.sp,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                                    .background(if (active) DesignTokens.Colors.AccentHudCyan else DesignTokens.Colors.BgSurfaceElevated)
                                    .border(1.dp, DesignTokens.Colors.AccentHudCyan.copy(alpha = 0.5f), RoundedCornerShape(DesignTokens.Radius.Md))
                                    .clickable { viewModel.applyCustomControlPreset(name) }
                                    .padding(horizontal = 12.dp, vertical = 7.dp)
                            )
                        }
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                        .background(DesignTokens.Colors.BgSurfaceElevated)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Hide Advanced Pro Controls", color = DesignTokens.Colors.TextPrimary, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                        Text("Keeps ISO, shutter, focus distance, Kelvin WB & RAW hidden in viewfinder.", color = DesignTokens.Colors.TextMuted, fontSize = 11.sp)
                    }
                    Switch(
                        checked = layout.hideAdvancedControls,
                        onCheckedChange = viewModel::setHideAdvancedControls,
                        colors = SwitchDefaults.colors(checkedThumbColor = DesignTokens.Colors.AccentFilmAmber)
                    )
                }
            }

            // Grouped by 8 categories
            ControlCategory.entries.forEach { category ->
                val controlsInCategory = resolvedControls.filter { it.id.category == category }
                if (controlsInCategory.isNotEmpty()) {
                    item(key = "cat_${category.name}") {
                        Text(
                            text = category.title.uppercase(),
                            color = DesignTokens.Colors.AccentFilmAmber,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(top = 6.dp)
                        )
                    }
                    items(controlsInCategory, key = { it.id.name }) { control ->
                        val availText = when (val a = control.availability) {
                            is ControlAvailability.Available -> a.summary ?: "Hardware ready"
                            is ControlAvailability.AutoOnly -> "${a.badge} • ${a.reason}"
                            is ControlAvailability.Unavailable -> "Unavailable • ${a.shortReason}"
                        }
                        val isUnavailable = control.availability is ControlAvailability.Unavailable
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                                .background(DesignTokens.Colors.BgSurface)
                                .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(control.id.label, color = DesignTokens.Colors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                    if (control.id.isAdvanced) {
                                        Text(
                                            "PRO",
                                            color = DesignTokens.Colors.AccentHudCyan,
                                            fontSize = 9.sp,
                                            fontFamily = FontFamily.Monospace
                                        )
                                    }
                                }
                                Text(
                                    text = availText,
                                    color = if (isUnavailable) DesignTokens.Colors.StatusWarning else DesignTokens.Colors.TextMuted,
                                    fontSize = 11.sp
                                )
                            }

                            IconButton(
                                onClick = { viewModel.moveControl(control.id, -1) },
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(Icons.Default.ArrowUpward, contentDescription = "Move Up", tint = DesignTokens.Colors.TextSecondary, modifier = Modifier.size(16.dp))
                            }
                            IconButton(
                                onClick = { viewModel.moveControl(control.id, +1) },
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(Icons.Default.ArrowDownward, contentDescription = "Move Down", tint = DesignTokens.Colors.TextSecondary, modifier = Modifier.size(16.dp))
                            }
                            IconButton(
                                onClick = { viewModel.toggleQuickAccessPin(control.id) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.PushPin,
                                    contentDescription = "Pin Quick Access",
                                    tint = if (control.isPinnedQuickAccess) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            Switch(
                                checked = control.isEnabledInLayout,
                                onCheckedChange = { enabled -> viewModel.toggleControlEnabled(control.id, enabled) },
                                colors = SwitchDefaults.colors(checkedThumbColor = DesignTokens.Colors.AccentShutter)
                            )
                        }
                    }
                }
            }

            item { Spacer(Modifier.height(24.dp)) }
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
