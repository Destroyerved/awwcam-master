package app.awwcam.nativecamera.ui.settings

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.DarkroomCard
import app.awwcam.nativecamera.ui.components.DarkroomSectionLabel
import app.awwcam.nativecamera.ui.theme.DesignTokens

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    viewModel: MainViewModel,
    onBack: () -> Unit,
    onOpenControlLayout: () -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val prefs by viewModel.userPrefs.collectAsState()
    val permissions by viewModel.permissions.collectAsState()
    val capabilities by viewModel.capabilities.collectAsState()
    val report by viewModel.capabilityReport.collectAsState()
    val authSession by viewModel.authSession.collectAsState()
    val authBusy by viewModel.authBusy.collectAsState()
    val authError by viewModel.authError.collectAsState()
    val quota by viewModel.quota.collectAsState()
    val pendingSync by viewModel.pendingSyncCount.collectAsState()

    var serverUrlInput by remember(prefs.apiBaseUrl) { mutableStateOf(prefs.apiBaseUrl) }
    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var displayNameInput by remember { mutableStateOf("") }
    var isRegisterMode by remember { mutableStateOf(false) }
    var showAccountForm by remember { mutableStateOf(false) }
    var showServerSettings by remember { mutableStateOf(false) }
    var showDiagnostics by remember { mutableStateOf(false) }
    var copiedReportBanner by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        "Settings",
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = DesignTokens.Colors.TextPrimary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = DesignTokens.Colors.BgSurface)
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Camera control layout shortcut
            DarkroomCard(contentPadding = 0.dp, onClick = onOpenControlLayout) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.Tune,
                        contentDescription = null,
                        tint = DesignTokens.Colors.AccentFilmAmber,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "Camera Control Layout",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "Presets, reorder controls, quick-access pins",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp
                        )
                    }
                    Icon(
                        imageVector = Icons.Default.ChevronRight,
                        contentDescription = "Open control layout",
                        tint = DesignTokens.Colors.TextMuted
                    )
                }
            }

            // Privacy & Storage
            DarkroomCard(title = "PRIVACY & STORAGE") {
                ToggleRow(
                    title = "Geotag New Local Photos",
                    subtitle = "Requests foreground location only when enabled.",
                    checked = prefs.geotagPhotos,
                    onCheckedChange = { viewModel.toggleGeotagging(it, activity) }
                )
                ToggleRow(
                    title = "Strip GPS on Cloud Upload",
                    subtitle = "Keeps coordinates private during cloud sync.",
                    checked = prefs.stripGpsOnUpload,
                    onCheckedChange = viewModel::setStripGpsOnUpload
                )
                ToggleRow(
                    title = "Preserve Original Unedited Copy",
                    subtitle = "Enables Before/After comparison and non-destructive re-edits.",
                    checked = prefs.saveOriginalCopy,
                    onCheckedChange = viewModel::setSaveOriginalCopy
                )
            }

            // Permissions
            DarkroomCard(title = "PERMISSIONS") {
                AppPermission.entries
                    .filter { it != AppPermission.STORAGE || Build.VERSION.SDK_INT <= Build.VERSION_CODES.P }
                    .forEach { perm ->
                        val rec = permissions.records[perm]
                        val status = rec?.status ?: PermissionStatus.NOT_REQUESTED
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                Text(
                                    perm.title,
                                    color = DesignTokens.Colors.TextPrimary,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                Text(
                                    text = permissionStatusLabel(status),
                                    color = permissionStatusColor(status),
                                    fontSize = 11.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                            if (status != PermissionStatus.GRANTED) {
                                OutlinedButton(onClick = { viewModel.openAppSettings() }) {
                                    Text("App Settings", fontSize = 11.sp)
                                }
                            }
                        }
                    }
            }

            // Cloud Sync & Account
            DarkroomCard(title = "CLOUD SYNC & ACCOUNT") {
                if (authSession != null) {
                    val session = authSession!!
                    Text(
                        "Signed in as ${session.email}",
                        color = DesignTokens.Colors.StatusSuccess,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        "Pending sync queue: $pendingSync item(s)",
                        color = DesignTokens.Colors.TextSecondary,
                        fontSize = 12.sp
                    )
                    quota?.let { q ->
                        Text(
                            "Quota: ${q.photoCount}/${q.maxPhotos} photos • ${q.usedBytes / (1024 * 1024)} MB used",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { viewModel.triggerSyncNow() }) {
                            Text("Sync Now")
                        }
                        OutlinedButton(onClick = { viewModel.logout() }) {
                            Text("Sign Out")
                        }
                    }
                } else {
                    Text(
                        "Camera and local gallery work fully offline. Sign in only if you want multi-device cloud backup.",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 12.sp
                    )
                    Button(
                        onClick = { showAccountForm = !showAccountForm },
                        colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentFilmAmber)
                    ) {
                        Text(
                            text = if (showAccountForm) "Hide Sign In" else "Sign In or Register",
                            color = DesignTokens.Colors.BgCanvas
                        )
                    }

                    if (showAccountForm) {
                        if (isRegisterMode) {
                            OutlinedTextField(
                                value = displayNameInput,
                                onValueChange = { displayNameInput = it },
                                label = { Text("Display Name") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        OutlinedTextField(
                            value = emailInput,
                            onValueChange = { emailInput = it },
                            label = { Text("Email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = passwordInput,
                            onValueChange = { passwordInput = it },
                            label = { Text("Password (min 10 chars for register)") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        authError?.let {
                            Text(it, color = DesignTokens.Colors.StatusDanger, fontSize = 12.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                enabled = !authBusy,
                                onClick = {
                                    if (isRegisterMode) viewModel.register(emailInput, passwordInput, displayNameInput)
                                    else viewModel.login(emailInput, passwordInput)
                                }
                            ) {
                                Text(if (isRegisterMode) "Create Account" else "Sign In")
                            }
                            OutlinedButton(onClick = { isRegisterMode = !isRegisterMode }) {
                                Text(if (isRegisterMode) "Use Existing" else "Register")
                            }
                        }
                    }
                }

                // Server URL stays reachable whether signed in or not.
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = DesignTokens.Spacing.MinTouchTargetDp)
                        .clickable { showServerSettings = !showServerSettings }
                        .padding(vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        DarkroomSectionLabel("SYNC SERVER")
                        Text(
                            text = prefs.apiBaseUrl.ifBlank { "Not configured" },
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Icon(
                        imageVector = if (showServerSettings) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                        contentDescription = if (showServerSettings) "Collapse server settings" else "Expand server settings",
                        tint = DesignTokens.Colors.TextMuted
                    )
                }
                if (showServerSettings) {
                    OutlinedTextField(
                        value = serverUrlInput,
                        onValueChange = { serverUrlInput = it },
                        label = { Text("Sync Server URL") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedButton(onClick = { viewModel.setApiBaseUrl(serverUrlInput) }) {
                        Text("Save Server URL")
                    }
                }
            }

            // Diagnostics, collapsed by default
            DarkroomCard(contentPadding = 0.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showDiagnostics = !showDiagnostics }
                        .padding(horizontal = 14.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.Info,
                        contentDescription = null,
                        tint = DesignTokens.Colors.TextMuted,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "Diagnostics",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "Camera2 capability report, lens specs & export",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp
                        )
                    }
                    Icon(
                        imageVector = if (showDiagnostics) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                        contentDescription = if (showDiagnostics) "Collapse diagnostics" else "Expand diagnostics",
                        tint = DesignTokens.Colors.TextMuted
                    )
                }

                if (showDiagnostics) {
                    Column(
                        modifier = Modifier.padding(start = 14.dp, end = 14.dp, bottom = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                Text(
                                    "${capabilities.manufacturer} ${capabilities.deviceModel}",
                                    color = DesignTokens.Colors.AccentHudCyan,
                                    fontSize = 12.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                                Text(
                                    capabilities.hardwareLevel.name,
                                    color = DesignTokens.Colors.TextMuted,
                                    fontSize = 10.sp,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                            Row {
                                IconButton(onClick = { viewModel.refreshCapabilities() }) {
                                    Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = DesignTokens.Colors.TextSecondary)
                                }
                                IconButton(onClick = {
                                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                    cm?.setPrimaryClip(ClipData.newPlainText("Awwcam Capability Report", report.toPrettyJson()))
                                    copiedReportBanner = true
                                }) {
                                    Icon(Icons.Default.ContentCopy, contentDescription = "Copy JSON", tint = DesignTokens.Colors.AccentFilmAmber)
                                }
                            }
                        }
                        if (copiedReportBanner) {
                            Text("Copied JSON report to clipboard.", color = DesignTokens.Colors.StatusSuccess, fontSize = 11.sp)
                        }
                        Text(
                            "Manual AE: ${capabilities.supportsManualExposure} • Manual Focus: ${capabilities.supportsManualFocus} • Kelvin WB: ${capabilities.supportsKelvinWhiteBalance} • RAW DNG: ${capabilities.supportsRawDng} • HEIF: ${capabilities.supportsHeif}",
                            color = DesignTokens.Colors.TextSecondary,
                            fontSize = 11.sp
                        )
                        capabilities.lenses.forEach { lens ->
                            Text(
                                "• ${lens.label} (${lens.facing.name}/${lens.lensType.name}) | ${lens.hardwareLevel.name} | ISO ${lens.isoRange?.min ?: "-"}-${lens.isoRange?.max ?: "-"} | RAW=${lens.supportsRawSensor}",
                                color = DesignTokens.Colors.TextMuted,
                                fontSize = 10.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun ToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
            Text(title, color = DesignTokens.Colors.TextPrimary, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            Text(subtitle, color = DesignTokens.Colors.TextMuted, fontSize = 11.sp)
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(checkedThumbColor = DesignTokens.Colors.AccentFilmAmber)
        )
    }
}

private fun permissionStatusLabel(status: PermissionStatus): String = when (status) {
    PermissionStatus.NOT_REQUESTED -> "Not requested"
    PermissionStatus.GRANTED -> "Granted"
    PermissionStatus.DENIED -> "Denied"
    PermissionStatus.PERMANENTLY_DENIED -> "Permanently denied"
    PermissionStatus.REVOKED_BY_OS -> "Revoked by OS"
}

private fun permissionStatusColor(status: PermissionStatus): Color = when (status) {
    PermissionStatus.GRANTED -> DesignTokens.Colors.StatusSuccess
    PermissionStatus.REVOKED_BY_OS,
    PermissionStatus.PERMANENTLY_DENIED,
    PermissionStatus.DENIED -> DesignTokens.Colors.StatusDanger
    PermissionStatus.NOT_REQUESTED -> DesignTokens.Colors.TextMuted
}
