package app.awwcam.nativecamera.ui.camera

import android.hardware.camera2.CaptureRequest
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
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
import app.awwcam.nativecamera.procontrols.CameraControlLayout
import app.awwcam.nativecamera.procontrols.ControlAvailability
import app.awwcam.nativecamera.procontrols.ControlCategory
import app.awwcam.nativecamera.procontrols.ControlPresetId
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.ResolvedProControl
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt

@Composable
fun ProControlsTray(
    layout: CameraControlLayout,
    resolvedControls: List<ResolvedProControl>,
    activeLens: LensCapability?,
    allLenses: List<LensCapability>,
    params: ActiveCameraParameters,
    isDrawerOpen: Boolean,
    onToggleDrawer: () -> Unit,
    onOpenLayoutEditor: () -> Unit,
    onSelectPreset: (ControlPresetId) -> Unit,
    onUpdateParams: ((ActiveCameraParameters) -> ActiveCameraParameters) -> Unit,
    onSelectLens: (String) -> Unit
) {
    var selectedControlId by remember { mutableStateOf<ProControlId?>(null) }
    var selectedCategory by remember { mutableStateOf(ControlCategory.EXPOSURE) }

    val quickPins = resolvedControls.filter { it.isPinnedQuickAccess }
    val selectedResolved = resolvedControls.firstOrNull { it.id == selectedControlId }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        // Active control value adjuster card
        AnimatedVisibility(visible = selectedResolved != null) {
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
        }

        // Expandable categorized 8-category Expert RAW drawer
        AnimatedVisibility(visible = isDrawerOpen) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        DesignTokens.Colors.BgSurface.copy(alpha = 0.94f),
                        RoundedCornerShape(DesignTokens.Radius.Lg)
                    )
                    .border(
                        1.dp,
                        DesignTokens.Colors.BorderSubtle,
                        RoundedCornerShape(DesignTokens.Radius.Lg)
                    )
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        ControlPresetId.entries.filter { it != ControlPresetId.CUSTOM }.forEach { preset ->
                            val active = layout.presetId == preset
                            Text(
                                text = preset.displayName.uppercase(),
                                color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextSecondary,
                                fontSize = 10.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                                    .background(
                                        if (active) DesignTokens.Colors.AccentFilmAmber
                                        else DesignTokens.Colors.BgSurfaceOverlay
                                    )
                                    .clickable { onSelectPreset(preset) }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "CUSTOMIZE",
                        color = DesignTokens.Colors.AccentHudCyan,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                            .border(1.dp, DesignTokens.Colors.AccentHudCyan.copy(alpha = 0.5f), RoundedCornerShape(DesignTokens.Radius.Sm))
                            .clickable(onClick = onOpenLayoutEditor)
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                }

                // 8 Category tabs
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ControlCategory.entries.forEach { cat ->
                        val active = selectedCategory == cat
                        Text(
                            text = cat.title,
                            color = if (active) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextMuted,
                            fontSize = 11.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Normal,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                                .background(
                                    if (active) DesignTokens.Colors.BgSurfaceOverlay
                                    else DesignTokens.Colors.BgCanvas
                                )
                                .clickable { selectedCategory = cat }
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }

                // Controls inside selected category
                val categoryControls = resolvedControls.filter {
                    it.isVisibleInTray && it.id.category == selectedCategory
                }
                if (categoryControls.isEmpty()) {
                    Text(
                        text = "No enabled controls in ${selectedCategory.title}. Tap CUSTOMIZE to enable.",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 11.sp
                    )
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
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

        // Quick-access pinned bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                    .background(
                        if (isDrawerOpen) DesignTokens.Colors.AccentFilmAmber
                        else DesignTokens.Colors.BgSurface.copy(alpha = 0.85f)
                    )
                    .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
                    .clickable(onClick = onToggleDrawer)
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                contentAlignment = Alignment.Center
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Tune,
                        contentDescription = "Pro Controls Drawer",
                        tint = if (isDrawerOpen) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                        modifier = Modifier.height(14.dp)
                    )
                    Text(
                        text = layout.presetName.uppercase().take(6),
                        color = if (isDrawerOpen) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Row(
                modifier = Modifier
                    .weight(1f)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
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
    }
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
        else -> DesignTokens.Colors.BgSurface.copy(alpha = 0.84f)
    }
    val borderColor = when {
        selected -> DesignTokens.Colors.AccentFilmAmber
        isUnavailable -> DesignTokens.Colors.BorderSubtle.copy(alpha = 0.5f)
        else -> DesignTokens.Colors.BorderSubtle
    }

    Column(
        modifier = Modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(bg)
            .border(1.dp, borderColor, RoundedCornerShape(DesignTokens.Radius.Md))
            .clickable(onClick = onClick)
            .padding(horizontal = 9.dp, vertical = 5.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(3.dp)
        ) {
            if (isUnavailable) {
                Icon(
                    imageVector = Icons.Default.Lock,
                    contentDescription = "Unsupported",
                    tint = DesignTokens.Colors.TextMuted,
                    modifier = Modifier.height(10.dp)
                )
            }
            Text(
                text = control.id.shortLabel,
                color = if (isUnavailable) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextSecondary,
                fontSize = 9.sp,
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
                    fontSize = 8.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )
            }
        }
        Text(
            text = if (isUnavailable) "AUTO" else valueLabel,
            color = if (isUnavailable) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextPrimary,
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold
        )
    }
}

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
            .background(DesignTokens.Colors.BgSurface.copy(alpha = 0.94f), RoundedCornerShape(DesignTokens.Radius.Lg))
            .border(1.dp, DesignTokens.Colors.BorderStrong, RoundedCornerShape(DesignTokens.Radius.Lg))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "${control.id.label} • ${formatControlReadout(control.id, params, activeLens)}",
                color = DesignTokens.Colors.TextPrimary,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = "DONE",
                color = DesignTokens.Colors.AccentFilmAmber,
                fontSize = 11.sp,
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable(onClick = onClose)
            )
        }

        val avail = control.availability
        if (avail is ControlAvailability.Unavailable) {
            Text(
                text = "Hardware note: ${avail.shortReason}. Running in honest AUTO.",
                color = DesignTokens.Colors.StatusWarning,
                fontSize = 11.sp
            )
            return@Column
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
                            colors = SliderDefaults.colors(
                                thumbColor = DesignTokens.Colors.AccentFilmAmber,
                                activeTrackColor = DesignTokens.Colors.AccentFilmAmber
                            )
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
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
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
                        colors = SliderDefaults.colors(
                            thumbColor = DesignTokens.Colors.AccentFilmAmber,
                            activeTrackColor = DesignTokens.Colors.AccentFilmAmber
                        )
                    )
                }
            }

            ProControlId.METERING_AE_LOCK -> {
                ToggleMiniChip(if (params.aeLocked) "AE LOCKED" else "UNLOCKED", params.aeLocked) {
                    onUpdateParams { it.copy(aeLocked = !it.aeLocked) }
                }
            }

            ProControlId.FOCUS_MODE -> {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                    colors = SliderDefaults.colors(
                        thumbColor = DesignTokens.Colors.AccentHudCyan,
                        activeTrackColor = DesignTokens.Colors.AccentHudCyan
                    )
                )
            }

            ProControlId.FOCUS_PEAKING -> {
                ToggleMiniChip(if (params.focusPeakingEnabled) "PEAKING ON" else "PEAKING OFF", params.focusPeakingEnabled) {
                    onUpdateParams { it.copy(focusPeakingEnabled = !it.focusPeakingEnabled) }
                }
            }

            ProControlId.WB_PRESET -> {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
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
                    colors = SliderDefaults.colors(
                        thumbColor = DesignTokens.Colors.AccentFilmAmber,
                        activeTrackColor = DesignTokens.Colors.AccentFilmAmber
                    )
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
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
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
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    FlashSetting.entries.forEach { fs ->
                        ToggleMiniChip(fs.label, params.flashSetting == fs) {
                            onUpdateParams { it.copy(flashSetting = fs) }
                        }
                    }
                }
            }

            ProControlId.CAPTURE_FORMAT -> {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("4:3", "3:2", "1:1", "16:9", "4:5").forEach { ratio ->
                        ToggleMiniChip(ratio, params.aspectRatio == ratio) {
                            onUpdateParams { it.copy(aspectRatio = ratio) }
                        }
                    }
                }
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
                    colors = SliderDefaults.colors(
                        thumbColor = DesignTokens.Colors.AccentFilmAmber,
                        activeTrackColor = DesignTokens.Colors.AccentFilmAmber
                    )
                )
            }

            ProControlId.SHARPENING -> {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                Text(text = control.id.description, color = DesignTokens.Colors.TextSecondary, fontSize = 11.sp)
            }
        }
    }
}

@Composable
private fun ToggleMiniChip(label: String, active: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
        fontSize = 10.sp,
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
            .background(if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BgSurfaceOverlay)
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 6.dp)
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
    ProControlId.ASPECT_RATIO -> params.aspectRatio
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
