package app.awwcam.nativecamera.ui.camera

import android.hardware.camera2.CaptureRequest
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CalendarToday
import androidx.compose.material.icons.rounded.Flip
import androidx.compose.material.icons.rounded.GridOn
import androidx.compose.material.icons.rounded.Contrast
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.NightsStay
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Straighten
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.GridOverlayMode
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.AwwcamSlider
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.SectionTitle
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt

/** What tools do that are more than a setting. */
internal class ToolActions(
    val openLooks: () -> Unit,
    val openCameras: () -> Unit,
    val openShapes: () -> Unit,
    val takeBurst: () -> Unit
)

/**
 * Everything else the camera can do: switches for the things many people use, and below
 * them every single control, for whoever wants to set up the photo by hand.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CameraOptionsSheet(
    resolvedControls: List<ResolvedProControl>,
    activeLens: LensCapability?,
    allLenses: List<LensCapability>,
    params: ActiveCameraParameters,
    actions: ToolActions,
    onDismiss: () -> Unit,
    onOpenSettings: () -> Unit,
    onOpenLayoutEditor: () -> Unit,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onSelectLens: (String) -> Unit
) {
    var selectedId by remember { mutableStateOf<ProControlId?>(null) }
    var category by remember { mutableStateOf(ControlCategory.EXPOSURE) }
    val selected = resolvedControls.firstOrNull { it.id == selectedId }

    AwwcamSheet(
        title = "Camera options",
        onDismiss = onDismiss,
        action = { GlassIconButton(Icons.Rounded.Settings, "Settings", onOpenSettings) }
    ) {
        QuickOptions(params, onUpdateParams)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            SectionTitle("Set it by hand")
            TextButton(onClick = onOpenLayoutEditor) {
                Text(
                    "Choose tools",
                    color = DesignTokens.Colors.TextSecondary,
                    style = MaterialTheme.typography.labelMedium
                )
            }
        }

        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            ControlCategory.entries.forEach { entry ->
                AwwcamChip(entry.title, selected = category == entry, onClick = {
                    category = entry
                    if (selectedId?.category != entry) selectedId = null
                })
            }
        }

        val controls = resolvedControls.filter { it.isVisibleInTray && it.id.category == category }
        if (controls.isEmpty()) {
            Text(
                "You hid the tools in this group. Tap “Choose tools” to bring them back.",
                color = DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall
            )
        }
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            controls.forEach { control ->
                ControlChip(
                    control = control,
                    value = formatControlReadout(control.id, params, activeLens),
                    selected = selectedId == control.id,
                    onClick = { selectedId = if (selectedId == control.id) null else control.id }
                )
            }
        }

        selected?.let { control ->
            ControlPanel(
                control = control,
                activeLens = activeLens,
                allLenses = allLenses,
                params = params,
                actions = actions,
                onUpdateParams = onUpdateParams,
                onSelectLens = onSelectLens,
                onClose = { selectedId = null }
            )
        }
    }
}

/** The pinned controls, right on the camera screen in Pro mode. */
@Composable
internal fun ProControlStrip(
    controls: List<ResolvedProControl>,
    params: ActiveCameraParameters,
    activeLens: LensCapability?,
    selectedId: ProControlId?,
    onSelect: (ProControlId) -> Unit,
    onOpenAll: () -> Unit,
    modifier: Modifier = Modifier
) {
    LazyRow(
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        items(controls, key = { it.id }) { control ->
            ControlChip(
                control = control,
                value = formatControlReadout(control.id, params, activeLens),
                selected = selectedId == control.id,
                onClick = { onSelect(control.id) }
            )
        }
        item { AwwcamChip("All tools", selected = false, onClick = onOpenAll) }
    }
}

