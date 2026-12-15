package app.awwcam.nativecamera.ui.camera

import android.app.Activity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.FlashAuto
import androidx.compose.material.icons.filled.FlashOff
import androidx.compose.material.icons.filled.FlashOn
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.gl.LiveFilmPreviewView
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.PermissionUiPrompt
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt

@Composable
fun CameraScreen(
    viewModel: MainViewModel,
    onNavigateToGallery: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onNavigateToControlLayout: () -> Unit
) {
    val context = LocalContext.current
    val activity = context as? Activity
    val lifecycleOwner = LocalLifecycleOwner.current
    val haptics = LocalHapticFeedback.current

    val capabilities by viewModel.capabilities.collectAsState()
    val activeLens by viewModel.activeLens.collectAsState()
    val params by viewModel.cameraParams.collectAsState()
    val layout by viewModel.controlLayout.collectAsState()
    val resolvedControls by viewModel.resolvedControls.collectAsState()
    val profiles by viewModel.filmProfiles.collectAsState()
    val favoriteIds by viewModel.favoriteFilmIds.collectAsState()
    val metrics by viewModel.analysisMetrics.collectAsState()
    val rollDegrees by viewModel.rollDegrees.collectAsState()
    val isCapturing by viewModel.isCapturing.collectAsState()
    val countdownSec by viewModel.countdownRemainingSec.collectAsState()
    val shutterFlashTick by viewModel.shutterFlashTick.collectAsState()
    val isRecording by viewModel.isRecordingVideo.collectAsState()
    val recordingMs by viewModel.recordingDurationMs.collectAsState()
    val permissions by viewModel.permissions.collectAsState()
    val activePrompt by viewModel.activePermissionPrompt.collectAsState()
    val photos by viewModel.photos.collectAsState()
    val banner by viewModel.statusBanner.collectAsState()

    val cameraPermissionGranted = permissions.records[AppPermission.CAMERA]?.status == PermissionStatus.GRANTED
    val activeProfile = profiles.firstOrNull { it.id == params.filmProfileId } ?: profiles.firstOrNull()

    var isProDrawerOpen by remember { mutableStateOf(false) }
    var selectedFilmCategory by remember { mutableStateOf("all") }
    var focusTapNorm by remember { mutableStateOf<Offset?>(null) }
    var viewfinderSize by remember { mutableStateOf(IntSize(1080, 1440)) }
    var showShutterPulse by remember { mutableStateOf(false) }
    var evDragAccum by remember { mutableFloatStateOf(0f) }
    var modeSwipeAccum by remember { mutableFloatStateOf(0f) }

    val previewView = remember { LiveFilmPreviewView(context) }

    LaunchedEffect(shutterFlashTick) {
        if (shutterFlashTick > 0L) {
            showShutterPulse = true
            kotlinx.coroutines.delay(140L)
            showShutterPulse = false
        }
    }

    LaunchedEffect(activeProfile, params.filmStrength, params.focusPeakingEnabled, params.zebraEnabled) {
        previewView.updateRenderParams(
            profile = activeProfile,
            recipe = EditRecipe(
                filmProfileId = params.filmProfileId,
                filmStrength = params.filmStrength,
                aspectRatio = params.aspectRatio
            ),
            focusPeakingEnabled = params.focusPeakingEnabled,
            zebraEnabled = params.zebraEnabled
        )
    }

    LaunchedEffect(cameraPermissionGranted) {
        if (cameraPermissionGranted) {
            viewModel.ensureLegacyStoragePermission(activity)
        }
    }

    LaunchedEffect(cameraPermissionGranted, activeLens?.id, params.captureMode, params.captureFormat) {
        if (cameraPermissionGranted) {
            viewModel.cameraController.bindCamera(
                lifecycleOwner = lifecycleOwner,
                surfaceProvider = previewView.surfaceProvider,
                lens = activeLens,
                params = params
            )
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            when (event) {
                androidx.lifecycle.Lifecycle.Event.ON_RESUME -> previewView.onResume()
                androidx.lifecycle.Lifecycle.Event.ON_PAUSE -> previewView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            // Leaving the camera screen (gallery/settings) must release the
            // camera hardware; otherwise it stays bound to the Activity and
            // blocks other apps while the preview is not visible.
            viewModel.cameraController.unbindCamera()
            previewView.releaseResources()
        }
    }

    val flashAlpha by animateFloatAsState(
        targetValue = if (showShutterPulse) 0.55f else 0f,
        animationSpec = tween(DesignTokens.Motion.FadeFastMs),
        label = "shutterPulse"
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(DesignTokens.Colors.BgCanvas)
    ) {
        // ── Viewfinder Stage ─────────────────────────────────────────────────
        Box(
            modifier = Modifier
                .fillMaxSize()
                .onSizeChanged { viewfinderSize = it }
                .pointerInput(activeLens?.id, viewfinderSize, params.captureMode) {
                    detectTapGestures(
                        onTap = { pos ->
                            val nx = (pos.x / viewfinderSize.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                            val ny = (pos.y / viewfinderSize.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                            focusTapNorm = Offset(nx, ny)
                            viewModel.updateCameraParameters { it.copy(aeLocked = false) }
                            viewModel.cameraController.triggerTapToFocus(
                                nx, ny, viewfinderSize.width.toFloat(), viewfinderSize.height.toFloat(), lockAe = false
                            )
                        },
                        onDoubleTap = {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.flipFrontBackCamera()
                        },
                        onLongPress = { pos ->
                            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                            val nx = (pos.x / viewfinderSize.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                            val ny = (pos.y / viewfinderSize.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                            focusTapNorm = Offset(nx, ny)
                            viewModel.updateCameraParameters { it.copy(aeLocked = true) }
                            viewModel.cameraController.triggerTapToFocus(
                                nx, ny, viewfinderSize.width.toFloat(), viewfinderSize.height.toFloat(), lockAe = true
                            )
                        }
                    )
                }
                .pointerInput(activeLens?.id) {
                    detectTransformGestures { _, _, zoom, _ ->
                        if (abs(zoom - 1f) > 0.01f) {
                            val zr = activeLens?.zoomRatioRange
                            val minZ = zr?.min ?: 1f
                            val maxZ = zr?.max ?: 4f
                            viewModel.updateCameraParameters {
                                it.copy(zoomRatio = (it.zoomRatio * zoom).coerceIn(minZ, maxZ))
                            }
                        }
                    }
                }
                .pointerInput(params.captureMode, activeLens?.id) {
                    detectDragGestures(
                        onDragStart = {
                            evDragAccum = 0f
                            modeSwipeAccum = 0f
                        },
                        onDrag = { change, dragAmount ->
                            change.consume()
                            if (abs(dragAmount.y) > abs(dragAmount.x) * 1.4f && focusTapNorm != null) {
                                // Vertical drag adjusts EV compensation cleanly
                                evDragAccum += -dragAmount.y / 65f
                                if (abs(evDragAccum) >= 1f) {
                                    val stepDelta = evDragAccum.toInt()
                                    evDragAccum -= stepDelta
                                    val range = activeLens?.evCompensationRange
                                    if (range != null && range.min < range.max) {
                                        viewModel.updateCameraParameters {
                                            it.copy(evIndex = (it.evIndex + stepDelta).coerceIn(range.min, range.max))
                                        }
                                    }
                                }
                            } else if (abs(dragAmount.x) > abs(dragAmount.y) * 1.5f) {
                                modeSwipeAccum += dragAmount.x
                            }
                        },
                        onDragEnd = {
                            if (abs(modeSwipeAccum) > 120f) {
                                val modes = CaptureMode.entries
                                val curIdx = modes.indexOf(params.captureMode)
                                val nextIdx = if (modeSwipeAccum < 0) (curIdx + 1).coerceAtMost(modes.lastIndex)
                                else (curIdx - 1).coerceAtLeast(0)
                                viewModel.updateCameraParameters { it.copy(captureMode = modes[nextIdx]) }
                            }
                        }
                    )
                }
        ) {
            if (cameraPermissionGranted) {
                AndroidView(
                    factory = { previewView },
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                CameraPermissionPlaceholder(
                    status = permissions.records[AppPermission.CAMERA]?.status,
                    onRequestOrOpenSettings = {
                        viewModel.requestPermissionContextually(AppPermission.CAMERA, activity)
                    }
                )
            }

            // Overlays
            GridOverlay(mode = params.gridOverlayMode)

            if (params.levelEnabled && cameraPermissionGranted) {
                HorizonLevelOverlay(
                    rollDegrees = rollDegrees,
                    modifier = Modifier.align(Alignment.Center)
                )
            }

            FocusReticleOverlay(
                tapPoint = focusTapNorm,
                aeLocked = params.aeLocked,
                evLabel = "${if (params.evIndex > 0) "+" else ""}${"%.1f".format(params.evIndex * (activeLens?.evCompensationStep ?: 0.33f))} EV",
                viewWidthPx = viewfinderSize.width.toFloat(),
                viewHeightPx = viewfinderSize.height.toFloat()
            )

            // Shutter flash pulse
            if (flashAlpha > 0f) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color.White.copy(alpha = flashAlpha))
                )
            }

            // Countdown Overlay
            if (countdownSec > 0) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = countdownSec.toString(),
                        color = DesignTokens.Colors.AccentFilmAmber,
                        fontSize = 84.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace
                    )
                }
            }
        }

        // ── Top Tactile HUD Bar ──────────────────────────────────────────────
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .background(
                    Brush.verticalGradient(
                        listOf(DesignTokens.Colors.BgCanvas.copy(alpha = 0.86f), Color.Transparent)
                    )
                )
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = {
                            val order = FlashSetting.entries
                            val next = order[(order.indexOf(params.flashSetting) + 1) % order.size]
                            viewModel.updateCameraParameters { it.copy(flashSetting = next) }
                        },
                        modifier = Modifier.size(36.dp)
                    ) {
                        Icon(
                            imageVector = when (params.flashSetting) {
                                FlashSetting.OFF -> Icons.Default.FlashOff
                                FlashSetting.AUTO -> Icons.Default.FlashAuto
                                else -> Icons.Default.FlashOn
                            },
                            contentDescription = "Flash",
                            tint = if (params.flashSetting == FlashSetting.OFF) DesignTokens.Colors.TextSecondary else DesignTokens.Colors.AccentFilmAmber
                        )
                    }

                    Text(
                        text = params.captureFormat.shortLabel,
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                            .background(DesignTokens.Colors.BgSurfaceElevated.copy(alpha = 0.85f))
                            .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Sm))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    )

                    Text(
                        text = activeLens?.hardwareLevel?.name ?: "HAL",
                        color = DesignTokens.Colors.AccentHudCyan,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier
                            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.7f))
                            .padding(horizontal = 6.dp, vertical = 4.dp)
                    )

                    if (isRecording) {
                        val secs = (recordingMs / 1000L).toInt()
                        Text(
                            text = "● REC %02d:%02d".format(secs / 60, secs % 60),
                            color = DesignTokens.Colors.StatusDanger,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onNavigateToControlLayout, modifier = Modifier.size(36.dp)) {
                        Icon(
                            imageVector = Icons.Default.Tune,
                            contentDescription = "Control Layout",
                            tint = DesignTokens.Colors.TextPrimary
                        )
                    }
                    IconButton(onClick = onNavigateToSettings, modifier = Modifier.size(36.dp)) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = "Settings",
                            tint = DesignTokens.Colors.TextPrimary
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                if (params.histogramEnabled && cameraPermissionGranted) {
                    LiveHistogramHud(metrics = metrics)
                } else {
                    Spacer(Modifier.width(1.dp))
                }

                Column(
                    horizontalAlignment = Alignment.End,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    // Optical / Digital zoom badge
                    val isOptical = activeLens?.opticalZoomStops?.any { abs(it - params.zoomRatio) < 0.08f } ?: (abs(params.zoomRatio - 1f) < 0.08f)
                    Text(
                        text = "${"%.1f".format(params.zoomRatio)}x ${if (isOptical) "OPT" else "DIG"}",
                        color = if (isOptical) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.AccentFilmAmber,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f), RoundedCornerShape(DesignTokens.Radius.Sm))
                            .padding(horizontal = 6.dp, vertical = 3.dp)
                    )
                    if (params.zebraEnabled && metrics.highlightClippingPercent > 0.5f) {
                        Text(
                            text = "ZEBRA ${metrics.highlightClippingPercent.roundToInt()}%",
                            color = DesignTokens.Colors.AccentFilmAmber,
                            fontSize = 9.sp,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier
                                .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.75f), RoundedCornerShape(DesignTokens.Radius.Sm))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }
            }

            AnimatedVisibility(visible = banner != null, enter = fadeIn(), exit = fadeOut()) {
                banner?.let { msg ->
                    Text(
                        text = msg,
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 11.sp,
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .background(DesignTokens.Colors.BgSurfaceOverlay.copy(alpha = 0.92f), RoundedCornerShape(DesignTokens.Radius.Pill))
                            .padding(horizontal = 12.dp, vertical = 5.dp)
                    )
                }
            }
        }

        // ── Bottom Film Deck, Pro Controls & Tactile Shutter ─────────────────
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .background(
                    Brush.verticalGradient(
                        listOf(Color.Transparent, DesignTokens.Colors.BgCanvas.copy(alpha = 0.92f), DesignTokens.Colors.BgCanvas)
                    )
                )
                .navigationBarsPadding()
                .padding(bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Optical Lens Stops bar
            val backLenses = capabilities.lensesForFacing(activeLens?.facing ?: LensFacing.BACK)
            if (backLenses.isNotEmpty()) {
                Row(
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    backLenses.forEach { lens ->
                        val selected = lens.id == activeLens?.id
                        Text(
                            text = lens.label,
                            color = if (selected) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                                .background(
                                    if (selected) DesignTokens.Colors.AccentFilmAmber
                                    else DesignTokens.Colors.BgSurfaceElevated.copy(alpha = 0.8f)
                                )
                                .clickable { viewModel.switchLens(lens.id) }
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                }
            }

            // Configurable Expert RAW Control Tray
            ProControlsTray(
                layout = layout,
                resolvedControls = resolvedControls,
                activeLens = activeLens,
                allLenses = capabilities.lenses,
                params = params,
                isDrawerOpen = isProDrawerOpen,
                onToggleDrawer = { isProDrawerOpen = !isProDrawerOpen },
                onOpenLayoutEditor = onNavigateToControlLayout,
                onSelectPreset = viewModel::selectControlPreset,
                onUpdateParams = viewModel::updateCameraParameters,
                onSelectLens = viewModel::switchLens
            )

            // Film Category Filter + Strength Slider
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val categories = remember(profiles) {
                    listOf("all", "favorites") + profiles.map { it.category }.distinct()
                }
                Row(
                    modifier = Modifier
                        .weight(1f)
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    categories.forEach { cat ->
                        val selected = selectedFilmCategory == cat
                        Text(
                            text = cat.uppercase(),
                            color = if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                            fontSize = 9.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                                .background(
                                    if (selected) DesignTokens.Colors.BgSurfaceOverlay
                                    else Color.Transparent
                                )
                                .clickable { selectedFilmCategory = cat }
                                .padding(horizontal = 6.dp, vertical = 3.dp)
                        )
                    }
                }

                Text(
                    text = "MIX ${(params.filmStrength * 100).roundToInt()}%",
                    color = DesignTokens.Colors.TextSecondary,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace
                )
            }

            // Film Strength fine slider
            Slider(
                value = params.filmStrength,
                onValueChange = { s -> viewModel.updateCameraParameters { it.copy(filmStrength = s) } },
                valueRange = 0f..1f,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
                    .height(22.dp),
                colors = SliderDefaults.colors(
                    thumbColor = DesignTokens.Colors.AccentFilmAmber,
                    activeTrackColor = DesignTokens.Colors.AccentFilmAmber,
                    inactiveTrackColor = DesignTokens.Colors.BorderSubtle
                )
            )

            // Film Carousel (18 stocks + custom variations)
            val filteredProfiles = remember(profiles, selectedFilmCategory, favoriteIds) {
                when (selectedFilmCategory) {
                    "all" -> profiles
                    "favorites" -> profiles.filter { favoriteIds.contains(it.id) }.ifEmpty { profiles }
                    else -> profiles.filter { it.category == selectedFilmCategory }
                }
            }
            LazyRow(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(filteredProfiles, key = { it.id }) { film ->
                    val isSelected = film.id == params.filmProfileId
                    val isFav = favoriteIds.contains(film.id)
                    FilmStockCard(
                        profile = film,
                        selected = isSelected,
                        isFavorite = isFav,
                        onSelect = { viewModel.selectFilmProfile(film) },
                        onToggleFavorite = { viewModel.toggleFavoriteFilm(film.id) }
                    )
                }
            }

            // Capture Mode Selector
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 24.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                CaptureMode.entries.forEach { mode ->
                    val active = params.captureMode == mode
                    Text(
                        text = mode.label,
                        color = if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        modifier = Modifier
                            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                            .clickable { viewModel.updateCameraParameters { it.copy(captureMode = mode) } }
                            .padding(horizontal = 10.dp, vertical = 4.dp)
                    )
                }
            }

            // Bottom Shutter Deck
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Gallery Thumbnail
                val latestPhoto = photos.firstOrNull()
                Box(
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                        .background(DesignTokens.Colors.BgSurfaceElevated)
                        .border(1.dp, DesignTokens.Colors.BorderStrong, RoundedCornerShape(DesignTokens.Radius.Md))
                        .clickable(onClick = onNavigateToGallery),
                    contentAlignment = Alignment.Center
                ) {
                    if (latestPhoto != null && File(latestPhoto.thumbnailPath).exists()) {
                        Image(
                            painter = rememberAsyncImagePainter(File(latestPhoto.thumbnailPath)),
                            contentDescription = "Gallery",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Default.PhotoLibrary,
                            contentDescription = "Open Gallery",
                            tint = DesignTokens.Colors.TextSecondary
                        )
                    }
                }

                // Tactile Shutter Button (tap = photo / toggle video; long-press = 4x burst)
                val shutterColor = when {
                    params.captureMode == CaptureMode.VIDEO && isRecording -> DesignTokens.Colors.StatusDanger
                    params.captureMode == CaptureMode.VIDEO -> DesignTokens.Colors.AccentShutter
                    else -> DesignTokens.Colors.TextPrimary
                }
                Box(
                    modifier = Modifier
                        .size(76.dp)
                        .clip(CircleShape)
                        .border(3.dp, DesignTokens.Colors.TextPrimary, CircleShape)
                        .padding(6.dp)
                        .clip(CircleShape)
                        .background(if (isCapturing) DesignTokens.Colors.AccentFilmAmber else shutterColor)
                        .pointerInput(cameraPermissionGranted, params.captureMode) {
                            detectTapGestures(
                                onTap = {
                                    if (!cameraPermissionGranted) {
                                        viewModel.requestPermissionContextually(AppPermission.CAMERA, activity)
                                        return@detectTapGestures
                                    }
                                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                    viewModel.triggerCapture(burstCount = 1)
                                },
                                onLongPress = {
                                    if (!cameraPermissionGranted) return@detectTapGestures
                                    haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                    if (params.captureMode == CaptureMode.VIDEO) {
                                        viewModel.toggleVideoRecording(activity)
                                    } else {
                                        viewModel.triggerCapture(burstCount = 4)
                                    }
                                }
                            )
                        },
                    contentAlignment = Alignment.Center
                ) {
                    if (params.captureMode == CaptureMode.VIDEO && isRecording) {
                        Box(
                            modifier = Modifier
                                .size(24.dp)
                                .background(DesignTokens.Colors.TextPrimary, RoundedCornerShape(4.dp))
                        )
                    }
                }

                // Front/Rear Camera Flip
                IconButton(
                    onClick = { viewModel.flipFrontBackCamera() },
                    modifier = Modifier
                        .size(52.dp)
                        .clip(CircleShape)
                        .background(DesignTokens.Colors.BgSurfaceElevated)
                        .border(1.dp, DesignTokens.Colors.BorderSubtle, CircleShape)
                ) {
                    Icon(
                        imageVector = Icons.Default.Cameraswitch,
                        contentDescription = "Switch Front/Back Camera",
                        tint = DesignTokens.Colors.TextPrimary
                    )
                }
            }
        }
    }

    // ── Contextual Permission Prompts ────────────────────────────────────────
    activePrompt?.let { prompt ->
        when (prompt) {
            is PermissionUiPrompt.Rationale -> {
                AlertDialog(
                    onDismissRequest = { viewModel.dismissPermissionPrompt(prompt.permission, wasRationale = true) },
                    containerColor = DesignTokens.Colors.BgSurfaceElevated,
                    title = { Text(prompt.permission.title, color = DesignTokens.Colors.TextPrimary) },
                    text = { Text(prompt.permission.rationale, color = DesignTokens.Colors.TextSecondary) },
                    confirmButton = {
                        Button(
                            onClick = { viewModel.acceptPermissionRationale(prompt.permission) },
                            colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentShutter)
                        ) {
                            Text("Continue")
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { viewModel.dismissPermissionPrompt(prompt.permission, wasRationale = true) }) {
                            Text("Not Now", color = DesignTokens.Colors.TextSecondary)
                        }
                    }
                )
            }
            is PermissionUiPrompt.SettingsGuidance -> {
                AlertDialog(
                    onDismissRequest = { viewModel.dismissPermissionPrompt(prompt.permission, wasRationale = false) },
                    containerColor = DesignTokens.Colors.BgSurfaceElevated,
                    title = { Text("${prompt.permission.title} Disabled", color = DesignTokens.Colors.TextPrimary) },
                    text = { Text(prompt.permission.deniedGuidance, color = DesignTokens.Colors.TextSecondary) },
                    confirmButton = {
                        Button(
                            onClick = { viewModel.openAppSettings() },
                            colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentFilmAmber)
                        ) {
                            Text("Open Settings", color = DesignTokens.Colors.BgCanvas)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { viewModel.dismissPermissionPrompt(prompt.permission, wasRationale = false) }) {
                            Text("Keep Off", color = DesignTokens.Colors.TextSecondary)
                        }
                    }
                )
            }
        }
    }
}

