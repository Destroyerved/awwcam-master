package app.awwcam.nativecamera.ui.camera

import android.app.Activity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.LocalLifecycleOwner
import app.awwcam.nativecamera.R
import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing
import app.awwcam.nativecamera.camera.controller.CaptureFormat
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting
import app.awwcam.nativecamera.camera.controller.FocusModeSetting
import app.awwcam.nativecamera.camera.controller.ViewfinderFrame
import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.camera.controller.WhiteBalancePreset
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.imaging.gl.LiveFilmPreviewView
import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.PermissionStatus
import app.awwcam.nativecamera.procontrols.ProControlId
import app.awwcam.nativecamera.procontrols.pinned
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.PermissionUiPrompt
import app.awwcam.nativecamera.ui.components.AwwcamSlider
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.components.note
import app.awwcam.nativecamera.ui.theme.DesignTokens
import app.awwcam.nativecamera.ui.theme.titleStyle
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlinx.coroutines.delay

private enum class OpenSheet { CAMERAS, LOOKS, SHAPES, OPTIONS }

@Composable
fun CameraScreen(
    viewModel: MainViewModel,
    onOpenPhoto: (String) -> Unit,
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
    val resolvedControls by viewModel.resolvedControls.collectAsState()
    val controlLayout by viewModel.controlLayout.collectAsState()
    val looks by viewModel.looks.collectAsState()
    val cameras by viewModel.cameras.collectAsState()
    val choosingCameras by viewModel.choosingCameras.collectAsState()
    val favoriteIds by viewModel.favoriteFilmIds.collectAsState()
    val metrics by viewModel.analysisMetrics.collectAsState()
    val rollDegrees by viewModel.rollDegrees.collectAsState()
    val deviceRotation by viewModel.deviceRotationDegrees.collectAsState()
    val isCapturing by viewModel.isCapturing.collectAsState()
    val countdownSec by viewModel.countdownRemainingSec.collectAsState()
    val screenFlash by viewModel.screenFlash.collectAsState()
    val shutterFlashTick by viewModel.shutterFlashTick.collectAsState()
    val isRecording by viewModel.isRecordingVideo.collectAsState()
    val recordingMs by viewModel.recordingDurationMs.collectAsState()
    val permissions by viewModel.permissions.collectAsState()
    val activePrompt by viewModel.activePermissionPrompt.collectAsState()
    val photos by viewModel.photos.collectAsState()

    val cameraPermissionGranted = permissions.records[AppPermission.CAMERA]?.status == PermissionStatus.GRANTED
    val activeProfile = looks.firstOrNull { it.id == params.filmProfileId }
        ?: cameras.firstOrNull { it.id == params.filmProfileId }
        ?: looks.firstOrNull()
    val activeLookId = activeProfile?.id.takeIf { params.filmStrength > 0f }

    var openSheet by remember { mutableStateOf<OpenSheet?>(null) }
    var showRatioPicker by remember { mutableStateOf(false) }
    var showStrength by remember { mutableStateOf(false) }
    var proControl by remember { mutableStateOf<ProControlId?>(null) }
    var focusTapNorm by remember { mutableStateOf<Offset?>(null) }
    var viewfinderSize by remember { mutableStateOf(IntSize(1080, 1440)) }
    var showShutterPulse by remember { mutableStateOf(false) }
    var evDragAccum by remember { mutableFloatStateOf(0f) }
    var captureDeckHeight by remember { mutableIntStateOf(0) }

    val previewView = remember { LiveFilmPreviewView(context) }

    LaunchedEffect(shutterFlashTick) {
        if (shutterFlashTick > 0L) {
            showShutterPulse = true
            delay(140L)
            showShutterPulse = false
        }
    }

    // The focus square leaves again once the picture has been set up.
    LaunchedEffect(focusTapNorm, params.evIndex, params.aeLocked) {
        if (focusTapNorm != null && !params.aeLocked) {
            delay(3_000L)
            focusTapNorm = null
        }
    }

    LaunchedEffect(params.captureMode) {
        if (params.captureMode != CaptureMode.PRO) proControl = null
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
    val isVideo = params.captureMode == CaptureMode.VIDEO
    val sessionAspect = pictureAspect.takeIf { isVideo }
    val print = PrintFrame.of(activeProfile?.camera?.frame)
        .takeIf { params.printFrame && activeLookId != null && !isVideo && cameraPermissionGranted }

    LaunchedEffect(
        cameraPermissionGranted,
        capabilitiesReady,
        activeLens?.id,
        params.captureMode,
        params.captureFormat,
        sessionAspect,
        params.mirrorFrontCamera || !isVideo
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
            viewModel.cancelCountdown()
            viewModel.cameraController.unbindCamera()
            previewView.releaseResources()
        }
    }

    val flashAlpha by animateFloatAsState(
        targetValue = if (showShutterPulse) 0.55f else 0f,
        animationSpec = tween(DesignTokens.Motion.FadeFastMs),
        label = "shutterPulse"
    )

    val optionsActive =
        params.manualIso != null ||
            params.manualExposureTimeNs != null ||
            params.focusMode == FocusModeSetting.MANUAL ||
            params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN ||
            !isVideo && (
                params.hdrEnabled ||
                    params.nightMultiFrameEnabled ||
                    params.dateStampEnabled ||
                    params.captureFormat != CaptureFormat.JPEG
                )

    val pressShutter = {
        if (!cameraPermissionGranted) {
            viewModel.requestPermissionContextually(AppPermission.CAMERA, activity)
        } else {
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            viewModel.triggerCapture(burstCount = 1)
        }
    }
    val takeBurst = {
        if (cameraPermissionGranted && !isVideo) {
            haptics.performHapticFeedback(HapticFeedbackType.LongPress)
            viewModel.triggerCapture(burstCount = 4)
        } else {
            pressShutter()
        }
    }
    val toolActions = ToolActions(
        openLooks = { openSheet = OpenSheet.LOOKS },
        openCameras = { openSheet = OpenSheet.CAMERAS },
        openShapes = { openSheet = OpenSheet.SHAPES },
        takeBurst = {
            openSheet = null
            proControl = null
            takeBurst()
        }
    )

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(DesignTokens.Colors.BgCanvas)
    ) {
        val density = LocalDensity.current
        val topBarHeight = WindowInsets.statusBars.getTop(density) + with(density) { TOP_BAR_HEIGHT.roundToPx() }

        // The viewfinder has the shape of the picture that will be saved.
        var paper: ViewfinderFrame? = null
        val frame = if (print != null) {
            val (around, picture) = ViewfinderGeometry.fitPrint(
                screenWidth = constraints.maxWidth,
                screenHeight = constraints.maxHeight,
                topBar = topBarHeight,
                bottomDeck = captureDeckHeight,
                aspect = pictureAspect,
                margins = print.margins.onScreen(deviceRotation)
            )
            paper = around
            picture
        } else if (cameraPermissionGranted) {
            ViewfinderGeometry.fit(
                screenWidth = constraints.maxWidth,
                screenHeight = constraints.maxHeight,
                topBar = topBarHeight,
                bottomDeck = captureDeckHeight,
                aspect = pictureAspect
            )
        } else {
            ViewfinderFrame(0, topBarHeight, constraints.maxWidth, constraints.maxHeight - topBarHeight - captureDeckHeight)
        }

        // ── Viewfinder ───────────────────────────────────────────────────────
        if (print != null) paper?.let { PrintPaper(print, it) }
        Box(
            modifier = Modifier
                .offset { IntOffset(frame.left, frame.top) }
                .size(
                    with(density) { frame.width.toDp() },
                    with(density) { frame.height.coerceAtLeast(0).toDp() }
                )
                .clipToBounds()
                .onSizeChanged { viewfinderSize = it }
                .pointerInput(activeLens?.id, viewfinderSize, params.captureMode) {
                    detectTapGestures(
                        onTap = { pos ->
                            val nx = (pos.x / viewfinderSize.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                            val ny = (pos.y / viewfinderSize.height.coerceAtLeast(1)).coerceIn(0f, 1f)
                            focusTapNorm = Offset(nx, ny)
                            showStrength = false
                            showRatioPicker = false
                            proControl = null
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
                        if (abs(dx) > 120f && !isRecording) {
                            haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            viewModel.stepLook(if (dx < 0) 1 else -1)
                        }
                    }
                )
        ) {
            if (cameraPermissionGranted) {
                AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())
            } else {
                CameraWelcome(
                    status = permissions.records[AppPermission.CAMERA]?.status,
                    onTurnOn = { viewModel.requestPermissionContextually(AppPermission.CAMERA, activity) }
                )
            }

            if (params.dateStampEnabled && !isVideo && cameraPermissionGranted) {
                LiveDateStamp(activeProfile?.camera?.stampColor, deviceRotation)
            }
            GridOverlay(mode = params.gridOverlayMode)

            if (params.levelEnabled && cameraPermissionGranted) {
                HorizonLevelOverlay(rollDegrees = rollDegrees, modifier = Modifier.align(Alignment.Center))
            }

            FocusReticleOverlay(
                tapPoint = focusTapNorm,
                aeLocked = params.aeLocked,
                ev = params.evIndex * (activeLens?.evCompensationStep ?: 0.33f),
                viewWidthPx = viewfinderSize.width.toFloat(),
                viewHeightPx = viewfinderSize.height.toFloat()
            )

            if (cameraPermissionGranted) {
                Row(
                    modifier = Modifier.align(Alignment.TopStart).padding(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (params.histogramEnabled) LiveHistogramHud(metrics = metrics)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (params.captureFormat != CaptureFormat.JPEG && !isVideo) StatusBadge(params.captureFormat.label)
                        if (params.aeLocked) StatusBadge("Focus locked")
                        if (params.evIndex != 0 && focusTapNorm == null) {
                            StatusBadge(evLabel(params.evIndex * (activeLens?.evCompensationStep ?: 0.33f)))
                        }
                        if (params.zebraEnabled && metrics.highlightClippingPercent > 0.5f) {
                            StatusBadge("${metrics.highlightClippingPercent.roundToInt()}% too bright")
                        }
                    }
                }
                LookName(
                    name = when {
                        activeLookId != null -> activeProfile?.displayName.orEmpty()
                        choosingCameras -> "No camera"
                        else -> "No look"
                    },
                    note = activeProfile?.note?.takeIf { activeLookId != null }
                )
            }

            if (flashAlpha > 0f) {
                Box(Modifier.fillMaxSize().background(Color.White.copy(alpha = flashAlpha)))
            }

            if (countdownSec > 0) {
                Text(
                    text = countdownSec.toString(),
                    color = Color.White,
                    style = titleStyle(112.sp).copy(shadow = Shadow(DesignTokens.Colors.AccentPink, blurRadius = 48f)),
                    modifier = Modifier.align(Alignment.Center)
                )
            }

            if (cameraPermissionGranted && print == null) RoundedPictureCorners()
        }

        // ── Top bar ──────────────────────────────────────────────────────────
        Box(Modifier.fillMaxWidth().statusBarsPadding()) {
            when {
                isRecording -> RecordingTime(recordingMs)
                countdownSec > 0 -> CountdownHint()
                showRatioPicker -> RatioPicker(
                    selected = params.activeAspectRatio,
                    onSelect = { ratio ->
                        viewModel.updateCameraParameters { it.withAspectRatio(ratio) }
                        showRatioPicker = false
                    },
                    onMore = {
                        showRatioPicker = false
                        openSheet = OpenSheet.SHAPES
                    },
                    onClose = { showRatioPicker = false }
                )
                else -> CameraTopBar(
                    params = params,
                    flashChoices = FlashSetting.choices(activeLens, params.captureMode),
                    optionsActive = optionsActive,
                    onUpdateParams = viewModel::updateCameraParameters,
                    onPickRatio = { showRatioPicker = true },
                    onOpenOptions = { openSheet = OpenSheet.OPTIONS }
                )
            }
        }

        // ── On the lower edge of the picture ─────────────────────────────────
        // These sit on top of it, so they take no height away from it.
        if (cameraPermissionGranted) {
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .offset { IntOffset(0, frame.top + frame.height - constraints.maxHeight) }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                contentAlignment = Alignment.BottomCenter
            ) {
                val control = proControl?.let { id -> resolvedControls.firstOrNull { it.id == id } }
                when {
                    control != null -> ControlPanel(
                        control = control,
                        activeLens = activeLens,
                        allLenses = capabilities.lenses,
                        params = params,
                        actions = toolActions,
                        onUpdateParams = viewModel::updateCameraParameters,
                        onSelectLens = viewModel::switchLens,
                        onClose = { proControl = null }
                    )
                    showStrength && activeLookId != null -> StrengthBar(params.filmStrength) { strength ->
                        viewModel.updateCameraParameters { it.copy(filmStrength = strength) }
                    }
                    else -> LensRow(
                        lenses = capabilities.lensesForFacing(activeLens?.facing ?: LensFacing.BACK),
                        activeId = activeLens?.id,
                        zoom = params.zoomRatio,
                        onSelect = { lens ->
                            if (lens.id == activeLens?.id) {
                                viewModel.updateCameraParameters { it.copy(zoomRatio = 1f) }
                            } else {
                                viewModel.switchLens(lens.id)
                            }
                        }
                    )
                }
            }
        }

        // ── Capture deck ─────────────────────────────────────────────────────
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .onSizeChanged { captureDeckHeight = it.height }
                .background(DesignTokens.Colors.BgCanvas)
                .semantics { contentDescription = CAPTURE_DECK }
                .navigationBarsPadding()
                .padding(top = 10.dp, bottom = 12.dp)
        ) {
            if (params.captureMode == CaptureMode.PRO) {
                ProControlStrip(
                    controls = resolvedControls.pinned(controlLayout),
                    params = params,
                    activeLens = activeLens,
                    selectedId = proControl,
                    onSelect = { id ->
                        showStrength = false
                        proControl = if (proControl == id) null else id
                    },
                    onOpenAll = { openSheet = OpenSheet.OPTIONS },
                    modifier = Modifier.padding(bottom = 8.dp)
                )
            }
            LookStrip(
                profiles = if (choosingCameras) cameras else looks,
                showsCameras = choosingCameras,
                cameraOnTile = activeProfile?.takeIf { it.camera != null } ?: cameras.firstOrNull(),
                favoriteIds = favoriteIds,
                selectedId = activeLookId,
                onSelect = { look ->
                    showStrength = false
                    if (look == null) viewModel.clearLook() else viewModel.selectFilmProfile(look)
                },
                onAdjust = {
                    proControl = null
                    showStrength = !showStrength
                },
                onOpenCameras = { openSheet = OpenSheet.CAMERAS },
                onOpenLooks = { openSheet = OpenSheet.LOOKS }
            )
            ModeRow(
                selected = params.captureMode,
                enabled = !isRecording,
                onSelect = { mode -> viewModel.updateCameraParameters { it.copy(captureMode = mode) } }
            )
            ShutterRow(
                mode = params.captureMode,
                isRecording = isRecording,
                isBusy = isCapturing,
                isCountingDown = countdownSec > 0,
                photoCount = photos.size,
                latestPhoto = photos.firstOrNull(),
                onPress = pressShutter,
                onHold = takeBurst,
                onOpenPhotos = { photos.firstOrNull()?.let { onOpenPhoto(it.id) } ?: onNavigateToGallery() },
                onFlip = viewModel::flipFrontBackCamera
            )
        }

        if (screenFlash) ScreenLight(activity)
    }

    when (openSheet) {
        OpenSheet.OPTIONS -> CameraOptionsSheet(
            resolvedControls = resolvedControls,
            activeLens = activeLens,
            allLenses = capabilities.lenses,
            params = params,
            actions = toolActions,
            onDismiss = { openSheet = null },
            onOpenSettings = {
                openSheet = null
                onNavigateToSettings()
            },
            onOpenLayoutEditor = {
                openSheet = null
                onNavigateToControlLayout()
            },
            onUpdateParams = viewModel::updateCameraParameters,
            onSelectLens = viewModel::switchLens
        )
        OpenSheet.LOOKS -> LookPickerSheet(
            looks = looks,
            favoriteIds = favoriteIds,
            selectedId = activeLookId,
            strength = params.filmStrength,
            onSelect = { look ->
                if (look == null) viewModel.clearLook() else viewModel.selectFilmProfile(look)
                openSheet = null
            },
            onToggleFavorite = viewModel::toggleFavoriteFilm,
            onStrengthChange = { strength -> viewModel.updateCameraParameters { it.copy(filmStrength = strength) } },
            onDismiss = { openSheet = null }
        )
        OpenSheet.CAMERAS -> CameraPickerSheet(
            cameras = cameras,
            favoriteIds = favoriteIds,
            selectedId = activeLookId,
            strength = params.filmStrength,
            printFrame = params.printFrame,
            onSelect = { camera ->
                if (camera == null) viewModel.clearLook() else viewModel.selectFilmProfile(camera)
                openSheet = null
            },
            onToggleFavorite = viewModel::toggleFavoriteFilm,
            onStrengthChange = { strength -> viewModel.updateCameraParameters { it.copy(filmStrength = strength) } },
            onPrintFrameChange = { on -> viewModel.updateCameraParameters { it.copy(printFrame = on) } },
            onDismiss = { openSheet = null }
        )
        OpenSheet.SHAPES -> ShapeSheet(
            title = if (isVideo) "Video shape" else "Photo shape",
            selected = params.activeAspectRatio,
            deviceRotation = deviceRotation,
            onSelect = { shape ->
                viewModel.updateCameraParameters { it.withAspectRatio(shape) }
                openSheet = null
            },
            onDismiss = { openSheet = null }
        )
        null -> Unit
    }

    activePrompt?.let { prompt -> PermissionDialog(prompt, viewModel) }
}