@Composable
private fun QuickOptions(
    params: ActiveCameraParameters,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit
) {
    val onlyPhotos = "Photos only".takeIf { params.captureMode == CaptureMode.VIDEO }
    // Night always joins four photos, which leaves no room for HDR.
    val night = params.captureMode == CaptureMode.NIGHT
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickOption(Icons.Rounded.CalendarToday, "Date stamp", params.dateStampEnabled, onlyPhotos) {
                onUpdateParams { it.copy(dateStampEnabled = !it.dateStampEnabled) }
            }
            QuickOption(Icons.Rounded.Flip, "Mirror selfies", params.mirrorFrontCamera) {
                onUpdateParams { it.copy(mirrorFrontCamera = !it.mirrorFrontCamera) }
            }
            QuickOption(
                Icons.Rounded.GridOn,
                if (params.gridOverlayMode == GridOverlayMode.OFF) "Grid" else "Grid ${params.gridOverlayMode.label}",
                params.gridOverlayMode != GridOverlayMode.OFF
            ) {
                onUpdateParams { it.copy(gridOverlayMode = it.gridOverlayMode.next()) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickOption(Icons.Rounded.Straighten, "Level", params.levelEnabled) {
                onUpdateParams { it.copy(levelEnabled = !it.levelEnabled) }
            }
            QuickOption(Icons.Rounded.Contrast, "HDR", params.hdrEnabled, onlyPhotos ?: "Not in Night".takeIf { night }) {
                onUpdateParams { it.withHdr(!it.hdrEnabled) }
            }
            QuickOption(
                Icons.Rounded.NightsStay,
                "Low light",
                params.nightMultiFrameEnabled,
                onlyPhotos ?: "Always in Night".takeIf { night }
            ) {
                onUpdateParams { it.withLowLight(!it.nightMultiFrameEnabled) }
            }
        }
    }
}

/** A switch as a tile. [notNow] says why it can't be used at the moment, if so. */
@Composable
private fun RowScope.QuickOption(
    icon: ImageVector,
    label: String,
    on: Boolean,
    notNow: String? = null,
    onClick: () -> Unit
) {
    val active = on && notNow == null
    val content = when {
        active -> DesignTokens.Colors.Ink
        notNow != null -> DesignTokens.Colors.TextMuted
        else -> DesignTokens.Colors.TextPrimary
    }
    Column(
        modifier = Modifier
            .weight(1f)
            // Room for a second line, so that all tiles are equally tall
            .heightIn(min = 92.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (active) DesignTokens.Colors.AccentBlush else DesignTokens.Colors.BgSurfaceElevated)
            .toggleable(active, enabled = notNow == null, role = Role.Switch) { onClick() }
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Icon(icon, contentDescription = null, tint = content, modifier = Modifier.size(22.dp))
        Column {
            Text(label, color = content, style = MaterialTheme.typography.labelMedium, maxLines = 1)
            if (notNow != null) {
                Text(notNow, color = content, style = MaterialTheme.typography.labelSmall, maxLines = 1)
            }
        }
    }
}

private fun GridOverlayMode.next() = GridOverlayMode.entries.let { it[(it.indexOf(this) + 1) % it.size] }

@Composable
private fun ControlChip(control: ResolvedProControl, value: String, selected: Boolean, onClick: () -> Unit) {
    val unavailable = control.availability as? ControlAvailability.Unavailable
    val shape = RoundedCornerShape(DesignTokens.Radius.Sm)
    Column(
        modifier = Modifier
            .heightIn(min = 52.dp)
            .widthIn(min = 64.dp)
            .clip(shape)
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .border(1.5.dp, if (selected) DesignTokens.Colors.AccentPink else Color.Transparent, shape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { this.selected = selected }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(control.id.shortLabel, color = DesignTokens.Colors.TextMuted, style = MaterialTheme.typography.labelSmall)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (unavailable != null) {
                Icon(
                    Icons.Rounded.Lock,
                    contentDescription = "Not available",
                    tint = DesignTokens.Colors.TextMuted,
                    modifier = Modifier.size(12.dp)
                )
            }
            Text(
                text = unavailable?.value ?: value,
                color = when {
                    unavailable != null -> DesignTokens.Colors.TextMuted
                    control.modeBadge == "MAN" || control.modeBadge == "MF" -> DesignTokens.Colors.AccentButter
                    else -> DesignTokens.Colors.TextPrimary
                },
                style = MaterialTheme.typography.labelMedium
            )
        }
    }
}

