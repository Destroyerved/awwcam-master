package app.awwcam.nativecamera.ui.gallery

import android.graphics.Bitmap
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Compare
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.imaging.AdjustmentValues
import app.awwcam.nativecamera.imaging.DateStampRecipe
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.PrintFrame
import app.awwcam.nativecamera.ui.MainViewModel
import app.awwcam.nativecamera.ui.components.AwwcamChip
import app.awwcam.nativecamera.ui.components.GlassIconButton
import app.awwcam.nativecamera.ui.components.LabelledSlider
import app.awwcam.nativecamera.ui.components.LookPicture
import app.awwcam.nativecamera.ui.components.NO_LOOK_PICTURE
import app.awwcam.nativecamera.ui.components.PhotoPicture
import app.awwcam.nativecamera.ui.components.PrimaryButton
import app.awwcam.nativecamera.ui.components.ProfilePicture
import app.awwcam.nativecamera.ui.components.displayName
import app.awwcam.nativecamera.ui.theme.DesignTokens
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.launch

private enum class EditTab(val label: String) { LOOK("Looks"), CAMERA("Cameras"), LIGHT("Light"), TEXTURE("Texture") }

private const val PREVIEW_SIZE = 1080
private const val TILE_SIZE = 180

/**
 * Changes the look of a photo that was already taken. Every change is drawn at once on a
 * small copy of the untouched original; the photo itself is only written on "Save".
 */
@Composable
internal fun PhotoEditor(photo: PhotoEntity, viewModel: MainViewModel, onClose: () -> Unit) {
    val looks by viewModel.looks.collectAsState()
    val cameras by viewModel.cameras.collectAsState()
    val isBusy by viewModel.isCapturing.collectAsState()
    val scope = rememberCoroutineScope()

    val saved = remember(photo.id) { EditRecipeSerializer.decode(photo.editRecipeJson) }
    var recipe by remember(photo.id) { mutableStateOf(saved) }
    var original by remember(photo.id) { mutableStateOf<Bitmap?>(null) }
    var preview by remember(photo.id) { mutableStateOf<ImageBitmap?>(null) }
    val tiles = remember(photo.id) { mutableStateMapOf<String, ImageBitmap>() }
    var tab by remember {
        mutableStateOf(if (viewModel.cameras.value.any { it.id == saved.filmProfileId }) EditTab.CAMERA else EditTab.LOOK)
    }
    var comparing by remember { mutableStateOf(false) }
    var askDiscard by remember { mutableStateOf(false) }

    LaunchedEffect(photo.id) {
        val source = viewModel.loadOriginal(photo, PREVIEW_SIZE) ?: return@LaunchedEffect
        original = source
        // Skips the steps in between when the finger moves faster than a preview takes.
        // Next to the original, the picture has to have the same size, so the paper comes off.
        snapshotFlow { if (comparing) recipe.copy(frameStyle = PrintFrame.NONE) else recipe }.conflate().collect { wanted ->
            preview = viewModel.previewEdit(source, wanted, photo.captureTimestamp).asImageBitmap()
        }
    }
    // Only the row that is looked at is developed, as there are many.
    val tileRow = when (tab) {
        EditTab.LOOK -> looks
        EditTab.CAMERA -> cameras
        else -> emptyList()
    }
    LaunchedEffect(photo.id, tab) {
        val missing = tileRow.filter { it.id !in tiles }
        if (missing.isEmpty()) return@LaunchedEffect
        val source = viewModel.loadOriginal(photo, TILE_SIZE) ?: return@LaunchedEffect
        tiles[NO_LOOK_PICTURE] = source.asImageBitmap()
        missing.forEach { look ->
            val plain = EditRecipe(filmProfileId = look.id, filmStrength = look.defaultStrength)
            tiles[look.id] = viewModel.previewEdit(source, plain, photo.captureTimestamp).asImageBitmap()
        }
    }

    val leave = { if (recipe != saved) askDiscard = true else onClose() }
    BackHandler(onBack = leave)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(DesignTokens.Colors.BgCanvas)
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().height(60.dp).padding(horizontal = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TextButton(onClick = leave) {
                Text("Cancel", color = DesignTokens.Colors.TextSecondary, style = MaterialTheme.typography.labelLarge)
            }
            GlassIconButton(
                Icons.Rounded.Compare,
                if (comparing) "Hide the original" else "Compare with the original",
                { comparing = !comparing },
                tint = if (comparing) DesignTokens.Colors.AccentButter else DesignTokens.Colors.TextPrimary
            )
            PrimaryButton(
                text = if (isBusy) "Saving…" else "Save",
                enabled = !isBusy && recipe != saved,
                onClick = {
                    scope.launch {
                        viewModel.reprocessPhoto(photo.id, recipe).join()
                        onClose()
                    }
                }
            )
        }

        Box(
            modifier = Modifier.weight(1f).fillMaxWidth().padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center
        ) {
            val shown = preview
            val source = original
            when {
                shown == null -> PhotoPicture(photo, thumbnail = true, Modifier.fillMaxSize(), ContentScale.Fit)
                comparing && source != null -> ComparePicture(source.asImageBitmap(), shown)
                else -> Image(
                    shown,
                    contentDescription = "Edited photo",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)
        ) {
            EditTab.entries.forEach { AwwcamChip(it.label, selected = it == tab, onClick = { tab = it }) }
        }
        // As tall as its tallest tab, so the picture keeps its size when switching.
        Box(Modifier.fillMaxWidth().height(232.dp).padding(bottom = 10.dp)) {
            when (tab) {
                EditTab.LOOK -> key(tab) { LookTab("No look", looks, tiles, recipe, onChange = { recipe = it }) }
                EditTab.CAMERA -> key(tab) { LookTab("No camera", cameras, tiles, recipe, onChange = { recipe = it }) }
                EditTab.LIGHT -> LightTab(recipe.adjustments) { recipe = recipe.copy(adjustments = it) }
                EditTab.TEXTURE -> TextureTab(recipe.adjustments) { recipe = recipe.copy(adjustments = it) }
            }
        }
    }

    if (askDiscard) {
        AwwcamDialog(
            title = "Throw away your changes?",
            text = "The photo stays the way it was.",
            confirm = "Throw away",
            dismiss = "Keep editing",
            onConfirm = onClose,
            onDismiss = { askDiscard = false }
        )
    }
}