/** Marks the controls below the picture, so tests can tell where they begin. */
internal const val CAPTURE_DECK = "Camera controls"

internal fun evLabel(ev: Float): String = "${if (ev > 0) "+" else ""}${"%.1f".format(ev)} brightness"

/** The name of a look, large on the picture for a moment after it was picked. */
@Composable
private fun BoxScope.LookName(name: String, note: String?) {
    var shown by remember { mutableStateOf(false) }
    val previous = remember { arrayOf(name) }
    LaunchedEffect(name) {
        if (name == previous[0]) return@LaunchedEffect
        previous[0] = name
        shown = true
        delay(1_300L)
        shown = false
    }
    AnimatedVisibility(
        visible = shown,
        enter = fadeIn(tween(90)) + scaleIn(tween(160), initialScale = 0.92f),
        exit = fadeOut(tween(260)),
        modifier = Modifier.align(Alignment.Center)
    ) {
        val shadow = Shadow(Color.Black.copy(alpha = 0.55f), Offset(0f, 2f), blurRadius = 22f)
        Column(Modifier.padding(horizontal = 28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                name,
                color = Color.White,
                textAlign = TextAlign.Center,
                style = titleStyle(28.sp).copy(shadow = shadow)
            )
            if (note != null) {
                Text(
                    note,
                    color = Color.White,
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.bodyMedium.copy(shadow = shadow, fontWeight = FontWeight.Medium),
                    modifier = Modifier.padding(top = 6.dp).widthIn(max = 280.dp)
                )
            }
        }
    }
}