@Composable
private fun FilmStockCard(
    profile: FilmProfile,
    selected: Boolean,
    isFavorite: Boolean,
    onSelect: () -> Unit,
    onToggleFavorite: () -> Unit
) {
    val accent = when (profile.category) {
        "retro" -> Color(0xFF4A7A8C)
        "analog" -> Color(0xFFD98A3D)
        "disposable" -> Color(0xFF3E6B47)
        "vintage" -> Color(0xFFC9A66B)
        "cinematic" -> Color(0xFF2D6F7A)
        "experimental" -> Color(0xFFA84C8C)
        "black-and-white" -> Color(0xFF52525B)
        else -> Color(0xFF6B8574)
    }

    Column(
        modifier = Modifier
            .width(86.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (selected) DesignTokens.Colors.BgSurfaceOverlay else DesignTokens.Colors.BgSurface)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BorderSubtle,
                shape = RoundedCornerShape(DesignTokens.Radius.Md)
            )
            .clickable(onClick = onSelect)
            .padding(6.dp),
        verticalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                    .background(accent.copy(alpha = 0.35f))
                    .padding(horizontal = 4.dp, vertical = 1.dp)
            ) {
                Text(
                    text = profile.code,
                    color = DesignTokens.Colors.TextPrimary,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )
            }
            Icon(
                imageVector = if (isFavorite) Icons.Default.Star else Icons.Default.StarBorder,
                contentDescription = "Favorite",
                tint = if (isFavorite) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                modifier = Modifier
                    .size(14.dp)
                    .clickable(onClick = onToggleFavorite)
            )
        }
        Text(
            text = profile.name,
            color = DesignTokens.Colors.TextPrimary,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = profile.format,
            color = DesignTokens.Colors.TextMuted,
            fontSize = 8.sp,
            fontFamily = FontFamily.Monospace
        )
    }
}

@Composable
private fun CameraPermissionPlaceholder(
    status: PermissionStatus?,
    onRequestOrOpenSettings: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = if (status == PermissionStatus.REVOKED_BY_OS) "Camera Access Revoked in Settings"
            else "Camera Preview Unavailable",
            color = DesignTokens.Colors.TextPrimary,
            fontSize = 18.sp,
            fontWeight = FontWeight.SemiBold
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "You can browse your Gallery or Settings anytime, or allow Camera access when ready.",
            color = DesignTokens.Colors.TextSecondary,
            fontSize = 13.sp
        )
        Spacer(Modifier.height(16.dp))
        Button(
            onClick = onRequestOrOpenSettings,
            colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentShutter)
        ) {
            Text(
                if (status == PermissionStatus.PERMANENTLY_DENIED ||
                    status == PermissionStatus.DENIED ||
                    status == PermissionStatus.REVOKED_BY_OS
                ) "Open App Settings" else "Enable Camera"
            )
        }
    }
}
