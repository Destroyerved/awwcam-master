package app.awwcam.nativecamera.ui.components

import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import app.awwcam.nativecamera.data.db.PhotoEntity
import coil.compose.rememberAsyncImagePainter
import coil.request.ImageRequest
import java.io.File

/** A saved photo. An edit overwrites its file, so the picture reloads when the contents change. */
@Composable
fun PhotoPicture(
    photo: PhotoEntity,
    thumbnail: Boolean,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
    contentDescription: String? = null
) {
    val context = LocalContext.current
    val path = if (thumbnail) photo.thumbnailPath else photo.processedPath
    val request = remember(path, photo.checksumSha256) {
        ImageRequest.Builder(context)
            .data(File(path))
            .memoryCacheKey("$path@${photo.checksumSha256}")
            .build()
    }
    Image(
        painter = rememberAsyncImagePainter(request),
        contentDescription = contentDescription,
        contentScale = contentScale,
        modifier = modifier
    )
}