/**
 * Rounds the corners of the live picture. It is drawn on its own surface that cannot be
 * clipped, so the corners are painted over in the colour of the background instead.
 */
@Composable
private fun RoundedPictureCorners() {
    Box(
        Modifier.fillMaxSize().drawBehind {
            val radius = CornerRadius(22.dp.toPx())
            val corners = Path().apply {
                fillType = PathFillType.EvenOdd
                addRect(Rect(Offset(-1f, -1f), size.copy(size.width + 2f, size.height + 2f)))
                addRoundRect(RoundRect(Rect(Offset.Zero, size), radius))
            }
            drawPath(corners, DesignTokens.Colors.BgCanvas)
        }
    )
}

@Composable
private fun StrengthBar(strength: Float, onChange: (Float) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CircleShape)
            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.82f))
            .padding(horizontal = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Strength", color = DesignTokens.Colors.TextPrimary, style = MaterialTheme.typography.labelMedium)
        AwwcamSlider(
            value = strength,
            // Zero would be "no look", which has its own tile.
            onValueChange = onChange,
            valueRange = 0.05f..1f,
            modifier = Modifier.weight(1f)
        )
        Text(
            "${(strength * 100).roundToInt()}%",
            color = DesignTokens.Colors.TextPrimary,
            textAlign = TextAlign.End,
            style = MaterialTheme.typography.labelMedium,
            modifier = Modifier.width(38.dp)
        )
    }
}

