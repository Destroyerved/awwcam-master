package app.awwcam.nativecamera.ui.gallery

import android.content.Context
import android.content.Intent
import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.data.db.AlbumEntity
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.PhotoPicture
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.theme.DesignTokens
import app.awwcam.nativecamera.ui.theme.Gloss
import java.io.File

private enum class PhotoDialog { INFO, ALBUM, DELETE, NO_ORIGINAL }

/** One photo on the whole screen. Swipe for the next one; sharing is a single tap away. */
@Composable
fun PhotoScreen(
    photoId: String,
    viewModel: MainViewModel,
    onBack: () -> Unit,
    onOpenGallery: () -> Unit
) {
    val context = LocalContext.current
    val photos by viewModel.photos.collectAsState()
    val albums by viewModel.albums.collectAsState()
    val looks by viewModel.filmProfiles.collectAsState()

    val firstPage = remember { photos.indexOfFirst { it.id == photoId } }
    if (photos.isEmpty() || firstPage < 0) {
        LaunchedEffect(Unit) { onBack() }
        return
    }
    val pager = rememberPagerState(initialPage = firstPage) { photos.size }
    val photo = photos[pager.currentPage.coerceIn(photos.indices)]

    var editing by remember { mutableStateOf(false) }
    var dialog by remember { mutableStateOf<PhotoDialog?>(null) }

    if (editing) {
        PhotoEditor(photo = photo, viewModel = viewModel, onClose = { editing = false })
        return
    }

    val recipe = remember(photo.editRecipeJson) { EditRecipeSerializer.decode(photo.editRecipeJson) }
    val lookName = if (recipe.filmStrength > 0f) {
        looks.firstOrNull { it.id == photo.filmProfileId }?.displayName ?: "Photo"
    } else {
        "No look"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(DesignTokens.Colors.BgCanvas)
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().height(60.dp).padding(horizontal = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            GlassIconButton(Icons.AutoMirrored.Rounded.ArrowBack, "Back", onBack)
            Column(Modifier.weight(1f).padding(horizontal = 6.dp)) {
                Text(
                    lookName,
                    color = DesignTokens.Colors.TextPrimary,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    takenAt(context, photo.captureTimestamp),
                    color = DesignTokens.Colors.TextMuted,
                    style = MaterialTheme.typography.bodySmall,
                    maxLines = 1
                )
            }
            GlassIconButton(Icons.Rounded.GridView, "All photos", onOpenGallery)
            MoreMenu(onAlbum = { dialog = PhotoDialog.ALBUM }, onInfo = { dialog = PhotoDialog.INFO })
        }

        HorizontalPager(
            state = pager,
            key = { photos.getOrNull(it)?.id ?: it },
            pageSpacing = 16.dp,
            modifier = Modifier.weight(1f).fillMaxWidth()
        ) { page ->
            photos.getOrNull(page)?.let { shown ->
                Box(Modifier.fillMaxSize().padding(horizontal = 10.dp), Alignment.Center) {
                    // The small picture is there at once and covers the time the large one needs.
                    PhotoPicture(shown, thumbnail = true, Modifier.fillMaxSize(), ContentScale.Fit)
                    PhotoPicture(
                        shown,
                        thumbnail = false,
                        Modifier.fillMaxSize(),
                        ContentScale.Fit,
                        contentDescription = "Photo ${page + 1} of ${photos.size}"
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val slot = Modifier.weight(1f)
            PhotoAction(
                icon = if (photo.isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                label = "Fave",
                tint = if (photo.isFavorite) DesignTokens.Colors.AccentPink else DesignTokens.Colors.TextPrimary,
                modifier = slot
            ) { viewModel.togglePhotoFavorite(photo) }
            PhotoAction(Icons.Rounded.AutoAwesome, "Edit", slot) {
                // Editing starts from the untouched photo, or looks would pile up on each other.
                val hasOriginal = photo.originalPath?.let { File(it).exists() } == true
                if (hasOriginal) editing = true else dialog = PhotoDialog.NO_ORIGINAL
            }
            ShareButton(slot) { share(context, viewModel, photo) }
            PhotoAction(Icons.Rounded.Download, "Save copy", slot) { viewModel.exportPhotoToGallery(photo.id) }
            PhotoAction(Icons.Rounded.Delete, "Delete", slot) { dialog = PhotoDialog.DELETE }
        }
    }

    when (dialog) {
        PhotoDialog.INFO -> PhotoInfoSheet(photo, lookName, onDismiss = { dialog = null })
        PhotoDialog.ALBUM -> AlbumDialog(
            albums = albums,
            onPick = { album ->
                viewModel.addPhotoToAlbum(album.id, photo.id)
                dialog = null
            },
            onCreate = viewModel::createAlbum,
            onDismiss = { dialog = null }
        )
        PhotoDialog.DELETE -> AwwcamDialog(
            title = "Delete this photo?",
            text = "It is also deleted from your phone's gallery. You can't get it back.",
            confirm = "Delete",
            onConfirm = {
                viewModel.deletePhoto(photo)
                dialog = null
                if (photos.size == 1) onBack()
            },
            onDismiss = { dialog = null }
        )
        PhotoDialog.NO_ORIGINAL -> AwwcamDialog(
            title = "This one can't be edited",
            text = "Awwcam edits the untouched photo, and it wasn't kept for this one. " +
                "Turn on “Keep originals” in Settings to be able to edit your next photos.",
            confirm = "OK",
            onConfirm = { dialog = null },
            onDismiss = { dialog = null },
            dismiss = null
        )
        null -> Unit
    }
}

@Composable
private fun MoreMenu(onAlbum: () -> Unit, onInfo: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        GlassIconButton(Icons.Rounded.MoreVert, "More", { open = true })
        DropdownMenu(open, onDismissRequest = { open = false }, containerColor = DesignTokens.Colors.BgSurfaceElevated) {
            DropdownMenuItem(text = { Text("Add to album") }, onClick = { open = false; onAlbum() })
            DropdownMenuItem(text = { Text("Photo info") }, onClick = { open = false; onInfo() })
        }
    }
}

@Composable
private fun PhotoAction(
    icon: ImageVector,
    label: String,
    modifier: Modifier = Modifier,
    tint: Color = DesignTokens.Colors.TextPrimary,
    onClick: () -> Unit
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(25.dp))
        Text(
            label,
            color = DesignTokens.Colors.TextSecondary,
            style = MaterialTheme.typography.labelSmall,
            maxLines = 1
        )
    }
}

@Composable
private fun ShareButton(modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier, contentAlignment = Alignment.Center) {
        Box(
            modifier = Modifier
                .size(68.dp)
                .clip(CircleShape)
                .background(Gloss)
                .clickable(role = Role.Button, onClickLabel = "Share this photo", onClick = onClick),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Rounded.Share, contentDescription = "Share", tint = Color.White, modifier = Modifier.size(28.dp))
        }
    }
}

