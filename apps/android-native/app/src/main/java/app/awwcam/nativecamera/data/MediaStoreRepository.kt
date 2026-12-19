package app.awwcam.nativecamera.data

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.OutputStream

class MediaStoreRepository(private val context: Context) {

    suspend fun saveImageToGallery(
        sourceFile: File,
        displayName: String,
        mimeType: String = "image/jpeg"
    ): Uri? = withContext(Dispatchers.IO) {
        if (!sourceFile.exists()) return@withContext null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveToMediaStore(
                sourceFile = sourceFile,
                collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
                displayName = displayName,
                mimeType = mimeType,
                relativePath = "${Environment.DIRECTORY_PICTURES}/Awwcam"
            )
        } else {
            // API 26-28 Scoped/Legacy compatibility
            val canWritePublic = context.checkSelfPermission(
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
            @Suppress("DEPRECATION")
            val publicPictures = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
            val targetDir = File(publicPictures, "Awwcam")
            val fallbackDir = File(context.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Awwcam")
            val destDir = if (canWritePublic && (targetDir.exists() || targetDir.mkdirs())) targetDir else {
                fallbackDir.mkdirs()
                fallbackDir
            }
            saveLegacyMedia(sourceFile, File(destDir, displayName), mimeType)
        }
    }

    suspend fun saveVideoToGallery(
        sourceFile: File,
        displayName: String,
        mimeType: String = "video/mp4"
    ): Uri? = withContext(Dispatchers.IO) {
        if (!sourceFile.exists()) return@withContext null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            saveToMediaStore(
                sourceFile = sourceFile,
                collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
                displayName = displayName,
                mimeType = mimeType,
                relativePath = "${Environment.DIRECTORY_MOVIES}/Awwcam"
            )
        } else {
            val canWritePublic = context.checkSelfPermission(
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
            @Suppress("DEPRECATION")
            val publicMovies = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "Awwcam")
            val fallbackDir = File(context.getExternalFilesDir(Environment.DIRECTORY_MOVIES), "Awwcam")
            val dir = if (canWritePublic) publicMovies else fallbackDir
            if (!dir.exists()) dir.mkdirs()
            saveLegacyMedia(sourceFile, File(dir, displayName), mimeType)
        }
    }

    private fun saveToMediaStore(
        sourceFile: File,
        collection: Uri,
        displayName: String,
        mimeType: String,
        relativePath: String
    ): Uri? {
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
            put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(collection, values) ?: return null
        return runCatching {
            // A null output stream must be treated as a failure instead of
            // leaving an empty pending MediaStore row behind.
            val out = resolver.openOutputStream(uri)
                ?: error("Unable to open MediaStore output stream for $displayName")
            out.use { copySource(sourceFile, it) }
            val done = ContentValues().apply {
                put(MediaStore.MediaColumns.IS_PENDING, 0)
            }
            resolver.update(uri, done, null, null)
            uri
        }.onFailure {
            runCatching { resolver.delete(uri, null, null) }
        }.getOrNull()
    }

    private fun saveLegacyMedia(sourceFile: File, destFile: File, mimeType: String): Uri? {
        destFile.parentFile?.mkdirs()
        return runCatching {
            FileOutputStream(destFile).use { out -> copySource(sourceFile, out) }
            MediaScannerConnection.scanFile(
                context,
                arrayOf(destFile.absolutePath),
                arrayOf(mimeType),
                null
            )
            Uri.fromFile(destFile)
        }.onFailure {
            runCatching { destFile.delete() }
        }.getOrNull()
    }

    private fun copySource(sourceFile: File, out: OutputStream) {
        FileInputStream(sourceFile).use { input ->
            val buffer = ByteArray(COPY_BUFFER_BYTES)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                if (read > 0) out.write(buffer, 0, read)
            }
        }
    }

    fun getShareableUri(file: File): Uri {
        return FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
    }

    private companion object {
        const val COPY_BUFFER_BYTES = 64 * 1024
    }
}