/** One button per lens. The active one also shows how far the picture is zoomed in. */
@Composable
private fun LensRow(
    lenses: List<LensCapability>,
    activeId: String?,
    zoom: Float,
    onSelect: (LensCapability) -> Unit
) {
    val zoomed = abs(zoom - 1f) > 0.05f
    val shown = if (lenses.size > 1) lenses else lenses.filter { zoomed }
    if (shown.isEmpty()) return
    Row(
        modifier = Modifier
            .clip(CircleShape)
            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.55f))
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        shown.forEach { lens ->
            val selected = lens.id == activeId
            Box(
                modifier = Modifier
                    .defaultMinSize(
                        minWidth = DesignTokens.Spacing.MinTouchTargetDp,
                        minHeight = DesignTokens.Spacing.MinTouchTargetDp
                    )
                    .clip(CircleShape)
                    .clickable(role = Role.Button) { onSelect(lens) }
                    .semantics { this.selected = selected },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = if (selected && zoomed) "${"%.1f".format(zoom)}×" else lens.label,
                    color = if (selected) DesignTokens.Colors.Ink else DesignTokens.Colors.TextPrimary,
                    style = MaterialTheme.typography.labelMedium,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(if (selected) DesignTokens.Colors.AccentBlush else Color.Transparent)
                        .padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        }
    }
}

