package app.awwcam.nativecamera.ui.gallery

import android.content.Intent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.imaging.DateStampRecipe
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter
import java.io.File
import kotlin.math.roundToInt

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
        LaunchedEffectOnMissing(onBack)
        return
    }

    // Re-editing must always start from the preserved unedited original;
    // without it the processed JPEG would get the film look stacked again.
    val hasOriginalCopy = remember(photo.originalPath) {
        photo.originalPath?.let { File(it).exists() } == true
    }

    val initialRecipe = remember(photo.editRecipeJson) { EditRecipeSerializer.decode(photo.editRecipeJson) }
    val exif = remember(photo.exifJson) { EditRecipeSerializer.decodeExif(photo.exifJson) }

    var editingRecipe by remember(photo.editRecipeJson) { mutableStateOf(initialRecipe) }
    var showBeforeAfter by remember { mutableStateOf(false) }
    var splitFraction by remember { mutableFloatStateOf(0.5f) }
    var showExifSheet by remember { mutableStateOf(false) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var showAlbumDialog by remember { mutableStateOf(false) }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = profiles.firstOrNull { it.id == editingRecipe.filmProfileId }?.name ?: "Photo",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold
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
                    if (photo.originalPath != null && File(photo.originalPath).exists()) {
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
            // Image stage + Before/After Split Comparison
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(360.dp)
                    .background(DesignTokens.Colors.BgSurface)
            ) {
                Image(
                    painter = rememberAsyncImagePainter(File(photo.processedPath)),
                    contentDescription = "Processed Photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )

                if (showBeforeAfter && photo.originalPath != null && File(photo.originalPath).exists()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(splitFraction.coerceIn(0.05f, 0.95f))
                            .fillMaxHeight()
                            .clipToBounds()
                    ) {
                        Image(
                            painter = rememberAsyncImagePainter(File(photo.originalPath)),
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

            if (showBeforeAfter) {
                Slider(
                    value = splitFraction,
                    onValueChange = { splitFraction = it },
                    valueRange = 0.05f..0.95f,
                    modifier = Modifier.padding(horizontal = 16.dp),
                    colors = SliderDefaults.colors(thumbColor = DesignTokens.Colors.AccentFilmAmber)
                )
            }

            // Quick Actions Row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                IconButton(onClick = { viewModel.exportPhotoToGallery(photo.id) }) {
                    Icon(Icons.Default.Download, contentDescription = "Export to MediaStore", tint = DesignTokens.Colors.TextPrimary)
                }
                IconButton(onClick = {
                    val uri = viewModel.getShareUri(photo)
                    if (uri != null) {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = photo.mimeType
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        context.startActivity(Intent.createChooser(intent, "Share Photo"))
                    }
                }) {
                    Icon(Icons.Default.Share, contentDescription = "Share", tint = DesignTokens.Colors.TextPrimary)
                }
                IconButton(onClick = { showAlbumDialog = true }) {
                    Icon(Icons.Default.FolderCopy, contentDescription = "Add to Album", tint = DesignTokens.Colors.TextPrimary)
                }
                IconButton(onClick = { showDeleteDialog = true }) {
                    Icon(Icons.Default.Delete, contentDescription = "Delete", tint = DesignTokens.Colors.StatusDanger)
                }
            }

            // Non-Destructive Re-Edit Deck
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp)
                    .clip(RoundedCornerShape(DesignTokens.Radius.Lg))
                    .background(DesignTokens.Colors.BgSurface)
                    .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Lg))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    "NON-DESTRUCTIVE FILM RE-EDIT",
                    color = DesignTokens.Colors.AccentFilmAmber,
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    profiles.forEach { prof ->
                        val active = editingRecipe.filmProfileId == prof.id
                        Text(
                            text = "${prof.code} ${prof.name}",
                            color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier
                                .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                                .background(if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BgSurfaceElevated)
                                .clickable { editingRecipe = editingRecipe.copy(filmProfileId = prof.id) }
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                        )
                    }
                }

                EditorSlider("Film Strength", "${(editingRecipe.filmStrength * 100).roundToInt()}%", editingRecipe.filmStrength, 0f..1f) {
                    editingRecipe = editingRecipe.copy(filmStrength = it)
                }
                EditorSlider("Exposure", "${"%.2f".format(editingRecipe.adjustments.exposure)} EV", editingRecipe.adjustments.exposure, -2f..2f) {
                    editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(exposure = it))
                }
                EditorSlider("Contrast", "${editingRecipe.adjustments.contrast.roundToInt()}", editingRecipe.adjustments.contrast, -50f..50f) {
                    editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(contrast = it))
                }
                EditorSlider("Saturation", "${editingRecipe.adjustments.saturation.roundToInt()}", editingRecipe.adjustments.saturation, -100f..100f) {
                    editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(saturation = it))
                }
                EditorSlider("Grain", "${editingRecipe.adjustments.grain.roundToInt()}%", editingRecipe.adjustments.grain, 0f..200f) {
                    editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(grain = it))
                }
                EditorSlider("Vignette", "${editingRecipe.adjustments.vignette.roundToInt()}%", editingRecipe.adjustments.vignette, 0f..200f) {
                    editingRecipe = editingRecipe.copy(adjustments = editingRecipe.adjustments.copy(vignette = it))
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

                Button(
                    onClick = { viewModel.reprocessPhoto(photo.id, editingRecipe) },
                    enabled = !isCapturing && hasOriginalCopy,
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = DesignTokens.Colors.AccentShutter)
                ) {
                    Text(if (isCapturing) "Rendering…" else "Apply Non-Destructive Edit")
                }
                if (!hasOriginalCopy) {
                    Text(
                        text = "This photo has no preserved original copy, so it cannot be re-edited without stacking the film look. Enable “Preserve Original Unedited Copy” before future captures.",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }
            }
        }
    }

    if (showExifSheet) {
        ModalBottomSheet(
            onDismissRequest = { showExifSheet = false },
            containerColor = DesignTokens.Colors.BgSurfaceElevated
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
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
private fun LaunchedEffectOnMissing(onBack: () -> Unit) {
    androidx.compose.runtime.LaunchedEffect(Unit) { onBack() }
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
                activeTrackColor = DesignTokens.Colors.AccentFilmAmber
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
