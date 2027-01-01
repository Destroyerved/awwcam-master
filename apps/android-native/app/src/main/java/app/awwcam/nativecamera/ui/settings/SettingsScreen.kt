package app.awwcam.nativecamera.ui.settings

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.BuildConfig
import app.awwcam.nativecamera.data.isServerAddress
import app.awwcam.nativecamera.data.tidyServerAddress
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamCard
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.AwwcamTopBar
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.SecondaryButton
import app.awwcam.nativecamera.ui.components.SwitchRow
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlinx.coroutines.delay

private const val WEBSITE = "https://destroyerved.github.io/awwcam-master/"

@Composable
fun SettingsScreen(
    viewModel: MainViewModel,
    onBack: () -> Unit,
    onOpenControlLayout: () -> Unit
) {
    val activity = LocalContext.current as? Activity
    val uriHandler = LocalUriHandler.current
    val prefs by viewModel.userPrefs.collectAsState()
    val permissions by viewModel.permissions.collectAsState()
    var showLicenses by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = { AwwcamTopBar("Settings", onBack) }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(padding)
                .padding(horizontal = 14.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            AwwcamCard(title = "Camera") {
                LinkRow(
                    title = "Camera tools",
                    subtitle = "Choose which tools you see, and their order",
                    onClick = onOpenControlLayout
                )
                SwitchRow(
                    title = "Keep originals",
                    subtitle = "Lets you change the look later. Takes about twice the space.",
                    checked = prefs.saveOriginalCopy,
                    onCheckedChange = viewModel::setSaveOriginalCopy
                )
            }

            AwwcamCard(title = "Privacy") {
                SwitchRow(
                    title = "Save where photos were taken",
                    subtitle = "Asks for your location only when this is on.",
                    checked = prefs.geotagPhotos,
                    onCheckedChange = { viewModel.toggleGeotagging(it, activity) }
                )
                SwitchRow(
                    title = "Leave the place out of backups",
                    subtitle = "The place stays in the photos on this phone.",
                    checked = prefs.stripGpsOnUpload,
                    onCheckedChange = viewModel::setStripGpsOnUpload
                )
            }

            AwwcamCard(title = "Permissions", verticalSpacing = 6.dp) {
                AppPermission.entries
                    .filter { it != AppPermission.STORAGE || Build.VERSION.SDK_INT <= Build.VERSION_CODES.P }
                    .forEach { permission ->
                        PermissionRow(
                            title = permission.title,
                            status = permissions.records[permission]?.status ?: PermissionStatus.NOT_REQUESTED,
                            onChange = viewModel::openAppSettings
                        )
                    }
            }

            BackupCard(viewModel)
            DiagnosticsCard(viewModel)

            AwwcamCard(title = "About", verticalSpacing = 4.dp) {
                LinkRow("Website and help", "How everything works", onClick = { uriHandler.openUri(WEBSITE) })
                LinkRow("Licenses", "The fonts in this app", onClick = { showLicenses = true })
                Text(
                    "Awwcam ${BuildConfig.VERSION_NAME}",
                    color = DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(top = 8.dp)
                )
            }
            Spacer(Modifier.height(16.dp))
        }
    }

    if (showLicenses) LicensesSheet(onDismiss = { showLicenses = false })
}

@Composable
private fun PermissionRow(title: String, status: PermissionStatus, onChange: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).padding(end = 8.dp)) {
            Text(title, color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.titleSmall)
            Text(
                when (status) {
                    PermissionStatus.GRANTED -> "On"
                    PermissionStatus.NOT_REQUESTED -> "Not needed so far"
                    else -> "Off"
                },
                color = if (status == PermissionStatus.GRANTED) DesignTokens.Colors.StatusSuccess else DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall
            )
        }
        if (status != PermissionStatus.GRANTED) SecondaryButton("Change", onChange)
    }
}