/** One control with its slider or choices. Also shown on top of the live picture in Pro mode. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ControlPanel(
    control: ResolvedProControl,
    activeLens: LensCapability?,
    allLenses: List<LensCapability>,
    params: ActiveCameraParameters,
    actions: ToolActions,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onSelectLens: (String) -> Unit,
    onClose: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(DesignTokens.Colors.BgSurfaceElevated.copy(alpha = 0.94f))
            .padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 12.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                control.id.label,
                color = DesignTokens.Colors.TextPrimary,
                style = MaterialTheme.typography.titleSmall,
                modifier = Modifier.weight(1f)
            )
            Text(
                formatControlReadout(control.id, params, activeLens),
                color = DesignTokens.Colors.AccentButter,
                style = MaterialTheme.typography.labelMedium
            )
            TextButton(onClick = onClose) {
                Text("Done", color = DesignTokens.Colors.AccentBlush, style = MaterialTheme.typography.labelMedium)
            }
        }

        val availability = control.availability
        if (availability is ControlAvailability.Unavailable) {
            Text(
                availability.shortReason,
                color = DesignTokens.Colors.TextSecondary,
                style = MaterialTheme.typography.bodySmall
            )
            return@Column
        }
        if (availability is ControlAvailability.AutoOnly) {
            Text(
                availability.reason,
                color = DesignTokens.Colors.TextMuted,
                style = MaterialTheme.typography.bodySmall
            )
        }

        when (control.id) {
            ProControlId.ISO -> {
                val range = activeLens?.isoRange
                if (range != null) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OptionChip("Auto", params.manualIso == null) {
                            // Both are set by hand, or neither is.
                            onUpdateParams { it.copy(manualIso = null, manualExposureTimeNs = null) }
                        }
                        val current = (params.manualIso ?: range.min).toFloat()
                        AwwcamSlider(
                            value = current,
                            onValueChange = { v ->
                                val iso = v.roundToInt().coerceIn(range.min, range.max)
                                val exp = params.manualExposureTimeNs
                                    ?: activeLens.exposureTimeNsRange?.let { (it.min + 16_000_000L).coerceAtMost(it.max) }
                                onUpdateParams { it.copy(manualIso = iso, manualExposureTimeNs = exp) }
                            },
                            valueRange = range.min.toFloat()..range.max.toFloat(),
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            ProControlId.SHUTTER_SPEED -> {
                val expRange = activeLens?.exposureTimeNsRange
                if (expRange != null) {
                    val stopsNs = listOf(
                        1_000_000_000L, 500_000_000L, 250_000_000L, 125_000_000L, 66_666_666L,
                        33_333_333L, 16_666_666L, 8_000_000L, 4_000_000L, 2_000_000L, 1_000_000L, 500_000L, 250_000L
                    ).filter { it in expRange.min..expRange.max }
                    ChipRow {
                        OptionChip("Auto", params.manualExposureTimeNs == null) {
                            onUpdateParams { it.copy(manualExposureTimeNs = null, manualIso = null) }
                        }
                        stopsNs.forEach { ns ->
                            OptionChip(formatShutterNs(ns), params.manualExposureTimeNs == ns) {
                                val iso = params.manualIso ?: activeLens.isoRange?.min
                                onUpdateParams { it.copy(manualExposureTimeNs = ns, manualIso = iso) }
                            }
                        }
                    }
                }
            }

            ProControlId.EV_COMPENSATION -> {
                val evRange = activeLens?.evCompensationRange
                if (evRange != null && evRange.min < evRange.max) {
                    AwwcamSlider(
                        value = params.evIndex.toFloat(),
                        onValueChange = { v -> onUpdateParams { it.copy(evIndex = v.roundToInt()) } },
                        valueRange = evRange.min.toFloat()..evRange.max.toFloat()
                    )
                }
            }

            ProControlId.METERING_AE_LOCK -> {
                OptionChip(if (params.aeLocked) "Locked" else "Unlocked", params.aeLocked) {
                    onUpdateParams { it.copy(aeLocked = !it.aeLocked) }
                }
            }

            ProControlId.FOCUS_MODE -> {
                ChipRow {
                    FocusModeSetting.entries.forEach { fm ->
                        val supported = fm != FocusModeSetting.MANUAL || activeLens?.supportsManualFocus == true
                        if (supported) {
                            OptionChip(fm.label, params.focusMode == fm) {
                                onUpdateParams {
                                    it.copy(
                                        focusMode = fm,
                                        manualFocusDiopters = if (fm == FocusModeSetting.MANUAL) {
                                            it.manualFocusDiopters ?: 1.5f
                                        } else null
                                    )
                                }
                            }
                        }
                    }
                }
            }

            ProControlId.MANUAL_FOCUS_DISTANCE -> {
                val maxD = (activeLens?.minFocusDistanceDiopters ?: 10f).coerceAtLeast(0.5f)
                AwwcamSlider(
                    value = params.manualFocusDiopters ?: 0f,
                    onValueChange = { d ->
                        onUpdateParams { it.copy(focusMode = FocusModeSetting.MANUAL, manualFocusDiopters = d) }
                    },
                    valueRange = 0f..maxD
                )
            }

            ProControlId.FOCUS_PEAKING -> {
                OptionChip(onOff(params.focusPeakingEnabled), params.focusPeakingEnabled) {
                    onUpdateParams { it.copy(focusPeakingEnabled = !it.focusPeakingEnabled) }
                }
            }

            ProControlId.WB_PRESET -> {
                ChipRow {
                    WhiteBalancePreset.entries.forEach { preset ->
                        if (preset != WhiteBalancePreset.MANUAL_KELVIN || activeLens?.supportsKelvinWhiteBalance == true) {
                            OptionChip(preset.label, params.wbPreset == preset) {
                                onUpdateParams { it.copy(wbPreset = preset) }
                            }
                        }
                    }
                }
            }

            ProControlId.WB_KELVIN -> {
                AwwcamSlider(
                    value = params.manualKelvin.toFloat(),
                    onValueChange = { k ->
                        onUpdateParams {
                            it.copy(wbPreset = WhiteBalancePreset.MANUAL_KELVIN, manualKelvin = k.roundToInt())
                        }
                    },
                    valueRange = 2300f..8500f
                )
            }

            ProControlId.WB_TINT -> {
                AwwcamSlider(
                    value = params.manualTint,
                    onValueChange = { t ->
                        onUpdateParams { it.copy(wbPreset = WhiteBalancePreset.MANUAL_KELVIN, manualTint = t) }
                    },
                    valueRange = -1f..1f
                )
            }

            ProControlId.LENS_SWITCHER -> {
                ChipRow {
                    allLenses.forEach { lens ->
                        OptionChip(lens.label, activeLens?.id == lens.id) {
                            onSelectLens(lens.id)
                        }
                    }
                }
            }

            ProControlId.ZOOM_SLIDER -> {
                val zr = activeLens?.zoomRatioRange
                AwwcamSlider(
                    value = params.zoomRatio,
                    onValueChange = { z -> onUpdateParams { it.copy(zoomRatio = z) } },
                    valueRange = (zr?.min ?: 1f)..(zr?.max ?: 4f).coerceAtLeast(1.1f)
                )
            }

            ProControlId.FLASH_MODE -> {
                val choices = FlashSetting.choices(activeLens, params.captureMode)
                val flash = params.flashSetting.takeIf { it in choices } ?: FlashSetting.OFF
                ChipRow {
                    choices.forEach { fs ->
                        OptionChip(fs.label, flash == fs) {
                            onUpdateParams { it.copy(flashSetting = fs) }
                        }
                    }
                }
            }

            ProControlId.FILM_PROFILE -> {
                ChipRow {
                    OptionChip("Looks", false, actions.openLooks)
                    OptionChip("Cameras", false, actions.openCameras)
                }
            }

            ProControlId.BURST_CAPTURE -> {
                Text(
                    control.id.description,
                    color = DesignTokens.Colors.TextSecondary,
                    style = MaterialTheme.typography.bodySmall
                )
                ChipRow { OptionChip("Take 4 photos now", false, actions.takeBurst) }
            }

            ProControlId.VIDEO_RECORDING -> {
                ChipRow {
                    listOf(CaptureMode.PHOTO, CaptureMode.VIDEO).forEach { mode ->
                        OptionChip(mode.label, params.captureMode == mode) {
                            onUpdateParams { it.copy(captureMode = mode) }
                        }
                    }
                }
            }

            ProControlId.CAPTURE_FORMAT -> {
                ChipRow {
                    OptionChip("JPEG", params.captureFormat == CaptureFormat.JPEG) {
                        onUpdateParams { it.copy(captureFormat = CaptureFormat.JPEG) }
                    }
                    if (activeLens?.supportsRawSensor == true) {
                        OptionChip("RAW + JPEG", params.captureFormat == CaptureFormat.RAW_PLUS_JPEG) {
                            onUpdateParams { it.copy(captureFormat = CaptureFormat.RAW_PLUS_JPEG) }
                        }
                    }
                }
            }

            ProControlId.ASPECT_RATIO -> {
                val ratio = params.activeAspectRatio
                // Every shape in one row, so one tap is enough. A camera can have a shape of its own.
                val shapes = CameraFormats.presets.map { it.id }.let { if (ratio in it) it else listOf(ratio) + it }
                LazyRow(
                    state = rememberLazyListState(initialFirstVisibleItemIndex = (shapes.indexOf(ratio) - 1).coerceAtLeast(0)),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    item { OptionChip("See all", false, actions.openShapes) }
                    items(shapes, key = { it }) { shape ->
                        OptionChip(CameraFormats.chipLabel(shape), ratio == shape) {
                            onUpdateParams { it.withAspectRatio(shape) }
                        }
                    }
                }
                val selectedPreset = CameraFormats.preset(ratio)
                Text(
                    text = if (selectedPreset != null) {
                        "${selectedPreset.name} · ${selectedPreset.description}"
                    } else {
                        "Your own shape · $ratio"
                    },
                    color = DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall
                )
            }

            ProControlId.DATE_STAMP -> {
                OptionChip(onOff(params.dateStampEnabled), params.dateStampEnabled) {
                    onUpdateParams { it.copy(dateStampEnabled = !it.dateStampEnabled) }
                }
            }

            ProControlId.FILM_STRENGTH -> {
                AwwcamSlider(
                    value = params.filmStrength,
                    onValueChange = { s -> onUpdateParams { it.copy(filmStrength = s) } },
                    valueRange = 0f..1f
                )
            }

            ProControlId.SHARPENING -> {
                ChipRow {
                    listOf(
                        "Off" to CaptureRequest.EDGE_MODE_OFF,
                        "Fast" to CaptureRequest.EDGE_MODE_FAST,
                        "Best" to CaptureRequest.EDGE_MODE_HIGH_QUALITY
                    ).forEach { (label, mode) ->
                        OptionChip(label, params.sharpeningMode == mode) {
                            onUpdateParams { it.copy(sharpeningMode = mode) }
                        }
                    }
                }
            }

            ProControlId.NOISE_REDUCTION -> {
                ChipRow {
                    listOf(
                        "Off" to CaptureRequest.NOISE_REDUCTION_MODE_OFF,
                        "Fast" to CaptureRequest.NOISE_REDUCTION_MODE_FAST,
                        "Best" to CaptureRequest.NOISE_REDUCTION_MODE_HIGH_QUALITY
                    ).forEach { (label, mode) ->
                        OptionChip(label, params.noiseReductionMode == mode) {
                            onUpdateParams { it.copy(noiseReductionMode = mode) }
                        }
                    }
                }
            }

            ProControlId.HIGHLIGHT_SHADOW_RECOVERY -> {
                AwwcamSlider(
                    value = params.highlightShadowRecovery,
                    onValueChange = { v -> onUpdateParams { it.copy(highlightShadowRecovery = v) } },
                    valueRange = 0f..1f
                )
            }

            ProControlId.HDR_BRACKETING -> {
                OptionChip(onOff(params.hdrEnabled), params.hdrEnabled) {
                    onUpdateParams { it.withHdr(!it.hdrEnabled) }
                }
            }

            ProControlId.NIGHT_MULTI_FRAME -> {
                OptionChip(onOff(params.nightMultiFrameEnabled), params.nightMultiFrameEnabled) {
                    onUpdateParams { it.withLowLight(!it.nightMultiFrameEnabled) }
                }
            }

            ProControlId.GRID_OVERLAY -> {
                ChipRow {
                    GridOverlayMode.entries.forEach { gm ->
                        OptionChip(gm.label, params.gridOverlayMode == gm) {
                            onUpdateParams { it.copy(gridOverlayMode = gm) }
                        }
                    }
                }
            }

            ProControlId.HORIZON_LEVEL -> {
                OptionChip(onOff(params.levelEnabled), params.levelEnabled) {
                    onUpdateParams { it.copy(levelEnabled = !it.levelEnabled) }
                }
            }

            ProControlId.LIVE_HISTOGRAM -> {
                OptionChip(onOff(params.histogramEnabled), params.histogramEnabled) {
                    onUpdateParams { it.copy(histogramEnabled = !it.histogramEnabled) }
                }
            }

            ProControlId.ZEBRA_STRIPES -> {
                OptionChip(onOff(params.zebraEnabled), params.zebraEnabled) {
                    onUpdateParams { it.copy(zebraEnabled = !it.zebraEnabled) }
                }
            }

            ProControlId.SHUTTER_TIMER -> {
                ChipRow {
                    listOf(0, 3, 10).forEach { sec ->
                        OptionChip(if (sec == 0) "Off" else "$sec s", params.timerSeconds == sec) {
                            onUpdateParams { it.copy(timerSeconds = sec) }
                        }
                    }
                }
            }

            ProControlId.MIRROR_FRONT_CAMERA -> {
                OptionChip(onOff(params.mirrorFrontCamera), params.mirrorFrontCamera) {
                    onUpdateParams { it.copy(mirrorFrontCamera = !it.mirrorFrontCamera) }
                }
            }

        }
    }
}

@Composable
private fun ChipRow(content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

@Composable
private fun OptionChip(label: String, active: Boolean, onClick: () -> Unit) {
    AwwcamChip(label = label, selected = active, onClick = onClick)
}

private fun onOff(on: Boolean) = if (on) "On" else "Off"

fun formatControlReadout(
    id: ProControlId,
    params: ActiveCameraParameters,
    lens: LensCapability?
): String = when (id) {
    ProControlId.ISO -> params.manualIso?.toString() ?: "Auto"
    ProControlId.SHUTTER_SPEED -> params.manualExposureTimeNs?.let { formatShutterNs(it) } ?: "Auto"
    ProControlId.EV_COMPENSATION -> {
        val ev = params.evIndex * (lens?.evCompensationStep ?: 0.33f)
        "${if (ev > 0.05f) "+" else ""}${"%.1f".format(ev)}"
    }
    ProControlId.METERING_AE_LOCK -> if (params.aeLocked) "Locked" else "Off"
    ProControlId.FOCUS_MODE -> params.focusMode.label
    ProControlId.MANUAL_FOCUS_DISTANCE -> params.manualFocusDiopters?.let { "${"%.1f".format(it)}D" } ?: "Auto"
    ProControlId.FOCUS_PEAKING -> if (params.focusPeakingEnabled) "On" else "Off"
    ProControlId.WB_PRESET -> params.wbPreset.label
    // Kelvin and tint only count once white balance is set by hand.
    ProControlId.WB_KELVIN ->
        if (params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN) "${params.manualKelvin}K" else "Auto"
    ProControlId.WB_TINT ->
        if (params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN) "${(params.manualTint * 100).roundToInt()}" else "Auto"
    ProControlId.LENS_SWITCHER -> lens?.label?.take(8) ?: "1x"
    ProControlId.ZOOM_SLIDER -> "${"%.1f".format(params.zoomRatio)}x"
    ProControlId.FLASH_MODE ->
        (params.flashSetting.takeIf { it in FlashSetting.choices(lens, params.captureMode) } ?: FlashSetting.OFF).label
    ProControlId.CAPTURE_FORMAT -> params.captureFormat.label
    ProControlId.ASPECT_RATIO -> CameraFormats.chipLabel(params.activeAspectRatio)
    ProControlId.DATE_STAMP -> if (params.dateStampEnabled) "On" else "Off"
    ProControlId.FILM_PROFILE -> if (params.filmStrength > 0f) "On" else "Off"
    ProControlId.FILM_STRENGTH -> "${(params.filmStrength * 100).roundToInt()}%"
    ProControlId.SHARPENING -> if (params.sharpeningMode == CaptureRequest.EDGE_MODE_OFF) "Off" else "On"
    ProControlId.NOISE_REDUCTION -> if (params.noiseReductionMode == CaptureRequest.NOISE_REDUCTION_MODE_OFF) "Off" else "On"
    ProControlId.HIGHLIGHT_SHADOW_RECOVERY -> "${(params.highlightShadowRecovery * 100).roundToInt()}%"
    ProControlId.HDR_BRACKETING -> if (params.hdrEnabled) "On" else "Off"
    ProControlId.NIGHT_MULTI_FRAME -> if (params.nightMultiFrameEnabled) "On" else "Off"
    ProControlId.GRID_OVERLAY -> params.gridOverlayMode.label
    ProControlId.HORIZON_LEVEL -> if (params.levelEnabled) "On" else "Off"
    ProControlId.LIVE_HISTOGRAM -> if (params.histogramEnabled) "On" else "Off"
    ProControlId.ZEBRA_STRIPES -> if (params.zebraEnabled) "On" else "Off"
    ProControlId.SHUTTER_TIMER -> if (params.timerSeconds == 0) "Off" else "${params.timerSeconds} s"
    ProControlId.BURST_CAPTURE -> "4x"
    ProControlId.VIDEO_RECORDING -> if (params.captureMode == CaptureMode.VIDEO) "On" else "Off"
    ProControlId.MIRROR_FRONT_CAMERA -> if (params.mirrorFrontCamera) "On" else "Off"
}

private fun formatShutterNs(ns: Long): String {
    val sec = ns / 1_000_000_000.0
    return if (sec >= 0.99) "${"%.1f".format(sec)}s" else "1/${(1.0 / sec).roundToInt().coerceAtLeast(1)}"
}
