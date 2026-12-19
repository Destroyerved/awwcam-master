package app.awwcam.nativecamera.ui.gallery

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CreateNewFolder
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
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
import app.awwcam.nativecamera.ui.components.AwwcamChip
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
    var searchExpanded by remember { mutableStateOf(false) }
    var sortOldestFirst by remember { mutableStateOf(false) }
    var showAlbumDialog by remember { mutableStateOf(false) }
    var showFilterSheet by remember { mutableStateOf(false) }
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

    val selectedFilmName = remember(profiles, selectedFilmId) {
        profiles.firstOrNull { it.id == selectedFilmId }?.name
    }
    val filtersActive = filterFavoritesOnly || selectedAlbumId != null || selectedFilmId != null || searchQuery.isNotBlank()

    Scaffold(
        containerColor = DesignTokens.Colors.BgCanvas,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            "Gallery",
                            color = DesignTokens.Colors.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            "${filteredPhotos.size} photo${if (filteredPhotos.size == 1) "" else "s"}",
                            color = DesignTokens.Colors.TextMuted,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to Camera", tint = DesignTokens.Colors.TextPrimary)
                    }
                },
                actions = {
                    IconButton(onClick = { searchExpanded = !searchExpanded }) {
                        Icon(
                            Icons.Default.Search,
                            contentDescription = "Search",
                            tint = if (searchExpanded || searchQuery.isNotBlank()) DesignTokens.Colors.AccentFilmAmber
                            else DesignTokens.Colors.TextSecondary
                        )
                    }
                    IconButton(onClick = { showFilterSheet = true }) {
                        Icon(
                            Icons.Default.Tune,
                            contentDescription = "Filter and Sort",
                            tint = if (selectedFilmId != null || sortOldestFirst) DesignTokens.Colors.AccentFilmAmber
                            else DesignTokens.Colors.TextSecondary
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
            AnimatedVisibility(visible = searchExpanded) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Search film stock or EXIF…", fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp)) },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(Icons.Default.Close, contentDescription = "Clear search", modifier = Modifier.size(18.dp))
                            }
                        }
                    },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }

            // Single compact filter strip: All / Favorites / Films / Albums
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                FilterPill(
                    label = "All",
                    active = !filterFavoritesOnly && selectedAlbumId == null && selectedFilmId == null
                ) {
                    filterFavoritesOnly = false
                    selectedAlbumId = null
                    selectedFilmId = null
                }
                FilterPill("Favorites", filterFavoritesOnly) {
                    filterFavoritesOnly = !filterFavoritesOnly
                    selectedAlbumId = null
                }
                FilterPill(
                    label = selectedFilmName?.let { "Film: $it" } ?: "Films",
                    active = selectedFilmId != null
                ) {
                    showFilterSheet = true
                }
                albums.forEach { album ->
                    FilterPill(album.name, selectedAlbumId == album.id) {
                        selectedAlbumId = if (selectedAlbumId == album.id) null else album.id
                        filterFavoritesOnly = false
                    }
                }
            }

            if (filteredPhotos.isEmpty()) {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (filtersActive) "No photos match these filters." else "No photos yet. Tap the shutter in Camera to shoot!",
                        color = DesignTokens.Colors.TextMuted,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(24.dp)
                    )
                }
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(3),
                    modifier = Modifier.navigationBarsPadding(),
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
                            // Thumbnails are written before the photo row is persisted;
                            // avoid a main-thread File.exists() stat on every grid cell.
                            val imgFile = remember(photo.thumbnailPath) { File(photo.thumbnailPath) }
                            Image(
                                painter = rememberAsyncImagePainter(imgFile),
                                contentDescription = photo.filmProfileId,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize()
                            )

                            if (photo.dngPath != null) {
                                Text(
                                    text = "RAW",
                                    color = DesignTokens.Colors.AccentFilmAmber,
                                    fontSize = 8.sp,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .align(Alignment.BottomStart)
                                        .padding(4.dp)
                                        .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.78f), RoundedCornerShape(2.dp))
                                        .padding(horizontal = 4.dp, vertical = 2.dp)
                                )
                            }

                            Row(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(5.dp),
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                if (photo.syncStatus == SyncStatus.FAILED || photo.syncStatus == SyncStatus.CONFLICT) {
                                    Icon(
                                        imageVector = Icons.Default.CloudOff,
                                        contentDescription = "Sync issue",
                                        tint = if (photo.syncStatus == SyncStatus.CONFLICT) DesignTokens.Colors.StatusWarning
                                        else DesignTokens.Colors.StatusDanger,
                                        modifier = Modifier
                                            .size(18.dp)
                                            .background(DesignTokens.Colors.BgCanvas.copy(alpha = 0.65f), RoundedCornerShape(50))
                                            .padding(3.dp)
                                    )
                                }
                                if (photo.isFavorite) {
                                    Icon(
                                        imageVector = Icons.Default.Favorite,
                                        contentDescription = "Favorite",
                                        tint = DesignTokens.Colors.AccentShutter,
                                        modifier = Modifier.size(14.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showFilterSheet) {
        val usedProfiles = remember(profiles, photos) {
            profiles.filter { prof -> photos.any { it.filmProfileId == prof.id } }
        }
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showFilterSheet = false },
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
                    Text("Filter & Sort", color = DesignTokens.Colors.TextPrimary, fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
                    TextButton(onClick = {
                        selectedFilmId = null
                        sortOldestFirst = false
                        filterFavoritesOnly = false
                        selectedAlbumId = null
                    }) {
                        Text("Reset", color = DesignTokens.Colors.AccentFilmAmber, fontSize = 12.sp)
                    }
                }

                Text("SORT ORDER", color = DesignTokens.Colors.AccentFilmAmber, fontSize = 10.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterPill("Newest first", !sortOldestFirst) { sortOldestFirst = false }
                    FilterPill("Oldest first", sortOldestFirst) { sortOldestFirst = true }
                }

                Text("FILM STOCK", color = DesignTokens.Colors.AccentFilmAmber, fontSize = 10.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                SelectableSheetRow("All Films", selected = selectedFilmId == null) {
                    selectedFilmId = null
                }
                usedProfiles.forEach { prof ->
                    SelectableSheetRow("${prof.code} · ${prof.name}", selected = selectedFilmId == prof.id) {
                        selectedFilmId = if (selectedFilmId == prof.id) null else prof.id
                    }
                }
                if (usedProfiles.isEmpty()) {
                    Text("Shoot with a film stock to filter by it here.", color = DesignTokens.Colors.TextMuted, fontSize = 12.sp)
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
                    if (newAlbumName.isNotBlank()) {
                        viewModel.createAlbum(newAlbumName)
                        newAlbumName = ""
                        showAlbumDialog = false
                    }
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
private fun SelectableSheetRow(label: String, selected: Boolean, onClick: () -> Unit) {
    Text(
        text = label,
        color = if (selected) DesignTokens.Colors.BgCanvas else DesignTokens.Colors.TextPrimary,
        fontSize = 13.sp,
        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = DesignTokens.Spacing.MinTouchTargetDp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .background(if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BgSurfaceElevated)
            .border(
                1.dp,
                if (selected) DesignTokens.Colors.AccentFilmAmber else DesignTokens.Colors.BorderSubtle,
                RoundedCornerShape(DesignTokens.Radius.Md)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 11.dp)
    )
}

@Composable
private fun FilterPill(label: String, active: Boolean, onClick: () -> Unit) {
    AwwcamChip(
        label = label,
        selected = active,
        onClick = onClick,
        fontFamily = FontFamily.SansSerif
    )
}