/** Optional: photos can be copied to a server that somebody runs themselves. */
@Composable
private fun BackupCard(viewModel: MainViewModel) {
    val prefs by viewModel.userPrefs.collectAsState()
    val session by viewModel.authSession.collectAsState()
    val isBusy by viewModel.authBusy.collectAsState()
    val error by viewModel.authError.collectAsState()
    val quota by viewModel.quota.collectAsState()
    val pending by viewModel.pendingSyncCount.collectAsState()

    var address by remember(prefs.apiBaseUrl) { mutableStateOf(prefs.apiBaseUrl) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var isNew by remember { mutableStateOf(false) }

    ExpandableCard(
        title = "Backup to your own server",
        subtitle = session?.let { "Signed in as ${it.email}" } ?: "Optional. Awwcam works without an account.",
        startsOpen = false
    ) {
        Text(
            "Awwcam has no cloud. If you run the Awwcam server yourself, your photos can be copied to it.",
            color = DesignTokens.Colors.TextSecondary,
            style = MaterialTheme.typography.bodySmall
        )
        val tidied = tidyServerAddress(address)
        val isWrong = tidied.isNotEmpty() && !isServerAddress(tidied)
        OutlinedTextField(
            value = address,
            onValueChange = { address = it },
            label = { Text("Server address") },
            placeholder = { Text("photos.example.com") },
            isError = isWrong,
            supportingText = if (isWrong) ({ Text("That isn't an address.") }) else null,
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        // Signing out needs the address, so it can only be emptied after that
        val canSave = tidied != prefs.apiBaseUrl && !isWrong && (tidied.isNotEmpty() || session == null)
        if (canSave) SecondaryButton("Save address", { viewModel.setApiBaseUrl(address) })
        // The account is on that server, so signing in comes after it
        if (prefs.apiBaseUrl.isEmpty()) return@ExpandableCard

        if (session != null) {
            Text(
                if (pending == 0) "Everything is backed up." else "$pending waiting to be backed up.",
                color = DesignTokens.Colors.TextPrimary
            )
            quota?.let {
                Text(
                    "${it.photoCount} of ${it.maxPhotos} photos, ${it.usedBytes / (1024 * 1024)} MB",
                    color = DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                PrimaryButton("Back up now", viewModel::triggerSyncNow)
                SecondaryButton("Sign out", viewModel::logout)
            }
            return@ExpandableCard
        }

        if (isNew) {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Your name") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        }
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text(if (isNew) "Password, 10 characters or more" else "Password") },
            visualTransformation = PasswordVisualTransformation(),
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        error?.let { Text(it, color = DesignTokens.Colors.StatusDanger, style = MaterialTheme.typography.bodySmall) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            PrimaryButton(
                text = if (isNew) "Create account" else "Sign in",
                enabled = !isBusy,
                onClick = {
                    if (isNew) viewModel.register(email, password, name) else viewModel.login(email, password)
                }
            )
            SecondaryButton(if (isNew) "I have one" else "New account", { isNew = !isNew })
        }
    }
}

/** What Android says this camera can do, to add to a bug report. */
@Composable
private fun DiagnosticsCard(viewModel: MainViewModel) {
    val context = LocalContext.current
    val capabilities by viewModel.capabilities.collectAsState()
    val report by viewModel.capabilityReport.collectAsState()
    var copied by remember { mutableStateOf(false) }

    ExpandableCard(title = "What this camera can do", subtitle = "Handy when you report a problem", startsOpen = false) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    "${capabilities.manufacturer} ${capabilities.deviceModel}",
                    color = DesignTokens.Colors.TextPrimary,
                    style = MaterialTheme.typography.titleSmall
                )
                Text(
                    "Camera level ${capabilities.hardwareLevel.name}",
                    color = DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            GlassIconButton(Icons.Rounded.Refresh, "Check again", viewModel::refreshCapabilities)
            GlassIconButton(Icons.Rounded.ContentCopy, "Copy the full report", {
                val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Awwcam camera report", report.toPrettyJson()))
                copied = true
            })
        }
        if (copied) Text("Copied.", color = DesignTokens.Colors.StatusSuccess, style = MaterialTheme.typography.bodySmall)
        listOf(
            "Exposure by hand" to capabilities.supportsManualExposure,
            "Focus by hand" to capabilities.supportsManualFocus,
            "Color temperature" to capabilities.supportsKelvinWhiteBalance,
            "RAW files" to capabilities.supportsRawDng
        ).forEach { (label, supported) ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(label, color = DesignTokens.Colors.TextSecondary, style = MaterialTheme.typography.bodySmall)
                Text(
                    if (supported) "Yes" else "No",
                    color = if (supported) DesignTokens.Colors.StatusSuccess else DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }
        capabilities.lenses.forEach { lens ->
            Text(
                "${lens.label} · ${lens.facing.name.lowercase()}, ${lens.lensType.name.lowercase().replace('_', '-')} · " +
                    "ISO ${lens.isoRange?.min ?: "–"} to ${lens.isoRange?.max ?: "–"}" +
                    if (lens.supportsRawSensor) " · RAW" else "",
                color = DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}

@Composable
private fun LicensesSheet(onDismiss: () -> Unit) {
    val assets = LocalContext.current.assets
    val texts = remember {
        assets.list("licenses").orEmpty().sorted().map { file ->
            assets.open("licenses/$file").bufferedReader().use { it.readText() }
        }
    }
    AwwcamSheet(title = "Licenses", onDismiss = onDismiss) {
        texts.forEach { Text(it, color = DesignTokens.Colors.TextSecondary, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun LinkRow(title: String, subtitle: String, onClick: () -> Unit) {
    TitledRow(title, subtitle, Icons.AutoMirrored.Rounded.KeyboardArrowRight, onClick)
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ExpandableCard(
    title: String,
    subtitle: String,
    startsOpen: Boolean,
    content: @Composable ColumnScope.() -> Unit
) {
    var open by remember { mutableStateOf(startsOpen) }
    var tapped by remember { mutableStateOf(false) }
    val intoView = remember { BringIntoViewRequester() }
    // At the bottom of the screen, a card would open below the edge and seem to do nothing.
    LaunchedEffect(open) {
        if (!open || !tapped) return@LaunchedEffect
        // Once it has its size
        delay(60)
        intoView.bringIntoView()
    }
    AwwcamCard {
        TitledRow(title, subtitle, if (open) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, {
            tapped = true
            open = !open
        })
        if (open) {
            Column(
                modifier = Modifier.bringIntoViewRequester(intoView),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                content = content
            )
        }
    }
}

@Composable
private fun TitledRow(title: String, subtitle: String, icon: ImageVector, onClick: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(role = Role.Button, onClick = onClick),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.titleSmall)
            Text(
                subtitle,
                color = DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        Icon(icon, contentDescription = null, tint = DesignTokens.Colors.TextMuted)
    }
}
