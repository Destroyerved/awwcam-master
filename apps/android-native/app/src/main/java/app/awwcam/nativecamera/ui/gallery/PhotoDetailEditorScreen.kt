package app.awwcam.nativecamera.ui.gallery

import android.content.Intent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Compare
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.FolderCopy
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.imaging.DateStampRecipe
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.DarkroomCard
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter
import java.io.File
import kotlin.math.roundToInt

private enum class EditSection(val label: String) {
    FILM("Film"),
    TONE("Tone"),
    TEXTURE("Texture")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PhotoDetailEditorScreen(
    photoId: String,
    viewModel: MainViewModel,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val photos by viewModel.photos.collectAsState()
    val albums by viewModel.albums.collectAsState()
    val profiles by viewModel.filmProfiles.collectAsState()
    val isCapturing by viewModel.isCapturing.collectAsState()

    val photo = photos.firstOrNull { it.id == photoId }
    if (photo == null) {
        LaunchedEffect(Unit) { onBack() }
        return
    }

    val processedFile = remember(photo.processedPath) { File(photo.processedPath) }
    val originalFile = remember(photo.originalPath) { photo.originalPath?.let(::File) }
    // Re-editing must always start from the preserved unedited original;
    // without it the processed JPEG would get the film look stacked again.
    val hasOriginalCopy = remember(originalFile) {
        originalFile?.exists() == true
    }

    val initialRecipe = remember(photo.editRecipeJson) { EditRecipeSerializer.decode(photo.editRecipeJson) }
    val exif = remember(photo.exifJson) { EditRecipeSerializer.decodeExif(photo.exifJson) }

    var editingRecipe by remember(photo.editRecipeJson) { mutableStateOf(initialRecipe) }
    var showBeforeAfter by remember { mutableStateOf(false) }
    var splitFraction by remember { mutableFloatStateOf(0.5f) }
    var showExifSheet by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var showAlbumDialog by remember { mutableStateOf(false) }
    var showFilmPickerSheet by remember { mutableStateOf(false) }
    var editSection by remember { mutableStateOf(EditSection.FILM) }

    val selectedProfile = profiles.firstOrNull { it.id == editingRecipe.filmProfileId }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = selectedProfile?.name ?: "Photo",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${photo.width}×${photo.height} • ${photo.syncStatus}",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 10.sp,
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
                    if (hasOriginalCopy) {
                        IconButton(onClick = { showBeforeAfter = !showBeforeAfter }) {
                            Icon(
                                Icons.Default.Compare,
                                contentDescription = "Before/After",
                                tint = if (showBeforeAfter) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextSecondary
                            )
                        }
                    }
                    IconButton(onClick = { viewModel.togglePhotoFavorite(photo) }) {
                        Icon(
                            imageVector = if (photo.isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = "Favorite",
                            tint = if (photo.isFavorite) DesignTokens.Colors.AccentShutter else DesignTokens.Colors.TextSecondary
                        )
                    }
                    IconButton(onClick = { showExifSheet = true }) {
                        Icon(Icons.Default.Info, contentDescription = "EXIF", tint = DesignTokens.Colors.TextSecondary)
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
        ) {
            // Image stage + Before/After split comparison
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(360.dp)
                    .background(DesignTokens.Colors.BgSurface)
            ) {
                Image(
                    painter = rememberAsyncImagePainter(processedFile),
                    contentDescription = "Processed Photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )

                if (showBeforeAfter && hasOriginalCopy && originalFile != null) {
                    val fraction = splitFraction.coerceIn(0.05f, 0.95f)
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .clipToBounds()
                            .drawWithContent {
                                // Clip the original to the left portion without
                                // re-laying it out (keeping before/after pixel-aligned).
                                clipRect(
                                    left = 0f,
                                    top = 0f,
                                    right = size.width * fraction,
                                    bottom = size.height
                                ) {
                                    this@drawWithContent.drawContent()
                                }
                            }
                    ) {
                        Image(
                            painter = rememberAsyncImagePainter(originalFile),
                            contentDescription = "Original Copy",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                    Text(
                        text = "ORIGINAL | FILM",
                        color = DesignTokens.Colors.AccentFilmAmber,
                        fontSize = 10.sp,
                        fontFamily = FontFamily.Monospace,
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(8.dp)
                            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.78f), RoundedCornerShape(DesignTokens.Radius.Sm))
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            if (showBeforeAfter && hasOriginalCopy) {
                Slider(
                    value = splitFraction,
                    onValueChange = { splitFraction = it },
                    valueRange = 0.05f..0.95f,
                    modifier = Modifier.padding(horizontal = 16.dp),
                    colors = SliderDefaults.colors(
                        thumbColor = DesignTokens.Colors.AccentFilmAmber,
                        activeTrackColor = DesignTokens.Colors.AccentFilmAmber
                    )
                )
            }

            // Quick actions with labels for clearer affordance
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                QuickActionButton(Icons.Default.Download, "Export", DesignTokens.Colors.TextPrimary) {
                    viewModel.exportPhotoToGallery(photo.id)
                }
                QuickActionButton(Icons.Default.Share, "Share", DesignTokens.Colors.TextPrimary) {
                    val uri = viewModel.getShareUri(photo)
                    if (uri != null) {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = photo.mimeType
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        context.startActivity(Intent.createChooser(intent, "Share Photo"))
                    }
                }
                QuickActionButton(Icons.Default.FolderCopy, "Album", DesignTokens.Colors.TextPrimary) {
                    showAlbumDialog = true
                }
                QuickActionButton(Icons.Default.Delete, "Delete", DesignTokens.Colors.StatusDanger) {
                    showDeleteDialog = true
                }
            }

            // Non-Destructive Re-Edit Deck: film stock picker + grouped tools
            DarkroomCard(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                title = "NON-DESTRUCTIVE RE-EDIT",
                verticalSpacing = 12.dp
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                        .background(DesignTokens.Colors.BgSurfaceElevated)
                        .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Md))
                        .clickable { showFilmPickerSheet = true }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                        Text(
                            text = "FILM STOCK",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 9.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = selectedProfile?.let { "${it.code} · ${it.name}" } ?: editingRecipe.filmProfileId,
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Text(
                        text = "Change",
                        color = DesignTokens.Colors.AccentFilmAmber,
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    EditSection.entries.forEach { section ->
                        AwwcamChip(
                            label = section.label,
                            selected = editSection == section,
                            onClick = { editSection = section },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(DesignTokens.Radius.Md)
                        )
                    }
                }

                when (editSection) {
                    EditSection.FILM -> {
                        EditorSlider(
                            label = "Film Strength",
                            valueText = "${(editingRecipe.filmStrength * 100).roundToInt()}%",
                            value = editingRecipe.filmStrength,
                            range = 0f..1f
                        ) {
                            editingRecipe = editingRecipe.copy(filmStrength = it)
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Analog Date Stamp", color = DesignTokens.Colors.TextPrimary, fontSize = 13.sp)
                            Switch(
                                checked = editingRecipe.dateStamp?.enabled == true,
                                onCheckedChange = { on ->
                                    editingRecipe = editingRecipe.copy(dateStamp = DateStampRecipe(enabled = on))
                                }
                            )
                        }
                    }

                    EditSection.TONE -> {
                        EditorSlider(
                            label = "Exposure",
                            valueText = "${"%.2f".format(editingRecipe.adjustments.exposure)} EV",
                            value = editingRecipe.adjustments.exposure,
                            range = -2f..2f
                        ) {
                            editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(exposure = it))
                        }
                        EditorSlider(
                            label = "Contrast",
                            valueText = "${editingRecipe.adjustments.contrast.roundToInt()}",
                            value = editingRecipe.adjustments.contrast,
                            range = -50f..50f
                        ) {
                            editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(contrast = it))
                        }
                        EditorSlider(
                            label = "Saturation",
                            valueText = "${editingRecipe.adjustments.saturation.roundToInt()}",
                            value = editingRecipe.adjustments.saturation,
                            range = -100f..100f
                        ) {
                            editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(saturation = it))
                        }
                    }

                    EditSection.TEXTURE -> {
                        EditorSlider(
                            label = "Grain",
                            valueText = "${editingRecipe.adjustments.grain.roundToInt()}%",
                            value = editingRecipe.adjustments.grain,
                            range = 0f..200f
                        ) {
                            editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(grain = it))
                        }
                        EditorSlider(
                            label = "Vignette",
                            valueText = "${editingRecipe.adjustments.vignette.roundToInt()}%",
                            value = editingRecipe.adjustments.vignette,
                            range = 0f..200f
                        ) {
                            editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(vignette = it))
                        }
                    }
                }

                Button(
                    onClick = { viewModel.reprocessPhoto(photo.id, editingRecipe) },
                    enabled = !isCapturing && hasOriginalCopy,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentShutter)
                ) {
                    Text(if (isCapturing) "Rendering…" else "Apply Non-Destructive Edit")
                }
                if (!hasOriginalCopy) {
                    Text(
                        text = "This photo has no preserved original copy, so it cannot be re-edited without stacking the film look. Enable “Preserve Original Unedited Copy” before future captures.",
                        color = DesignTokens.Colors.StatusWarning,
                        fontSize = 11.sp
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }

    if (showFilmPickerSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showFilmPickerSheet = false },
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
                Text(
                    text = "Choose Film Stock",
                    color = DesignTokens.Colors.TextPrimary,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold
                )
                Text(
                    text = "Re-renders from the preserved original, so your look stays clean.",
                    color = DesignTokens.Colors.TextMuted,
                    fontSize = 12.sp
                )
                profiles.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        pair.forEach { prof ->
                            val selected = editingRecipe.filmProfileId == prof.id
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(DesignTokens.Radius.Md))
                                    .background(
                                        if (selected) DesignTokens.Colors.BgSurfaceOverlay
                                        else DesignTokens.Colors.BgSurfaceElevated
                                    )
                                    .border(
                                        width = if (selected) 1.5.dp else 1.dp,
                                        color = if (selected) DesignTokens.Colors.AccentFilmAmber
                                        else DesignTokens.Colors.BorderSubtle,
                                        shape = RoundedCornerShape(DesignTokens.Radius.Md)
                                    )
                                    .clickable {
                                        editingRecipe = editingRecipe.copy(filmProfileId = prof.id)
                                        showFilmPickerSheet = false
                                    }
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = prof.code,
                                    color = if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextMuted,
                                    fontSize = 9.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = prof.name,
                                    color = DesignTokens.Colors.TextPrimary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = prof.format,
                                    color = DesignTokens.Colors.TextMuted,
                                    fontSize = 9.sp,
                                    fontFamily = FontFamily.Monospace,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        if (pair.size == 1) {
                            Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }
    }

    if (showExifSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showExifSheet = false },
            sheetState = sheetState,
            containerColor = DesignTokens.Colors.BgSurfaceElevated
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text("EXIF & Storage Inspector", color = DesignTokens.Colors.TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                ExifRow("Device", "${exif.make ?: ""} ${exif.model ?: ""}".trim().ifEmpty { "Android" })
                ExifRow("Lens", exif.lensModel ?: "Main")
                ExifRow("Focal / Aperture", "${exif.focalLengthMm ?: "-"}mm • f/${exif.apertureFNumber ?: "-"}")
                ExifRow("Shutter / ISO", "${exif.shutterSpeedDisplay ?: "-"} • ISO ${exif.iso ?: "-"}")
                ExifRow("White Balance", exif.whiteBalanceMode ?: "AUTO")
                ExifRow("GPS Privacy", if (exif.hasGpsData == true) "Local GPS embedded" else "GPS stripped / omitted")
                ExifRow("Original Preserved", if (photo.originalPath != null) "Yes (${photo.originalFileSizeBytes / 1024} KB)" else "No")
                ExifRow("RAW DNG", if (photo.dngPath != null) "Yes" else "None")
                ExifRow("SHA-256", photo.checksumSha256?.take(20)?.plus("…") ?: "-")
                Spacer(Modifier.height(16.dp))
            }
        }
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = DesignTokens.Colors.BgSurfaceElevated,
            title = { Text("Delete Photo?", color = DesignTokens.Colors.TextPrimary) },
            text = { Text("Deletes local processed/original files and queues cloud delete if synced.", color = DesignTokens.Colors.TextSecondary) },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.deletePhoto(photo)
                        showDeleteDialog = false
                        onBack()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.StatusDanger)
                ) { Text("Delete") }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) { Text("Cancel") }
            }
        )
    }

    if (showAlbumDialog) {
        AlertDialog(
            onDismissRequest = { showAlbumDialog = false },
            containerColor = DesignTokens.Colors.BgSurfaceElevated,
            title = { Text("Add to Album", color = DesignTokens.Colors.TextPrimary) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (albums.isEmpty()) {
                        Text("No albums yet. Create one in Gallery.", color = DesignTokens.Colors.TextMuted)
                    } else {
                        albums.forEach { album ->
                            Text(
                                text = album.name,
                                color = DesignTokens.Colors.TextPrimary,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                                    .background(DesignTokens.Colors.BgSurface)
                                    .clickable {
                                        viewModel.addPhotoToAlbum(album.id, photo.id)
                                        showAlbumDialog = false
                                    }
                                    .padding(10.dp)
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showAlbumDialog = false }) { Text("Close") }
            }
        )
    }
}

