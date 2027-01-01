package app.awwcam.nativecamera.ui.gallery

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.R
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.AwwcamSheet
import app.awwcam.nativecamera.ui.components.AwwcamTopBar
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.PhotoPicture
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.SectionTitle
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.theme.DesignTokens
import app.awwcam.nativecamera.ui.theme.titleStyle

/** Every photo taken with Awwcam, with faves, looks and albums one tap away. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GalleryScreen(
    viewModel: MainViewModel,
    onBack: () -> Unit,
    onOpenPhoto: (String) -> Unit
) {
    val photos by viewModel.photos.collectAsState()
    val albums by viewModel.albums.collectAsState()
    val crossRefs by viewModel.albumCrossRefs.collectAsState()
    val looks by viewModel.filmProfiles.collectAsState()

    // Kept while a photo is open, so coming back shows the same selection.
    var favesOnly by rememberSaveable { mutableStateOf(false) }
    var albumId by rememberSaveable { mutableStateOf<String?>(null) }
    var lookId by rememberSaveable { mutableStateOf<String?>(null) }
    var query by rememberSaveable { mutableStateOf("") }
    var searching by rememberSaveable { mutableStateOf(false) }
    var oldestFirst by rememberSaveable { mutableStateOf(false) }
    var showAlbumDialog by remember { mutableStateOf(false) }
    var showFilterSheet by remember { mutableStateOf(false) }

    val lookNames = remember(looks) { looks.associate { it.id to it.displayName } }
    val shown = remember(photos, favesOnly, albumId, lookId, query, oldestFirst, crossRefs, lookNames) {
        val inAlbum = albumId?.let { id -> crossRefs.filter { it.albumId == id }.map { it.photoId }.toSet() }
        val matches = photos.filter { photo ->
            (!favesOnly || photo.isFavorite) &&
                (inAlbum == null || photo.id in inAlbum) &&
                (lookId == null || photo.filmProfileId == lookId) &&
                (query.isBlank() ||
                    lookNames[photo.filmProfileId].orEmpty().contains(query.trim(), ignoreCase = true) ||
                    photo.filmProfileId.contains(query.trim(), ignoreCase = true) ||
                    photo.exifJson.contains(query.trim(), ignoreCase = true))
        }
        if (oldestFirst) matches.sortedBy { it.captureTimestamp } else matches.sortedByDescending { it.captureTimestamp }
    }
    val isFiltered = favesOnly || albumId != null || lookId != null || query.isNotBlank()

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            AwwcamTopBar(title = "Your photos", onBack = onBack) {
                GlassIconButton(
                    Icons.Rounded.Search,
                    "Search",
                    {
                        searching = !searching
                        if (!searching) query = ""
                    },
                    tint = activeTint(searching)
                )
                GlassIconButton(
                    Icons.Rounded.Tune,
                    "Sort and filter",
                    { showFilterSheet = true },
                    tint = activeTint(lookId != null || oldestFirst)
                )
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(top = padding.calculateTopPadding())) {
            AnimatedVisibility(visible = searching) {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Look, lens, date…") },
                    leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                    trailingIcon = {
                        if (query.isNotEmpty()) GlassIconButton(Icons.Rounded.Close, "Clear search", { query = "" })
                    },
                    singleLine = true,
                    shape = CircleShape,
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp)
                )
            }

            if (photos.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    AwwcamChip("All ${photos.size}", selected = !isFiltered, onClick = {
                        favesOnly = false
                        albumId = null
                        lookId = null
                        query = ""
                    })
                    AwwcamChip("Faves", selected = favesOnly, onClick = {
                        favesOnly = !favesOnly
                        albumId = null
                    })
                    AwwcamChip(
                        lookId?.let { lookNames[it] } ?: "Looks",
                        selected = lookId != null,
                        onClick = { showFilterSheet = true }
                    )
                    albums.forEach { album ->
                        AwwcamChip(album.name, selected = albumId == album.id, onClick = {
                            albumId = if (albumId == album.id) null else album.id
                            favesOnly = false
                        })
                    }
                    AwwcamChip("+ Album", selected = false, onClick = { showAlbumDialog = true })
                }
            }

            when {
                photos.isEmpty() -> EmptyGallery(onBack)
                shown.isEmpty() -> Text(
                    if (favesOnly) "No faves yet. Open a photo and tap the heart." else "No photos here.",
                    color = DesignTokens.Colors.TextSecondary,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(40.dp)
                )
                else -> LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = 108.dp),
                    contentPadding = PaddingValues(
                        start = 10.dp,
                        end = 10.dp,
                        top = 6.dp,
                        bottom = 16.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
                    ),
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    items(shown, key = { it.id }) { photo ->
                        PhotoTile(photo, lookNames[photo.filmProfileId], onClick = { onOpenPhoto(photo.id) })
                    }
                }
            }
        }
    }

    if (showFilterSheet) {
        val usedLooks = remember(looks, photos) {
            val used = photos.mapTo(mutableSetOf()) { it.filmProfileId }
            looks.filter { it.id in used }
        }
        AwwcamSheet(
            title = "Sort and filter",
            onDismiss = { showFilterSheet = false },
            action = {
                TextButton(onClick = {
                    lookId = null
                    oldestFirst = false
                    favesOnly = false
                    albumId = null
                }) { Text("Reset", color = DesignTokens.Colors.AccentBlush) }
            }
        ) {
            SectionTitle("Order")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                AwwcamChip("Newest first", selected = !oldestFirst, onClick = { oldestFirst = false })
                AwwcamChip("Oldest first", selected = oldestFirst, onClick = { oldestFirst = true })
            }
            SectionTitle("Look or camera")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                AwwcamChip("All", selected = lookId == null, onClick = { lookId = null })
                usedLooks.forEach { look ->
                    AwwcamChip(look.displayName, selected = lookId == look.id, onClick = {
                        lookId = if (lookId == look.id) null else look.id
                    })
                }
            }
        }
    }

    if (showAlbumDialog) {
        NewAlbumDialog(
            onCreate = { name ->
                viewModel.createAlbum(name)
                showAlbumDialog = false
            },
            onDismiss = { showAlbumDialog = false }
        )
    }
}

@Composable
private fun PhotoTile(photo: PhotoEntity, lookName: String?, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .aspectRatio(1f)
            .clip(RoundedCornerShape(12.dp))
            .background(DesignTokens.Colors.BgSurfaceElevated)
            .clickable(onClick = onClick)
    ) {
        PhotoPicture(
            photo,
            thumbnail = true,
            Modifier.fillMaxSize(),
            contentDescription = "Photo" + (lookName?.let { ", $it" } ?: "")
        )
        if (photo.dngPath != null) {
            Text(
                "RAW",
                color = Color.White,
                style = MaterialTheme.typography.labelSmall.copy(fontSize = 9.sp),
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(6.dp)
                    .clip(CircleShape)
                    .background(Color.Black.copy(alpha = 0.55f))
                    .padding(horizontal = 7.dp, vertical = 2.dp)
            )
        }
        Row(
            modifier = Modifier.align(Alignment.TopEnd).padding(6.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (photo.syncStatus == SyncStatus.FAILED || photo.syncStatus == SyncStatus.CONFLICT) {
                Icon(
                    Icons.Rounded.CloudOff,
                    contentDescription = "Backup problem",
                    tint = DesignTokens.Colors.StatusWarning,
                    modifier = Modifier.clip(CircleShape).background(Color.Black.copy(alpha = 0.55f)).padding(3.dp).size(13.dp)
                )
            }
            if (photo.isFavorite) {
                Icon(
                    Icons.Rounded.Favorite,
                    contentDescription = "Fave",
                    tint = Color.White,
                    modifier = Modifier.size(17.dp)
                )
            }
        }
    }
}

@Composable
private fun EmptyGallery(onOpenCamera: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().padding(horizontal = 32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Image(
            painterResource(R.drawable.ic_launcher_foreground),
            contentDescription = null,
            modifier = Modifier.size(170.dp)
        )
        Text("Nothing here yet", color = DesignTokens.Colors.TextPrimary, style = titleStyle(20.sp))
        Text(
            "Your photos land here, and in your phone's gallery.",
            color = DesignTokens.Colors.TextSecondary,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 8.dp, bottom = 22.dp)
        )
        PrimaryButton("Take the first one", onOpenCamera)
    }
}

@Composable
private fun NewAlbumDialog(onCreate: (String) -> Unit, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = DesignTokens.Colors.BgSurfaceElevated,
        title = { Text("New album", style = MaterialTheme.typography.titleLarge) },
        text = {
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Name") }, singleLine = true)
        },
        confirmButton = { PrimaryButton("Create", { onCreate(name) }, enabled = name.isNotBlank()) },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel", color = DesignTokens.Colors.TextSecondary) }
        }
    )
}

private fun activeTint(active: Boolean) =
    if (active) DesignTokens.Colors.AccentButter else DesignTokens.Colors.TextPrimary