@Composable
private fun LookTab(
    noneLabel: String,
    looks: List<FilmProfile>,
    tiles: Map<String, ImageBitmap>,
    recipe: EditRecipe,
    onChange: (EditRecipe) -> Unit
) {
    val current = looks.firstOrNull { it.id == recipe.filmProfileId }
    // False as well while the photo has a look from the other tab
    val hasLook = recipe.filmStrength > 0f && current != null
    val start = remember { if (hasLook) looks.indexOf(current).coerceAtLeast(0) else 0 }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        LazyRow(
            state = rememberLazyListState(initialFirstVisibleItemIndex = start),
            contentPadding = PaddingValues(horizontal = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            item {
                LookTile(noneLabel, tiles[NO_LOOK_PICTURE], null, selected = recipe.filmStrength <= 0f) {
                    onChange(recipe.copy(filmStrength = 0f, frameStyle = PrintFrame.NONE))
                }
            }
            items(looks, key = { it.id }) { look ->
                LookTile(look.displayName, tiles[look.id], look, hasLook && look.id == current?.id) {
                    onChange(
                        recipe.copy(
                            filmProfileId = look.id,
                            filmStrength = if (hasLook) recipe.filmStrength else look.defaultStrength,
                            frameStyle = look.camera?.frame ?: PrintFrame.NONE
                        )
                    )
                }
            }
        }
        Column(Modifier.padding(horizontal = 24.dp)) {
            if (hasLook) {
                LabelledSlider(
                    label = "Strength",
                    valueText = "${(recipe.filmStrength * 100).roundToInt()}%",
                    value = recipe.filmStrength,
                    range = 0.05f..1f,
                    onChange = { onChange(recipe.copy(filmStrength = it)) }
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val stamped = recipe.dateStamp?.enabled == true
                AwwcamChip("Date stamp", selected = stamped, onClick = {
                    onChange(recipe.copy(dateStamp = DateStampRecipe(enabled = !stamped)))
                })
                val paper = current?.camera?.frame?.takeIf { hasLook && it != PrintFrame.NONE }
                if (paper != null) {
                    val printed = recipe.frameStyle != PrintFrame.NONE
                    AwwcamChip("White border", selected = printed, onClick = {
                        onChange(recipe.copy(frameStyle = if (printed) PrintFrame.NONE else paper))
                    })
                }
            }
        }
    }
}

/** This photo, developed with a look. */
@Composable
private fun LookTile(
    label: String,
    picture: ImageBitmap?,
    look: FilmProfile?,
    selected: Boolean,
    onClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .width(76.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Md))
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { this.selected = selected },
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        val shape = RoundedCornerShape(DesignTokens.Radius.Md)
        val size = Modifier.size(72.dp)
        Box(
            modifier = size
                .border(2.5.dp, if (selected) DesignTokens.Colors.AccentPink else Color.Transparent, shape)
                .padding(if (selected) 4.5.dp else 0.dp)
                .clip(RoundedCornerShape(if (selected) 12.dp else DesignTokens.Radius.Md))
        ) {
            if (picture != null) {
                Image(picture, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
            } else if (look != null) {
                ProfilePicture(look, Modifier.fillMaxSize())
            } else {
                LookPicture(NO_LOOK_PICTURE, Modifier.fillMaxSize())
            }
        }
        Text(
            label,
            color = if (selected) DesignTokens.Colors.TextPrimary else DesignTokens.Colors.TextSecondary,
            style = MaterialTheme.typography.labelSmall.copy(
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
            ),
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 5.dp)
        )
    }
}