@Composable
private fun RowScope.QuickActionButton(
    icon: ImageVector,
    label: String,
    tint: Color,
    onClick: () -> Unit
) {
    val labelColor = if (tint == DesignTokens.Colors.StatusDanger) tint else DesignTokens.Colors.TextSecondary
    Column(
        modifier = Modifier
            .weight(1f)
            .defaultMinSize(minHeight = 56.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .clickable(onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = tint,
            modifier = Modifier.size(22.dp)
        )
        Text(
            text = label,
            color = labelColor,
            fontSize = 10.sp,
            fontFamily = FontFamily.Monospace
        )
    }
}

@Composable
private fun EditorSlider(
    label: String,
    valueText: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    onChange: (Float) -> Unit
) {
    Column {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, color = DesignTokens.Colors.TextSecondary, fontSize = 12.sp)
            Text(valueText, color = DesignTokens.Colors.TextPrimary, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
        }
        Slider(
            value = value,
            onValueChange = onChange,
            valueRange = range,
            colors = SliderDefaults.colors(
                thumbColor = DesignTokens.Colors.AccentFilmAmber,
                activeTrackColor = DesignTokens.Colors.AccentFilmAmber,
                inactiveTrackColor = DesignTokens.Colors.BorderSubtle
            )
        )
    }
}

@Composable
private fun ExifRow(label: String, value: String) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = DesignTokens.Colors.TextMuted, fontSize = 12.sp)
        Text(value, color = DesignTokens.Colors.TextPrimary, fontSize = 12.sp, fontFamily = FontFamily.Monospace)
    }
}
