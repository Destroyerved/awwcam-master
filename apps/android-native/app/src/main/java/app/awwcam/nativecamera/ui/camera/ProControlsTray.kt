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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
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
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.GridOverlayMode
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.FormatCategory
import app.awwcam.nativecamera.procontrols.CameraControlLayout
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.DarkroomSectionLabel
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt

/**
 * Full expert control panel hosted in a modal bottom sheet so the viewfinder
 * stays free of persistent pro-control rows and category drawers.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProControlsSheet(
    layout: CameraControlLayout,
    resolvedControls: List<ResolvedProControl>,
    activeLens: LensCapability?,
    allLenses: List<LensCapability>,
    params: ActiveCameraParameters,
    initialControl: ProControlId? = null,
    onDismiss: () -> Unit,
    onOpenLayoutEditor: () -> Unit,
    onSelectPreset: (ControlPresetId) -> Unit,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onSelectLens: (String) -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var selectedControlId by remember { mutableStateOf(initialControl) }
    var selectedCategory by remember { mutableStateOf(ControlCategory.EXPOSURE) }

    val quickPins = resolvedControls.filter { it.isPinnedQuickAccess }
    val selectedResolved = resolvedControls.firstOrNull { it.id == selectedControlId }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = DesignTokens.Colors.BgSurface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 16.dp)
                .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Pro Controls",
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = "${layout.presetName} preset",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace
                    )
                }
                TextButton(onClick = onOpenLayoutEditor) {
                    Icon(
                        imageVector = Icons.Default.Tune,
                        contentDescription = null,
                        tint = DesignTokens.Colors.AccentHudCyan,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = "Customize",
                        color = DesignTokens.Colors.AccentHudCyan,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            selectedResolved?.let { control ->
                ActiveControlDetailBar(
                    control = control,
                    activeLens = activeLens,
                    allLenses = allLenses,
                    params = params,
                    onUpdateParams = onUpdateParams,
                    onSelectLens = onSelectLens,
                    onClose = { selectedControlId = null }
                )
            }

            DarkroomSectionLabel(text = "PRESETS")
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ControlPresetId.entries.filter { it != ControlPresetId.CUSTOM }.forEach { preset ->
                    SelectableChip(
                        label = preset.displayName,
                        active = layout.presetId == preset,
                        onClick = { onSelectPreset(preset) }
                    )
                }
            }

            if (quickPins.isNotEmpty()) {
                DarkroomSectionLabel(text = "QUICK CONTROLS")
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    quickPins.forEach { item ->
                        ControlChip(
                            control = item,
                            valueLabel = formatControlReadout(item.id, params, activeLens),
                            selected = selectedControlId == item.id,
                            onClick = {
                                selectedControlId = if (selectedControlId == item.id) null else item.id
                            }
                        )
                    }
                }
            }

            DarkroomSectionLabel(text = "ALL CONTROLS")
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                ControlCategory.entries.forEach { cat ->
                    SelectableChip(
                        label = cat.title,
                        active = selectedCategory == cat,
                        onClick = { selectedCategory = cat }
                    )
                }
            }

            val categoryControls = resolvedControls.filter {
                it.isVisibleInTray && it.id.category == selectedCategory
            }
            if (categoryControls.isEmpty()) {
                Text(
                    text = "No enabled controls in ${selectedCategory.title}. Tap Customize to enable them.",
                    color = DesignTokens.Colors.TextMuted,
                    fontSize = 12.sp
                )
            } else {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    categoryControls.forEach { item ->
                        ControlChip(
                            control = item,
                            valueLabel = formatControlReadout(item.id, params, activeLens),
                            selected = selectedControlId == item.id,
                            onClick = {
                                selectedControlId = if (selectedControlId == item.id) null else item.id
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SelectableChip(
    label: String,
    active: Boolean,
    onClick: () -> Unit
) {
    AwwcamChip(label = label, selected = active, onClick = onClick)
}

@Composable
private fun ControlChip(
    control: ResolvedProControl,
    valueLabel: String,
    selected: Boolean,
    onClick: () -> Unit
) {
    val isUnavailable = control.availability is ControlAvailability.Unavailable
    val bg = when {
        selected -> DesignTokens.Colors.BgSurfaceOverlay
        isUnavailable -> DesignTokens.Colors.BgCanvas.copy(alpha = 0.65f)
        else -> DesignTokens.Colors.BgSurfaceElevated
    }
    val borderColor = when {
        selected -> DesignTokens.Colors.AccentFilmAmber
        isUnavailable -> DesignTokens.Colors.BorderSubtle.copy(alpha = 0.5f)
        else -> DesignTokens.Colors.BorderSubtle
    }

    Column(
        modifier = Modifier
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(bg)
            .border(1.dp, borderColor, RoundedCornerShape(DesignTokens.Radius.Md))
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 7.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (isUnavailable) {
                Icon(
                    imageVector = Icons.Default.Lock,
                    contentDescription = "Unsupported",
                    tint = DesignTokens.Colors.TextMuted,
                    modifier = Modifier.size(11.dp)
                )
            }
            Text(
                text = control.id.shortLabel,
                color = if (isUnavailable) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextSecondary,
                fontSize = 10.sp,
                fontFamily = FontFamily.Monospace
            )
            if (control.modeBadge.isNotEmpty()) {
                Text(
                    text = control.modeBadge,
                    color = when (control.modeBadge) {
                        "MAN", "MF" -> DesignTokens.Colors.AccentFilmAmber
                        "N/A" -> DesignTokens.Colors.StatusDanger.copy(alpha = 0.8f)
                        else -> DesignTokens.Colors.AccentHudCyan
                    },
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )
            }
        }
        Text(
            text = if (isUnavailable) "AUTO" else valueLabel,
            color = if (isUnavailable) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextPrimary,
            fontSize = 12.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ActiveControlDetailBar(
    control: ResolvedProControl,
    activeLens: LensCapability?,
    allLenses: List<LensCapability>,
    params: ActiveCameraParameters,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onSelectLens: (String) -> Unit,
    onClose: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(DesignTokens.Colors.BgSurfaceElevated, RoundedCornerShape(DesignTokens.Radius.Lg))
            .border(1.dp, DesignTokens.Colors.BorderStrong, RoundedCornerShape(DesignTokens.Radius.Lg))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                Text(
                    text = control.id.label,
                    color = DesignTokens.Colors.TextPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = formatControlReadout(control.id, params, activeLens),
                    color = DesignTokens.Colors.AccentFilmAmber,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace
                )
            }
            TextButton(onClick = onClose) {
                Text(
                    text = "Done",
                    color = DesignTokens.Colors.AccentFilmAmber,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        val avail = control.availability
        if (avail is ControlAvailability.Unavailable) {
            Text(
                text = "Hardware note: ${avail.shortReason}. Running in honest AUTO.",
                color = DesignTokens.Colors.StatusWarning,
                fontSize = 12.sp
            )
            return@Column
        }
        if (avail is ControlAvailability.AutoOnly) {
            Text(
                text = avail.reason,
                color = DesignTokens.Colors.TextMuted,
                fontSize = 11.sp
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
                        ToggleMiniChip("AUTO", params.manualIso == null) {
                            onUpdateParams { it.copy(manualIso = null) }
                        }
                        val current = (params.manualIso ?: range.min).toFloat()
                        Slider(
                            value = current,
                            onValueChange = { v ->
                                val iso = v.roundToInt().coerceIn(range.min, range.max)
                                val exp = params.manualExposureTimeNs
                                    ?: activeLens.exposureTimeNsRange?.let { (it.min + 16_000_000L).coerceAtMost(it.max) }
                                onUpdateParams { it.copy(manualIso = iso, manualExposureTimeNs = exp) }
                            },
                            valueRange = range.min.toFloat()..range.max.toFloat(),
                            modifier = Modifier.weight(1f),
                            colors = amberSliderColors()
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
                        ToggleMiniChip("AUTO", params.manualExposureTimeNs == null) {
                            onUpdateParams { it.copy(manualExposureTimeNs = null) }
                        }
                        stopsNs.forEach { ns ->
                            ToggleMiniChip(formatShutterNs(ns), params.manualExposureTimeNs == ns) {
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
                    Slider(
                        value = params.evIndex.toFloat(),
                        onValueChange = { v -> onUpdateParams { it.copy(evIndex = v.roundToInt()) } },
                        valueRange = evRange.min.toFloat()..evRange.max.toFloat(),
                        colors = amberSliderColors()
                    )
                }
            }

            ProControlId.METERING_AE_LOCK -> {
                ToggleMiniChip(if (params.aeLocked) "AE LOCKED" else "UNLOCKED", params.aeLocked) {
                    onUpdateParams { it.copy(aeLocked = !it.aeLocked) }
                }
            }

            ProControlId.FOCUS_MODE -> {
                ChipRow {
                    FocusModeSetting.entries.forEach { fm ->
                        val supported = fm != FocusModeSetting.MANUAL || activeLens?.supportsManualFocus == true
                        if (supported) {
                            ToggleMiniChip(fm.label, params.focusMode == fm) {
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
                Slider(
                    value = params.manualFocusDiopters ?: 0f,
                    onValueChange = { d ->
                        onUpdateParams { it.copy(focusMode = FocusModeSetting.MANUAL, manualFocusDiopters = d) }
                    },
                    valueRange = 0f..maxD,
                    colors = cyanSliderColors()
                )
            }

            ProControlId.FOCUS_PEAKING -> {
                ToggleMiniChip(if (params.focusPeakingEnabled) "PEAKING ON" else "PEAKING OFF", params.focusPeakingEnabled) {
                    onUpdateParams { it.copy(focusPeakingEnabled = !it.focusPeakingEnabled) }
                }
            }

            ProControlId.WB_PRESET -> {
                ChipRow {
                    WhiteBalancePreset.entries.forEach { preset ->
                        if (preset != WhiteBalancePreset.MANUAL_KELVIN || activeLens?.supportsKelvinWhiteBalance == true) {
                            ToggleMiniChip(preset.label, params.wbPreset == preset) {
                                onUpdateParams { it.copy(wbPreset = preset) }
                            }
                        }
                    }
                }
            }

            ProControlId.WB_KELVIN -> {
                Slider(
                    value = params.manualKelvin.toFloat(),
                    onValueChange = { k ->
                        onUpdateParams {
                            it.copy(wbPreset = WhiteBalancePreset.MANUAL_KELVIN, manualKelvin = k.roundToInt())
                        }
                    },
                    valueRange = 2300f..8500f,
                    colors = amberSliderColors()
                )
            }

            ProControlId.WB_TINT -> {
                Slider(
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
                        ToggleMiniChip(lens.label, activeLens?.id == lens.id) {
                            onSelectLens(lens.id)
                        }
                    }
                }
            }

            ProControlId.ZOOM_SLIDER -> {
                val zr = activeLens?.zoomRatioRange
                Slider(
                    value = params.zoomRatio,
                    onValueChange = { z -> onUpdateParams { it.copy(zoomRatio = z) } },
                    valueRange = (zr?.min ?: 1f)..(zr?.max ?: 4f).coerceAtLeast(1.1f)
                )
            }

            ProControlId.FLASH_MODE -> {
                ChipRow {
                    FlashSetting.entries.forEach { fs ->
                        ToggleMiniChip(fs.label, params.flashSetting == fs) {
                            onUpdateParams { it.copy(flashSetting = fs) }
                        }
                    }
                }
            }

            ProControlId.CAPTURE_FORMAT -> {
                ChipRow {
                    ToggleMiniChip("JPEG", params.captureFormat == CaptureFormat.JPEG) {
                        onUpdateParams { it.copy(captureFormat = CaptureFormat.JPEG) }
                    }
                    if (activeLens?.supportsHeif == true) {
                        ToggleMiniChip("HEIF", params.captureFormat == CaptureFormat.HEIF) {
                            onUpdateParams { it.copy(captureFormat = CaptureFormat.HEIF) }
                        }
                    }
                    if (activeLens?.supportsRawSensor == true) {
                        ToggleMiniChip("RAW", params.captureFormat == CaptureFormat.RAW_DNG) {
                            onUpdateParams { it.copy(captureFormat = CaptureFormat.RAW_DNG) }
                        }
                        ToggleMiniChip("RAW+JPG", params.captureFormat == CaptureFormat.RAW_PLUS_JPEG) {
                            onUpdateParams { it.copy(captureFormat = CaptureFormat.RAW_PLUS_JPEG) }
                        }
                    }
                }
            }

            ProControlId.ASPECT_RATIO -> {
                // Full web-parity format library: Photo, Portrait, Classic
                // Cinema, IMAX, Wide Cinema, and native sensor. Categories
                // keep the 20+ formats compact instead of one giant chip row.
                val ratio = params.activeAspectRatio
                var formatCategory by remember(ratio) {
                    mutableStateOf(CameraFormats.categoryOf(ratio) ?: FormatCategory.PHOTO)
                }
                // Wraps instead of scrolling, so no category is hidden off the edge.
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FormatCategory.entries.forEach { category ->
                        ToggleMiniChip(category.title, formatCategory == category) {
                            formatCategory = category
                        }
                    }
                }
                ChipRow {
                    CameraFormats.presets
                        .filter { it.category == formatCategory }
                        .forEach { preset ->
                            ToggleMiniChip(preset.ratio, ratio == preset.id) {
                                onUpdateParams { it.withAspectRatio(preset.id) }
                            }
                        }
                }
                val selectedPreset = CameraFormats.preset(ratio)
                Text(
                    text = if (selectedPreset != null) {
                        "${selectedPreset.name} · ${selectedPreset.description}"
                    } else {
                        "Custom framing · $ratio"
                    },
                    color = DesignTokens.Colors.TextMuted,
                    fontSize = 11.sp
                )
            }

            ProControlId.DATE_STAMP -> {
                ToggleMiniChip(if (params.dateStampEnabled) "DATE STAMP ON" else "DATE STAMP OFF", params.dateStampEnabled) {
                    onUpdateParams { it.copy(dateStampEnabled = !it.dateStampEnabled) }
                }
            }

            ProControlId.FILM_STRENGTH -> {
                Slider(
                    value = params.filmStrength,
                    onValueChange = { s -> onUpdateParams { it.copy(filmStrength = s) } },
                    valueRange = 0f..1f,
                    colors = amberSliderColors()
                )
            }

            ProControlId.SHARPENING -> {
                ChipRow {
                    listOf(
                        "OFF" to CaptureRequest.EDGE_MODE_OFF,
                        "FAST" to CaptureRequest.EDGE_MODE_FAST,
                        "HQ" to CaptureRequest.EDGE_MODE_HIGH_QUALITY
                    ).forEach { (label, mode) ->
                        ToggleMiniChip(label, params.sharpeningMode == mode) {
                            onUpdateParams { it.copy(sharpeningMode = mode) }
                        }
                    }
                }
            }

            ProControlId.NOISE_REDUCTION -> {
                ChipRow {
                    listOf(
                        "OFF" to CaptureRequest.NOISE_REDUCTION_MODE_OFF,
                        "FAST" to CaptureRequest.NOISE_REDUCTION_MODE_FAST,
                        "HQ" to CaptureRequest.NOISE_REDUCTION_MODE_HIGH_QUALITY
                    ).forEach { (label, mode) ->
                        ToggleMiniChip(label, params.noiseReductionMode == mode) {
                            onUpdateParams { it.copy(noiseReductionMode = mode) }
                        }
                    }
                }
            }

            ProControlId.HIGHLIGHT_SHADOW_RECOVERY -> {
                Slider(
                    value = params.highlightShadowRecovery,
                    onValueChange = { v -> onUpdateParams { it.copy(highlightShadowRecovery = v) } },
                    valueRange = 0f..1f
                )
            }

            ProControlId.HDR_BRACKETING -> {
                ToggleMiniChip(if (params.hdrEnabled) "HDR FUSION ON" else "HDR OFF", params.hdrEnabled) {
                    onUpdateParams { it.copy(hdrEnabled = !it.hdrEnabled) }
                }
            }

            ProControlId.NIGHT_MULTI_FRAME -> {
                ToggleMiniChip(if (params.nightMultiFrameEnabled) "NIGHT BURST ON" else "NIGHT BURST OFF", params.nightMultiFrameEnabled) {
                    onUpdateParams { it.copy(nightMultiFrameEnabled = !it.nightMultiFrameEnabled) }
                }
            }

            ProControlId.GRID_OVERLAY -> {
                ChipRow {
                    GridOverlayMode.entries.forEach { gm ->
                        ToggleMiniChip(gm.label, params.gridOverlayMode == gm) {
                            onUpdateParams { it.copy(gridOverlayMode = gm) }
                        }
                    }
                }
            }

            ProControlId.HORIZON_LEVEL -> {
                ToggleMiniChip(if (params.levelEnabled) "LEVEL ON" else "LEVEL OFF", params.levelEnabled) {
                    onUpdateParams { it.copy(levelEnabled = !it.levelEnabled) }
                }
            }

            ProControlId.LIVE_HISTOGRAM -> {
                ToggleMiniChip(if (params.histogramEnabled) "HISTOGRAM ON" else "HISTOGRAM OFF", params.histogramEnabled) {
                    onUpdateParams { it.copy(histogramEnabled = !it.histogramEnabled) }
                }
            }

            ProControlId.ZEBRA_STRIPES -> {
                ToggleMiniChip(if (params.zebraEnabled) "ZEBRA ON" else "ZEBRA OFF", params.zebraEnabled) {
                    onUpdateParams { it.copy(zebraEnabled = !it.zebraEnabled) }
                }
            }

            ProControlId.SHUTTER_TIMER -> {
                ChipRow {
                    listOf(0, 3, 10).forEach { sec ->
                        ToggleMiniChip(if (sec == 0) "OFF" else "${sec}s", params.timerSeconds == sec) {
                            onUpdateParams { it.copy(timerSeconds = sec) }
                        }
                    }
                }
            }

            ProControlId.MIRROR_FRONT_CAMERA -> {
                ToggleMiniChip(if (params.mirrorFrontCamera) "MIRROR ON" else "MIRROR OFF", params.mirrorFrontCamera) {
                    onUpdateParams { it.copy(mirrorFrontCamera = !it.mirrorFrontCamera) }
                }
            }

            else -> {
                Text(text = control.id.description, color = DesignTokens.Colors.TextSecondary, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun ChipRow(content: @Composable RowScope.() -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
        content = content
    )
}

@Composable
private fun amberSliderColors() = SliderDefaults.colors(
    thumbColor = DesignTokens.Colors.AccentFilmAmber,
    activeTrackColor = DesignTokens.Colors.AccentFilmAmber,
    inactiveTrackColor = DesignTokens.Colors.BorderSubtle
)

@Composable
private fun cyanSliderColors() = SliderDefaults.colors(
    thumbColor = DesignTokens.Colors.AccentHudCyan,
    activeTrackColor = DesignTokens.Colors.AccentHudCyan,
    inactiveTrackColor = DesignTokens.Colors.BorderSubtle
)

@Composable
private fun ToggleMiniChip(label: String, active: Boolean, onClick: () -> Unit) {
    AwwcamChip(
        label = label,
        selected = active,
        onClick = onClick,
        shape = RoundedCornerShape(DesignTokens.Radius.Md)
    )
}

fun formatControlReadout(
    id: ProControlId,
    params: ActiveCameraParameters,
    lens: LensCapability?
): String = when (id) {
    ProControlId.ISO -> params.manualIso?.toString() ?: "AUTO"
    ProControlId.SHUTTER_SPEED -> params.manualExposureTimeNs?.let { formatShutterNs(it) } ?: "AUTO"
    ProControlId.EV_COMPENSATION -> {
        val ev = params.evIndex * (lens?.evCompensationStep ?: 0.33f)
        "${if (ev > 0.05f) "+" else ""}${"%.1f".format(ev)}"
    }
    ProControlId.METERING_AE_LOCK -> if (params.aeLocked) "LOCK" else "OPEN"
    ProControlId.FOCUS_MODE -> params.focusMode.label
    ProControlId.MANUAL_FOCUS_DISTANCE -> params.manualFocusDiopters?.let { "${"%.1f".format(it)}D" } ?: "AF"
    ProControlId.FOCUS_PEAKING -> if (params.focusPeakingEnabled) "ON" else "OFF"
    ProControlId.WB_PRESET -> params.wbPreset.label
    ProControlId.WB_KELVIN -> "${params.manualKelvin}K"
    ProControlId.WB_TINT -> "${(params.manualTint * 100).roundToInt()}"
    ProControlId.LENS_SWITCHER -> lens?.label?.take(8) ?: "1x"
    ProControlId.ZOOM_SLIDER -> "${"%.1f".format(params.zoomRatio)}x"
    ProControlId.FLASH_MODE -> params.flashSetting.label
    ProControlId.CAPTURE_FORMAT -> params.captureFormat.shortLabel
    ProControlId.ASPECT_RATIO -> CameraFormats.chipLabel(params.activeAspectRatio)
    ProControlId.DATE_STAMP -> if (params.dateStampEnabled) "ON" else "OFF"
    ProControlId.FILM_PROFILE -> params.filmProfileId.uppercase()
    ProControlId.FILM_STRENGTH -> "${(params.filmStrength * 100).roundToInt()}%"
    ProControlId.SHARPENING -> if (params.sharpeningMode == CaptureRequest.EDGE_MODE_OFF) "OFF" else "ON"
    ProControlId.NOISE_REDUCTION -> if (params.noiseReductionMode == CaptureRequest.NOISE_REDUCTION_MODE_OFF) "OFF" else "ON"
    ProControlId.HIGHLIGHT_SHADOW_RECOVERY -> "${(params.highlightShadowRecovery * 100).roundToInt()}%"
    ProControlId.HDR_BRACKETING -> if (params.hdrEnabled) "ON" else "OFF"
    ProControlId.NIGHT_MULTI_FRAME -> if (params.nightMultiFrameEnabled) "ON" else "OFF"
    ProControlId.GRID_OVERLAY -> params.gridOverlayMode.label
    ProControlId.HORIZON_LEVEL -> if (params.levelEnabled) "ON" else "OFF"
    ProControlId.LIVE_HISTOGRAM -> if (params.histogramEnabled) "ON" else "OFF"
    ProControlId.ZEBRA_STRIPES -> if (params.zebraEnabled) "ON" else "OFF"
    ProControlId.SHUTTER_TIMER -> if (params.timerSeconds == 0) "OFF" else "${params.timerSeconds}s"
    ProControlId.BURST_CAPTURE -> "4x"
    ProControlId.VIDEO_RECORDING -> "MP4"
    ProControlId.MIRROR_FRONT_CAMERA -> if (params.mirrorFrontCamera) "ON" else "OFF"
}

private fun formatShutterNs(ns: Long): String {
    val sec = ns / 1_000_000_000.0
    return if (sec >= 0.99) "${"%.1f".format(sec)}s" else "1/${(1.0 / sec).roundToInt().coerceAtLeast(1)}"
}