@Composable
internal fun AwwcamDialog(
    title: String,
    text: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    dismiss: String? = "Cancel"
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = DesignTokens.Colors.BgSurfaceElevated,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Text(text, color = DesignTokens.Colors.TextSecondary) },
        confirmButton = { PrimaryButton(confirm, onConfirm) },
        dismissButton = {
            if (dismiss != null) {
                TextButton(onClick = onDismiss) { Text(dismiss, color = DesignTokens.Colors.TextSecondary) }
            }
        }
    )
}

@Composable
private fun AlbumDialog(
    albums: List<AlbumEntity>,
    onPick: (AlbumEntity) -> Unit,
    onCreate: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var newName by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = DesignTokens.Colors.BgSurfaceElevated,
        title = { Text("Add to album", style = MaterialTheme.typography.titleLarge) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                albums.forEach { album ->
                    Text(
                        album.name,
                        color = DesignTokens.Colors.TextPrimary,
                        style = MaterialTheme.typography.titleSmall,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                            .background(DesignTokens.Colors.BgSurfaceOverlay)
                            .clickable { onPick(album) }
                            .padding(horizontal = 14.dp, vertical = 14.dp)
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it },
                        label = { Text("New album") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(
                        enabled = newName.isNotBlank(),
                        onClick = {
                            onCreate(newName)
                            newName = ""
                        }
                    ) { Text("Create") }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Close", color = DesignTokens.Colors.TextSecondary) }
        }
    )
}

@Composable
private fun PhotoInfoSheet(photo: PhotoEntity, lookName: String, onDismiss: () -> Unit) {
    val exif = remember(photo.exifJson) { EditRecipeSerializer.decodeExif(photo.exifJson) }
    val context = LocalContext.current
    AwwcamSheet(title = "Photo info", onDismiss = onDismiss) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            InfoRow("Taken", takenAt(context, photo.captureTimestamp))
            InfoRow("Look", lookName)
            InfoRow("Size", "${photo.width} × ${photo.height}, ${sizeText(photo.fileSizeBytes)}")
            InfoRow("Phone", "${exif.make ?: ""} ${exif.model ?: ""}".trim().ifEmpty { "Android" })
            InfoRow("Lens", exif.lensModel ?: "Main")
            InfoRow("Focal length", "${exif.focalLengthMm ?: "–"} mm, f/${exif.apertureFNumber ?: "–"}")
            InfoRow("Exposure", "${exif.shutterSpeedDisplay ?: "–"}, ISO ${exif.iso ?: "–"}")
            InfoRow("White balance", exif.whiteBalanceMode ?: "Auto")
            InfoRow("Location", if (exif.hasGpsData == true) "Saved in the photo" else "Not in the photo")
            InfoRow("Original", if (photo.originalPath != null) "Kept, ${sizeText(photo.originalFileSizeBytes)}" else "Not kept")
            InfoRow("RAW file", if (photo.dngPath != null) "Yes" else "No")
            InfoRow("Backup", backupText(photo.syncStatus))
            InfoRow("SHA-256", photo.checksumSha256?.take(20)?.plus("…") ?: "–")
        }
    }
}

@Composable
private fun InfoRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = DesignTokens.Colors.TextMuted, style = MaterialTheme.typography.bodyMedium)
        Text(
            value,
            color = DesignTokens.Colors.TextPrimary,
            textAlign = TextAlign.End,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.widthIn(max = 240.dp)
        )
    }
}

private fun share(context: Context, viewModel: MainViewModel, photo: PhotoEntity) {
    val uri = viewModel.getShareUri(photo) ?: return
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = photo.mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(intent, null))
}

private fun takenAt(context: Context, timestamp: Long): String = DateUtils.formatDateTime(
    context,
    timestamp,
    DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_MONTH
)

private fun sizeText(bytes: Long): String =
    if (bytes >= 1_000_000) "%.1f MB".format(bytes / 1_000_000f) else "${bytes / 1000} KB"

private fun backupText(status: String): String = when (status) {
    SyncStatus.SYNCED -> "Backed up"
    SyncStatus.UPLOADING -> "Uploading"
    SyncStatus.CONFLICT -> "Changed on another device, too"
    SyncStatus.FAILED -> "Failed, will try again"
    else -> "Only on this phone"
}