@Composable
private fun LightTab(values: AdjustmentValues, onChange: (AdjustmentValues) -> Unit) {
    Column(Modifier.padding(horizontal = 24.dp, vertical = 8.dp)) {
        LabelledSlider("Brightness", signed(values.exposure, 1), values.exposure, -2f..2f, { onChange(values.copy(exposure = it)) })
        LabelledSlider("Contrast", signed(values.contrast), values.contrast, -50f..50f, { onChange(values.copy(contrast = it)) })
        LabelledSlider("Color", signed(values.saturation), values.saturation, -100f..100f, { onChange(values.copy(saturation = it)) })
    }
}

@Composable
private fun TextureTab(values: AdjustmentValues, onChange: (AdjustmentValues) -> Unit) {
    Column(Modifier.padding(horizontal = 24.dp, vertical = 8.dp)) {
        LabelledSlider("Grain", "${values.grain.roundToInt()}%", values.grain, 0f..200f, { onChange(values.copy(grain = it)) })
        LabelledSlider("Dark corners", "${values.vignette.roundToInt()}%", values.vignette, 0f..200f, { onChange(values.copy(vignette = it)) })
        Text(
            "100% is how the look was made.",
            color = DesignTokens.Colors.TextMuted,
            style = MaterialTheme.typography.bodySmall
        )
    }
}

/** Original on the left, edit on the right. Drag the line to compare. */
@Composable
private fun ComparePicture(before: ImageBitmap, after: ImageBitmap) {
    var split by remember { mutableFloatStateOf(0.5f) }
    Box(
        modifier = Modifier
            .fillMaxSize()
            .semantics {
                contentDescription = "Original on the left, edit on the right"
                progressBarRangeInfo = ProgressBarRangeInfo(split, 0f..1f)
                setProgress {
                    split = it.coerceIn(0f, 1f)
                    true
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .aspectRatio(after.width / after.height.toFloat(), matchHeightConstraintsFirst = after.height > after.width)
                .pointerInput(Unit) {
                    detectHorizontalDragGestures { change, amount ->
                        change.consume()
                        split = (split + amount / size.width).coerceIn(0f, 1f)
                    }
                }
        ) {
            Image(after, contentDescription = null, contentScale = ContentScale.FillBounds, modifier = Modifier.fillMaxSize())
            Image(
                before,
                contentDescription = null,
                contentScale = ContentScale.FillBounds,
                modifier = Modifier.fillMaxSize().drawWithContent {
                    val x = size.width * split
                    clipRect(right = x) { this@drawWithContent.drawContent() }
                    drawLine(Color.White, Offset(x, 0f), Offset(x, size.height), 2.5.dp.toPx())
                    drawCircle(Color.White, 11.dp.toPx(), Offset(x, size.height / 2))
                }
            )
            CompareLabel("Original", Modifier.align(Alignment.TopStart))
            CompareLabel("Edit", Modifier.align(Alignment.TopEnd))
        }
    }
}

@Composable
private fun CompareLabel(text: String, modifier: Modifier) {
    Text(
        text,
        color = Color.White,
        style = MaterialTheme.typography.labelMedium,
        modifier = modifier
            .padding(10.dp)
            .clip(RoundedCornerShape(DesignTokens.Radius.Pill))
            .background(Color.Black.copy(alpha = 0.55f))
            .padding(horizontal = 12.dp, vertical = 5.dp)
    )
}

private fun signed(value: Float, decimals: Int = 0): String {
    val text = "%.${decimals}f".format(value)
    return if (value > 0f && text.any { it in '1'..'9' }) "+$text" else text.removePrefix("-").takeIf { text.none { it in '1'..'9' } } ?: text
}
