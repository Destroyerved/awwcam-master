package app.awwcam.nativecamera.ui.camera

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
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
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.ViewfinderFrame
import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.gl.LiveFilmPreviewView
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.PermissionUiPrompt
import app.awwcam.nativecamera.ui.components.AwwcamChip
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
    val deviceRotation by viewModel.deviceRotationDegrees.collectAsState()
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

    var showProSheet by remember { mutableStateOf(false) }
    var proSheetControl by remember { mutableStateOf<ProControlId?>(null) }
    var showRatioPicker by remember { mutableStateOf(false) }
    var showFilmSheet by remember { mutableStateOf(false) }
    var focusTapNorm by remember { mutableStateOf<Offset?>(null) }
    var viewfinderSize by remember { mutableStateOf(IntSize(1080, 1440)) }
    var showShutterPulse by remember { mutableStateOf(false) }
    var evDragAccum by remember { mutableFloatStateOf(0f) }
    var captureDeckHeight by remember { mutableIntStateOf(0) }

    val previewView = remember { LiveFilmPreviewView(context) }

    LaunchedEffect(shutterFlashTick) {
        if (shutterFlashTick > 0L) {
            showShutterPulse = true
            kotlinx.coroutines.delay(140L)
            showShutterPulse = false
        }
    }

    LaunchedEffect(activeProfile, params.filmStrength, params.focusPeakingEnabled, params.zebraEnabled) {
        val recipe = EditRecipe(
            filmProfileId = params.filmProfileId,
            filmStrength = params.filmStrength,
            aspectRatio = params.aspectRatio
        )
        viewModel.cameraController.setFilm(activeProfile, recipe)
        previewView.updateRenderParams(
            profile = activeProfile,
            recipe = recipe,
            focusPeakingEnabled = params.focusPeakingEnabled,
            zebraEnabled = params.zebraEnabled
        )
    }

    LaunchedEffect(cameraPermissionGranted) {
        if (cameraPermissionGranted) {
            viewModel.ensureLegacyStoragePermission(activity)
        }
    }

    val capabilitiesReady = capabilities.lenses.isNotEmpty()

    // A running clip keeps the shape it started with, even when the phone is turned.
    val heldAspect = remember { floatArrayOf(0f) }
    if (!isRecording || heldAspect[0] == 0f) {
        heldAspect[0] = ViewfinderGeometry.screenAspect(params.activeAspectRatio, deviceRotation)
    }
    val pictureAspect = heldAspect[0]
    // Video is cut to shape by the camera session, photos after they are taken.
    val sessionAspect = pictureAspect.takeIf { params.captureMode == CaptureMode.VIDEO }

    LaunchedEffect(
        cameraPermissionGranted,
        capabilitiesReady,
        activeLens?.id,
        params.captureMode,
        params.captureFormat,
        sessionAspect
    ) {
        // Wait for the async Camera2 capability inspection to populate real lenses
        // so we don't bind once with a null placeholder lens and immediately rebind.
        if (cameraPermissionGranted && capabilitiesReady) {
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

    val hasActiveProSettings =
        params.manualIso != null ||
            params.manualExposureTimeNs != null ||
            params.focusMode == FocusModeSetting.MANUAL ||
            params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN ||
            params.hdrEnabled ||
            params.nightMultiFrameEnabled ||
            params.timerSeconds > 0 ||
            params.aeLocked ||
            params.captureFormat != CaptureFormat.JPEG

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(DesignTokens.Colors.BgCanvas)
    ) {
        val density = LocalDensity.current
        val topBarHeight = WindowInsets.statusBars.getTop(density) + with(density) { 56.dp.roundToPx() }

        // The viewfinder has the shape of the picture that will be saved.
        val frame = if (cameraPermissionGranted) {
            ViewfinderGeometry.fit(
                screenWidth = constraints.maxWidth,
                screenHeight = constraints.maxHeight,
                topBar = topBarHeight,
                bottomDeck = captureDeckHeight,
                aspect = pictureAspect
            )
        } else {
            ViewfinderFrame(0, 0, constraints.maxWidth, constraints.maxHeight)
        }

        // ── Viewfinder Stage ─────────────────────────────────────────────────
        Box(
            modifier = Modifier
                .offset { IntOffset(frame.left, frame.top) }
                .size(with(density) { frame.width.toDp() }, with(density) { frame.height.toDp() })
                .clipToBounds()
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
                .viewfinderGestures(
                    onZoom = { zoom ->
                        val range = activeLens?.zoomRatioRange
                        viewModel.updateCameraParameters {
                            it.copy(
                                zoomRatio = (it.zoomRatio * zoom)
                                    .coerceIn(range?.min ?: 1f, range?.max ?: 4f)
                            )
                        }
                    },
                    onVerticalDrag = { dy ->
                        // Exposure drag is available once the user has tapped a subject.
                        val range = activeLens?.evCompensationRange
                        if (focusTapNorm != null && range != null && range.min < range.max) {
                            evDragAccum -= dy / 65f
                            val steps = evDragAccum.toInt()
                            if (steps != 0) {
                                evDragAccum -= steps
                                viewModel.updateCameraParameters {
                                    it.copy(evIndex = (it.evIndex + steps).coerceIn(range.min, range.max))
                                }
                            }
                        }
                    },
                    onHorizontalSwipe = { dx ->
                        if (abs(dx) > 120f) {
                            val modes = CaptureMode.entries
                            val next = modes.indexOf(params.captureMode) + if (dx < 0) 1 else -1
                            viewModel.updateCameraParameters {
                                it.copy(captureMode = modes[next.coerceIn(0, modes.lastIndex)])
                            }
                        }
                    }
                )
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

        // ── Minimal Top HUD Bar ──────────────────────────────────────────────
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .background(
                    Brush.verticalGradient(
                        listOf(DesignTokens.Colors.BgCanvas.copy(alpha = 0.84f), Color.Transparent)
                    )
                )
                .padding(horizontal = 8.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (showRatioPicker) {
                BackHandler { showRatioPicker = false }
                RatioPicker(
                    selected = params.activeAspectRatio,
                    onSelect = { ratio ->
                        viewModel.updateCameraParameters { it.withAspectRatio(ratio) }
                        showRatioPicker = false
                    },
                    onMore = {
                        showRatioPicker = false
                        proSheetControl = ProControlId.ASPECT_RATIO
                        showProSheet = true
                    }
                )
            } else Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    if (activeLens?.supportsFlash != false) {
                        IconButton(
                            onClick = {
                                val order = FlashSetting.entries
                                val next = order[(order.indexOf(params.flashSetting) + 1) % order.size]
                                viewModel.updateCameraParameters { it.copy(flashSetting = next) }
                            },
                            modifier = Modifier.size(48.dp)
                        ) {
                            Icon(
                                imageVector = when (params.flashSetting) {
                                    FlashSetting.OFF -> Icons.Default.FlashOff
                                    FlashSetting.AUTO -> Icons.Default.FlashAuto
                                    else -> Icons.Default.FlashOn
                                },
                                contentDescription = "Flash",
                                tint = if (params.flashSetting == FlashSetting.OFF) DesignTokens.Colors.TextSecondary
                                else DesignTokens.Colors.AccentFilmAmber
                            )
                        }
                    }

                    if (params.captureFormat != CaptureFormat.JPEG) {
                        StatusBadge(
                            text = params.captureFormat.shortLabel,
                            color = DesignTokens.Colors.TextPrimary
                        )
                    }
                    if (params.timerSeconds > 0) {
                        StatusBadge(
                            text = "TIMER ${params.timerSeconds}s",
                            color = DesignTokens.Colors.AccentFilmAmber
                        )
                    }
                    if (params.aeLocked) {
                        StatusBadge(
                            text = "AE LOCK",
                            color = DesignTokens.Colors.AccentFilmAmber
                        )
                    }
                    if (isRecording) {
                        val secs = (recordingMs / 1000L).toInt()
                        Text(
                            text = "● REC %02d:%02d".format(secs / 60, secs % 60),
                            color = DesignTokens.Colors.StatusDanger,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(start = 4.dp)
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    val ratioLabel = CameraFormats.chipLabel(params.activeAspectRatio)
                    Box(
                        modifier = Modifier
                            .defaultMinSize(
                                minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                                minHeight = DesignTokens.Spacing.MinTouchTargetDp
                            )
                            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                            // Changing the shape would cut a running clip short.
                            .clickable(enabled = !isRecording) { showRatioPicker = true }
                            .semantics { contentDescription = "Aspect ratio $ratioLabel" }
                            // Keeps the outline clear of the rounded touch area.
                            .padding(horizontal = 5.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = ratioLabel,
                            color = if (isRecording) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextPrimary,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .border(
                                    1.5.dp,
                                    if (isRecording) DesignTokens.Colors.TextMuted else DesignTokens.Colors.TextPrimary,
                                    RoundedCornerShape(DesignTokens.Radius.Md)
                                )
                                .padding(horizontal = 6.dp, vertical = 3.dp)
                        )
                    }
                    IconButton(
                        onClick = {
                            proSheetControl = null
                            showProSheet = true
                        },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Tune,
                            contentDescription = "Pro Controls",
                            tint = if (hasActiveProSettings || showProSheet) DesignTokens.Colors.AccentFilmAmber
                            else DesignTokens.Colors.TextPrimary
                        )
                    }
                    IconButton(
                        onClick = onNavigateToSettings,
                        modifier = Modifier.size(48.dp)
                    ) {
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
                    val isOptical = activeLens?.opticalZoomStops?.any {
                        abs(it - params.zoomRatio) < 0.08f
                    } ?: (abs(params.zoomRatio - 1f) < 0.08f)
                    if (abs(params.zoomRatio - 1f) > 0.05f || !isOptical) {
                        Text(
                            text = "${"%.1f".format(params.zoomRatio)}x ${if (isOptical) "OPT" else "DIG"}",
                            color = if (isOptical) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.AccentFilmAmber,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .background(
                                    DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f),
                                    RoundedCornerShape(DesignTokens.Radius.Pill)
                                )
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                    if (params.zebraEnabled && metrics.highlightClippingPercent > 0.5f) {
                        Text(
                            text = "ZEBRA ${metrics.highlightClippingPercent.roundToInt()}%",
                            color = DesignTokens.Colors.AccentFilmAmber,
                            fontSize = 9.sp,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier
                                .background(
                                    DesignTokens.Colors.BgCanvas.copy(alpha = 0.75f),
                                    RoundedCornerShape(DesignTokens.Radius.Pill)
                                )
                                .padding(horizontal = 8.dp, vertical = 3.dp)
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
                            .background(
                                DesignTokens.Colors.BgSurfaceOverlay.copy(alpha = 0.94f),
                                RoundedCornerShape(DesignTokens.Radius.Pill)
                            )
                            .padding(horizontal = 14.dp, vertical = 6.dp)
                    )
                }
            }
        }

        // ── Lens Buttons ─────────────────────────────────────────────────────
        // Over the lower edge of the picture, so they don't take height away from it.
        val facingLenses = capabilities.lensesForFacing(activeLens?.facing ?: LensFacing.BACK)
        if (facingLenses.size > 1 && cameraPermissionGranted) {
            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .offset { IntOffset(0, -captureDeckHeight) }
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                facingLenses.forEach { lens ->
                    val selected = lens.id == activeLens?.id
                    Box(
                        modifier = Modifier
                            .defaultMinSize(
                                minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                                minHeight = DesignTokens.Spacing.MinTouchTargetDp
                            )
                            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                            .clickable { viewModel.switchLens(lens.id) },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = lens.label,
                            color = if (selected) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                                .background(
                                    if (selected) DesignTokens.Colors.AccentFilmAmber
                                    else DesignTokens.Colors.BgSurfaceElevated.copy(alpha = 0.85f)
                                )
                                .padding(horizontal = 14.dp, vertical = 7.dp)
                        )
                    }
                }
            }
        }

        // ── Compact Bottom Capture Deck ──────────────────────────────────────
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .onSizeChanged { captureDeckHeight = it.height }
                .background(
                    Brush.verticalGradient(
                        listOf(Color.Transparent, DesignTokens.Colors.BgCanvas.copy(alpha = 0.92f), DesignTokens.Colors.BgCanvas)
                    )
                )
                .navigationBarsPadding()
                .padding(top = 8.dp, bottom = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            // Compact film strip; categories, favorites and mix live in the picker sheet
            FilmStrip(
                profiles = profiles,
                selectedProfileId = params.filmProfileId,
                filmStrength = params.filmStrength,
                onSelectProfile = { viewModel.selectFilmProfile(it) },
                onOpenPicker = { showFilmSheet = true }
            )

            // Capture Mode Selector
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically
            ) {
                CaptureMode.entries.forEach { mode ->
                    val active = params.captureMode == mode
                    Box(
                        modifier = Modifier
                            .defaultMinSize(
                                minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                                minHeight = DesignTokens.Spacing.MinTouchTargetDp
                            )
                            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                            .clickable {
                                viewModel.updateCameraParameters { it.copy(captureMode = mode) }
                                if (mode == CaptureMode.PRO) {
                                    proSheetControl = null
                                    showProSheet = true
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = mode.label,
                            color = if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextSecondary,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
                                .background(
                                    if (active) DesignTokens.Colors.BgSurfaceElevated
                                    else Color.Transparent
                                )
                                .padding(horizontal = 14.dp, vertical = 7.dp)
                        )
                    }
                }
            }

            // Bottom Shutter Deck
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp, vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                // Gallery Thumbnail
                val latestPhoto = photos.firstOrNull()
                Box(
                    modifier = Modifier
                        .size(48.dp)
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
                            tint = DesignTokens.Colors.TextSecondary,
                            modifier = Modifier.size(22.dp)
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
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(DesignTokens.Colors.BgSurfaceElevated)
                        .border(1.dp, DesignTokens.Colors.BorderSubtle, CircleShape)
                ) {
                    Icon(
                        imageVector = Icons.Default.Cameraswitch,
                        contentDescription = "Switch Front/Back Camera",
                        tint = DesignTokens.Colors.TextPrimary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
        }
    }

    // ── Pro Controls Sheet ───────────────────────────────────────────────────
    if (showProSheet) {
        ProControlsSheet(
            layout = layout,
            resolvedControls = resolvedControls,
            activeLens = activeLens,
            allLenses = capabilities.lenses,
            params = params,
            initialControl = proSheetControl,
            onDismiss = { showProSheet = false },
            onOpenLayoutEditor = {
                showProSheet = false
                onNavigateToControlLayout()
            },
            onSelectPreset = viewModel::selectControlPreset,
            onUpdateParams = viewModel::updateCameraParameters,
            onSelectLens = viewModel::switchLens
        )
    }

    // ── Film Picker Sheet ────────────────────────────────────────────────────
    if (showFilmSheet) {
        FilmPickerSheet(
            profiles = profiles,
            favoriteIds = favoriteIds,
            selectedProfileId = params.filmProfileId,
            filmStrength = params.filmStrength,
            onSelectProfile = { profile ->
                viewModel.selectFilmProfile(profile)
                showFilmSheet = false
            },
            onToggleFavorite = { id -> viewModel.toggleFavoriteFilm(id) },
            onStrengthChange = { strength ->
                viewModel.updateCameraParameters { it.copy(filmStrength = strength) }
            },
            onDismiss = { showFilmSheet = false }
        )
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

/** Everyday formats in place of the top bar, so the viewfinder stays in full view while choosing. */
@Composable
private fun RatioPicker(selected: String, onSelect: (String) -> Unit, onMore: () -> Unit) {
    val ratios = CameraFormats.quickPicks.let { if (selected in it) it else listOf(selected) + it }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        ratios.forEach { ratio ->
            AwwcamChip(
                label = CameraFormats.chipLabel(ratio),
                selected = ratio == selected,
                onClick = { onSelect(ratio) }
            )
        }
        AwwcamChip(label = "More", selected = false, onClick = onMore)
    }
}

@Composable
private fun StatusBadge(text: String, color: Color) {
    Text(
        text = text,
        color = color,
        fontSize = 10.sp,
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Bold,
        modifier = Modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
            .background(DesignTokens.Colors.BgSurfaceElevated.copy(alpha = 0.85f))
            .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Pill))
            .padding(horizontal = 9.dp, vertical = 5.dp)
    )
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
