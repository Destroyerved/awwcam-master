package app.awwcam.nativecamera.ui.gallery

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.theme.DesignTokens
import coil.compose.rememberAsyncImagePainter
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GalleryScreen(
    viewModel: MainViewModel,
    onBack: () -> Unit,
    onOpenPhoto: (String) -> Unit
) {
    val photos by viewModel.photos.collectAsState()
    val albums by viewModel.albums.collectAsState()
    val crossRefs by viewModel.albumCrossRefs.collectAsState()
    val profiles by viewModel.filmProfiles.collectAsState()

    var filterFavoritesOnly by remember { mutableStateOf(false) }
    var selectedAlbumId by remember { mutableStateOf<String?>(null) }
    var selectedFilmId by remember { mutableStateOf<String?>(null) }
    var searchQuery by remember { mutableStateOf("") }
    var sortOldestFirst by remember { mutableStateOf(false) }
    var showAlbumDialog by remember { mutableStateOf(false) }
    var newAlbumName by remember { mutableStateOf("") }

    val filteredPhotos = remember(
        photos, filterFavoritesOnly, selectedAlbumId, selectedFilmId, searchQuery, sortOldestFirst, crossRefs
    ) {
        val albumPhotoIds = selectedAlbumId?.let { aid ->
            crossRefs.filter { it.albumId == aid }.map { it.photoId }.toSet()
        }
        val base = photos.filter { p ->
            (!filterFavoritesOnly || p.isFavorite) &&
                (albumPhotoIds == null || albumPhotoIds.contains(p.id)) &&
                (selectedFilmId == null || p.filmProfileId == selectedFilmId) &&
                (searchQuery.isBlank() || p.filmProfileId.contains(searchQuery, ignoreCase = true) ||
                    p.exifJson.contains(searchQuery, ignoreCase = true))
        }
        if (sortOldestFirst) base.sortedBy { it.captureTimestamp } else base.sortedByDescending { it.captureTimestamp }
    }

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        "Gallery (${filteredPhotos.size})",
                        color = DesignTokens.Colors.TextPrimary,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to Camera", tint = DesignTokens.Colors.TextPrimary)
                    }
                },
                actions = {
                    IconButton(onClick = { sortOldestFirst = !sortOldestFirst }) {
                        Icon(
                            Icons.Default.SwapVert,
                            contentDescription = "Sort Order",
                            tint = if (sortOldestFirst) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.TextSecondary
                        )
                    }
                    IconButton(onClick = { showAlbumDialog = true }) {
                        Icon(Icons.Default.CreateNewFolder, contentDescription = "New Album", tint = DesignTokens.Colors.TextPrimary)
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
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search by film stock, lens, or EXIF…", fontSize = 12.sp) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp)
            )

            // Albums + Favorites chips
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterPill("All", !filterFavoritesOnly && selectedAlbumId == null) {
                    filterFavoritesOnly = false
                    selectedAlbumId = null
                }
                FilterPill("Favorites", filterFavoritesOnly) {
                    filterFavoritesOnly = !filterFavoritesOnly
                    selectedAlbumId = null
                }
                albums.forEach { album ->
                    FilterPill(album.name, selectedAlbumId == album.id) {
                        selectedAlbumId = if (selectedAlbumId == album.id) null else album.id
                        filterFavoritesOnly = false
                    }
                }
            }

            // Film profile filter strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                FilterPill("All Films", selectedFilmId == null) { selectedFilmId = null }
                profiles.filter { prof -> photos.any { it.filmProfileId == prof.id } }.forEach { prof ->
                    FilterPill(prof.name, selectedFilmId == prof.id) {
                        selectedFilmId = if (selectedFilmId == prof.id) null else prof.id
                    }
                }
            }

            if (filteredPhotos.isEmpty()) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        "No photos match yet. Tap shutter in Camera to shoot!",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 13.sp
                    )
                }
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(3),
                    contentPadding = PaddingValues(8.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    items(filteredPhotos, key = { it.id }) { photo ->
                        Box(
                            modifier = Modifier
                                .aspectRatio(1f)
                                .clip(RoundedCornerShape(DesignTokens.Radius.Sm))
                                .background(DesignTokens.Colors.BgSurfaceElevated)
                                .clickable { onOpenPhoto(photo.id) }
                        ) {
                            val imgFile = File(photo.thumbnailPath).takeIf { it.exists() } ?: File(photo.processedPath)
                            Image(
                                painter = rememberAsyncImagePainter(imgFile),
                                contentDescription = photo.filmProfileId,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )

                            // Film + DNG badges
                            Row(
                                modifier = Modifier
                                    .align(Alignment.BottomStart)
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = photo.filmProfileId.uppercase(),
                                    color = DesignTokens.Colors.TextPrimary,
                                    fontSize = 8.sp,
                                    fontFamily = FontFamily.Monospace,
                                    modifier = Modifier
                                        .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f), RoundedCornerShape(2.dp))
                                        .padding(horizontal = 4.dp, vertical = 1.dp)
                                )
                                if (photo.dngPath != null) {
                                    Text(
                                        text = "RAW",
                                        color = DesignTokens.Colors.AccentFilmAmber,
                                        fontSize = 8.sp,
                                        fontFamily = FontFamily.Monospace,
                                        modifier = Modifier
                                            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.72f), RoundedCornerShape(2.dp))
                                            .padding(horizontal = 3.dp, vertical = 1.dp)
                                    )
                                }
                            }

                            // Favorite + Sync indicator
                            Row(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(4.dp),
                                horizontalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                if (photo.isFavorite) {
                                    Icon(
                                        imageVector = Icons.Default.Favorite,
                                        contentDescription = "Favorite",
                                        tint = DesignTokens.Colors.AccentShutter,
                                        modifier = Modifier.size(13.dp)
                                    )
                                }
                                Icon(
                                    imageVector = if (photo.syncStatus == SyncStatus.SYNCED) Icons.Default.CloudDone else Icons.Default.CloudOff,
                                    contentDescription = photo.syncStatus,
                                    tint = when (photo.syncStatus) {
                                        SyncStatus.SYNCED -> DesignTokens.Colors.StatusSuccess
                                        SyncStatus.CONFLICT -> DesignTokens.Colors.StatusWarning
                                        SyncStatus.FAILED -> DesignTokens.Colors.StatusDanger
                                        else -> DesignTokens.Colors.TextSecondary.copy(alpha = 0.7f)
                                    },
                                    modifier = Modifier.size(12.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAlbumDialog) {
        AlertDialog(
            onDismissRequest = { showAlbumDialog = false },
            containerColor = DesignTokens.Colors.BgSurfaceElevated,
            title = { Text("Create Album", color = DesignTokens.Colors.TextPrimary) },
            text = {
                OutlinedTextField(
                    value = newAlbumName,
                    onValueChange = { newAlbumName = it },
                    label = { Text("Album Name") },
                    singleLine = true
                )
            },
            confirmButton = {
                Button(onClick = {
                    viewModel.createAlbum(newAlbumName)
                    newAlbumName = ""
                    showAlbumDialog = false
                }) {
                    Text("Create")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAlbumDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun FilterPill(label: String, active: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (active) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextSecondary,
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        modifier = Modifier
            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
            .background(if (active) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BgSurfaceElevated)
            .border(1.dp, DesignTokens.Colors.BorderSubtle, RoundedCornerShape(DesignTokens.Radius.Pill))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 5.dp)
    )
}