/** What the screen says before the camera may be used. */
@Composable
private fun CameraWelcome(status: PermissionStatus?, onTurnOn: () -> Unit) {
    val turnedOff = status == PermissionStatus.PERMANENTLY_DENIED ||
        status == PermissionStatus.DENIED ||
        status == PermissionStatus.REVOKED_BY_OS
    Column(
        modifier = Modifier.fillMaxSize().padding(horizontal = 32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Image(
            painterResource(R.drawable.ic_launcher_foreground),
            contentDescription = null,
            modifier = Modifier.size(190.dp)
        )
        Text(
            text = "Pick a look.\nTake the shot.",
            color = DesignTokens.Colors.TextPrimary,
            textAlign = TextAlign.Center,
            style = titleStyle(24.sp)
        )
        Spacer(Modifier.height(12.dp))
        Text(
            text = if (turnedOff) "The camera is turned off for Awwcam. You can turn it on in the phone's settings."
            else "Awwcam needs your camera. Your photos stay on your phone.",
            color = DesignTokens.Colors.TextSecondary,
            textAlign = TextAlign.Center
        )
        Spacer(Modifier.height(22.dp))
        PrimaryButton(if (turnedOff) "Open phone settings" else "Turn on camera", onTurnOn)
    }
}

@Composable
private fun PermissionDialog(prompt: PermissionUiPrompt, viewModel: MainViewModel) {
    val permission = when (prompt) {
        is PermissionUiPrompt.Rationale -> prompt.permission
        is PermissionUiPrompt.SettingsGuidance -> prompt.permission
    }
    val asksNow = prompt is PermissionUiPrompt.Rationale
    val dismiss = { viewModel.dismissPermissionPrompt(permission, wasRationale = asksNow) }
    AlertDialog(
        onDismissRequest = dismiss,
        containerColor = DesignTokens.Colors.BgSurfaceElevated,
        title = { Text(if (asksNow) permission.title else "${permission.title} is off") },
        text = {
            Text(
                if (asksNow) permission.rationale else permission.deniedGuidance,
                color = DesignTokens.Colors.TextSecondary
            )
        },
        confirmButton = {
            if (asksNow) PrimaryButton("Continue", { viewModel.acceptPermissionRationale(permission) })
            else PrimaryButton("Open settings", viewModel::openAppSettings)
        },
        dismissButton = {
            TextButton(onClick = dismiss) { Text("Not now", color = DesignTokens.Colors.TextSecondary) }
        }
    )
}
