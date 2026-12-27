package app.awwcam.nativecamera.imaging.pipeline

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Typeface
import android.location.Location
import androidx.exifinterface.media.ExifInterface
import app.awwcam.nativecamera.camera.controller.ActiveCameraParameters
import app.awwcam.nativecamera.camera.controller.CapturedFrameSet
import app.awwcam.nativecamera.data.MediaStoreRepository
import app.awwcam.nativecamera.data.PreferencesRepository
import app.awwcam.nativecamera.data.db.PhotoDao
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.data.db.SyncQueueDao
import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.imaging.CameraFormats
import app.awwcam.nativecamera.imaging.DateStampRecipe
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.EditRecipeSerializer
import app.awwcam.nativecamera.imaging.ExifMetadata
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.FilmProfileRepository
import app.awwcam.nativecamera.imaging.computational.FrameBuffer
import app.awwcam.nativecamera.imaging.computational.MergeKind
import app.awwcam.nativecamera.imaging.computational.MergeMemoryBudget
import app.awwcam.nativecamera.imaging.computational.MultiFrameProcessor
import app.awwcam.nativecamera.imaging.computational.toBitmap
import app.awwcam.nativecamera.imaging.computational.toFrameBuffer
import app.awwcam.nativecamera.imaging.gl.FilmEglRenderer
import app.awwcam.nativecamera.sync.AuthTokenStore
import app.awwcam.nativecamera.sync.SyncScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

class CapturePipeline(
    private val context: Context,
    private val filmRepository: FilmProfileRepository,
    private val photoDao: PhotoDao,
    private val syncQueueDao: SyncQueueDao,
    private val mediaStoreRepository: MediaStoreRepository,
    private val preferencesRepository: PreferencesRepository,
    private val authTokenStore: AuthTokenStore
) {

    private val originalsDir = File(context.filesDir, "originals").apply { mkdirs() }
    private val photosDir = File(context.filesDir, "photos").apply { mkdirs() }
    private val dngDir = File(context.filesDir, "dng").apply { mkdirs() }
    private val thumbsDir = File(context.filesDir, "thumbs").apply { mkdirs() }

    suspend fun processAndSaveCapture(
        captured: CapturedFrameSet,
        params: ActiveCameraParameters
    ): PhotoEntity = withContext(Dispatchers.Default) {
        val prefs = preferencesRepository.getSnapshot()
        val profile = filmRepository.getProfileById(params.filmProfileId)
        val photoId = "aww_${UUID.randomUUID().toString().replace("-", "").take(18)}"
        val now = System.currentTimeMillis()

        // Stage 1: Computational photography merge / fusion
        fun runProcessor(kind: MergeKind, block: (List<FrameBuffer>) -> FrameBuffer): Bitmap {
            val first = captured.frames.first()
            val scale = MergeMemoryBudget.scaleFor(
                kind = kind,
                frames = captured.frames.size,
                width = first.width,
                height = first.height,
                freeHeapBytes = MergeMemoryBudget.freeHeapBytes()
            )
            val buffers = ArrayList<FrameBuffer>(captured.frames.size)
            for (bitmap in captured.frames) {
                val fitted = if (scale == 1f) bitmap else Bitmap.createScaledBitmap(
                    bitmap,
                    (first.width * scale).toInt().coerceAtLeast(1),
                    (first.height * scale).toInt().coerceAtLeast(1),
                    true
                )
                buffers += fitted.toFrameBuffer()
                fitted.recycleIfNot(bitmap)
                // The source bitmap is no longer needed once its pixels are copied;
                // free it before allocating the next frame's buffer to cap peak memory.
                bitmap.recycle()
            }
            return block(buffers).toBitmap()
        }
        var baseBitmap = when {
            captured.isHdrBracket && captured.frames.size >= 2 -> {
                runProcessor(MergeKind.HDR) { MultiFrameProcessor.fuseHdrBrackets(it) }
            }
            captured.isNightBurst -> {
                runProcessor(MergeKind.BURST) {
                    MultiFrameProcessor.processNightBurst(
                        frames = it,
                        shadowLift = 0.35f + params.highlightShadowRecovery * 0.25f
                    )
                }
            }
            captured.isMultiFrameNr && captured.frames.size >= 2 -> {
                runProcessor(MergeKind.BURST) { MultiFrameProcessor.mergeNoiseReductionFrames(it) }
            }
            else -> captured.frames.first()
        }
        // The source captures are no longer needed once fusion has produced a
        // base bitmap (or the first frame was selected). Recycle them eagerly:
        // a 4-frame burst at 12 MP otherwise keeps ~200 MB of ARGB bitmaps alive.
        captured.frames.forEach { it.recycleIfNot(baseBitmap) }

        // Stage 2: Optional Highlight / Shadow tonal recovery
        if (!captured.isNightBurst && params.highlightShadowRecovery > 0.05f && !captured.isHdrBracket) {
            val toned = MultiFrameProcessor.applyHighlightShadowRecovery(
                frame = baseBitmap.toFrameBuffer(),
                shadowLift = params.highlightShadowRecovery * 0.6f,
                highlightCompress = params.highlightShadowRecovery * 0.45f
            ).toBitmap()
            baseBitmap.recycleIfNot(toned)
            baseBitmap = toned
        }

        // Stage 3: Aspect ratio crop & front-camera mirror
        val cropped = applyAspectCropAndMirror(
            source = baseBitmap,
            aspectRatio = params.aspectRatio,
            mirrorHorizontal = captured.telemetry.isFrontFacing && params.mirrorFrontCamera
        )
        baseBitmap.recycleIfNot(cropped)
        baseBitmap = cropped

        // Stage 4: Save unedited original copy for non-destructive re-edits
        val originalFile = File(originalsDir, "$photoId.jpg")
        if (prefs.saveOriginalCopy) {
            saveJpeg(baseBitmap, originalFile, quality = 96)
        }

        // Stage 5: Build EditRecipe and render film stock via OpenGL ES 3.0 (with CPU fallback)
        val recipe = EditRecipe(
            schemaVersion = 1,
            filmProfileId = profile.id,
            filmStrength = params.filmStrength,
            photoMode = params.captureMode.name.lowercase(),
            aspectRatio = params.aspectRatio,
            dateStamp = DateStampRecipe(enabled = params.dateStampEnabled),
            mirrorSelfie = captured.telemetry.isFrontFacing && params.mirrorFrontCamera
        )
        var processedBitmap = FilmEglRenderer.renderBitmap(baseBitmap, profile, recipe)
        baseBitmap.recycleIfNot(processedBitmap)

        // Stage 6: Retro amber LED date stamp
        if (params.dateStampEnabled && profile.dateStampSupport) {
            val stamped = burnDateStamp(processedBitmap, now)
            processedBitmap.recycleIfNot(stamped)
            processedBitmap = stamped
        }

        // Stage 7: Save processed JPEG
        val processedFile = File(photosDir, "$photoId.jpg")
        saveJpeg(processedBitmap, processedFile, quality = 94)

        // Stage 8: Preserve DNG if captured
        val savedDngFile = withContext(Dispatchers.IO) {
            captured.dngTempFile?.takeIf { it.exists() && it.length() > 0L }?.let { temp ->
                val dest = File(dngDir, "$photoId.dng")
                temp.copyTo(dest, overwrite = true, bufferSize = 64 * 1024)
                temp.delete()
                dest
            }
        }

        // Stage 9: Write EXIF metadata (geotag ONLY when user explicitly opted in)
        val exifMeta = buildExifMetadata(captured, now, prefs.geotagPhotos)
        val exifLocation = if (prefs.geotagPhotos) captured.telemetry.location else null
        withContext(Dispatchers.IO) {
            writeExifTags(processedFile, exifMeta, exifLocation)
            if (originalFile.exists()) {
                writeExifTags(originalFile, exifMeta, exifLocation)
            }
        }

        // Stage 10: Generate thumbnail
        val thumbFile = File(thumbsDir, "$photoId.jpg")
        saveThumbnail(processedBitmap, thumbFile, maxDim = 512)
        val outputWidth = processedBitmap.width
        val outputHeight = processedBitmap.height
        processedBitmap.recycle()

        // Stage 11: Checksum, MediaStore export, DB persistence
        val dateStampName = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date(now))
        return@withContext withContext(Dispatchers.IO) {
            val sha256 = computeSha256(processedFile)
            val mediaUri = mediaStoreRepository.saveImageToGallery(
                sourceFile = processedFile,
                displayName = "AWWCAM_${dateStampName}_${profile.code}.jpg",
                mimeType = "image/jpeg"
            )
            if (savedDngFile != null) {
                mediaStoreRepository.saveImageToGallery(
                    sourceFile = savedDngFile,
                    displayName = "AWWCAM_${dateStampName}.dng",
                    mimeType = "image/x-adobe-dng"
                )
            }

            val originalExists = originalFile.exists()
            val entity = PhotoEntity(
                id = photoId,
                originalPath = if (originalExists) originalFile.absolutePath else null,
                processedPath = processedFile.absolutePath,
                dngPath = savedDngFile?.absolutePath,
                thumbnailPath = thumbFile.absolutePath,
                mediaStoreUri = mediaUri?.toString(),
                mimeType = "image/jpeg",
                fileSizeBytes = processedFile.length(),
                originalFileSizeBytes = if (originalExists) originalFile.length() else 0L,
                width = outputWidth,
                height = outputHeight,
                aspectRatio = params.aspectRatio,
                filmProfileId = profile.id,
                editRecipeJson = EditRecipeSerializer.encode(recipe),
                exifJson = EditRecipeSerializer.encodeExif(exifMeta),
                checksumSha256 = sha256,
                captureTimestamp = now,
                createdAt = now,
                updatedAt = now,
                syncStatus = SyncStatus.LOCAL,
                version = 1
            )

            photoDao.upsert(entity)
            if (authTokenStore.isAuthenticated) {
                SyncScheduler.enqueuePhotoOperation(context, syncQueueDao, entity.id, "upload")
            }

            entity
        }
    }

    /** The unedited copy of a photo, no larger than [maxDim], or null when it was not kept. */
    suspend fun loadOriginal(photo: PhotoEntity, maxDim: Int): Bitmap? = withContext(Dispatchers.IO) {
        val file = photo.originalPath?.let(::File)?.takeIf { it.exists() } ?: return@withContext null
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, size)
        val longEdge = maxOf(size.outWidth, size.outHeight)
        var sample = 1
        while (longEdge / (sample * 2) >= maxDim) sample *= 2
        val decoded = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return@withContext null
        val scale = maxDim.toFloat() / maxOf(decoded.width, decoded.height)
        if (scale >= 1f) return@withContext decoded
        val scaled = Bitmap.createScaledBitmap(
            decoded,
            (decoded.width * scale).roundToInt().coerceAtLeast(1),
            (decoded.height * scale).roundToInt().coerceAtLeast(1),
            true
        )
        decoded.recycleIfNot(scaled)
        scaled
    }

    /** Develops [source] with the look, adjustments and date stamp of [recipe]. */
    suspend fun render(source: Bitmap, recipe: EditRecipe, takenAt: Long): Bitmap {
        val profile = filmRepository.getProfileById(recipe.filmProfileId)
        val rendered = FilmEglRenderer.renderBitmap(source, profile, recipe)
        if (recipe.dateStamp?.enabled != true || !profile.dateStampSupport) return rendered
        return withContext(Dispatchers.Default) {
            burnDateStamp(rendered, takenAt).also { rendered.recycleIfNot(it) }
        }
    }

    suspend fun reprocessPhotoNonDestructively(
        photoId: String,
        newRecipe: EditRecipe
    ): PhotoEntity? = withContext(Dispatchers.Default) {
        val existing = photoDao.getById(photoId) ?: return@withContext null
        // Re-rendering must always start from the preserved unedited original.
        // Falling back to the already-graded processed JPEG would stack the old
        // film look under the new one and degrade the image on every edit.
        val originalFile = withContext(Dispatchers.IO) {
            existing.originalPath?.let(::File)?.takeIf { it.exists() }
        } ?: return@withContext null
        val sourceBmp = withContext(Dispatchers.IO) {
            BitmapFactory.decodeFile(originalFile.absolutePath)
        } ?: return@withContext null
        val profile = filmRepository.getProfileById(newRecipe.filmProfileId)
        // Preserve geotags that were embedded in the preserved original copy,
        // but honour the user's current geotagging preference (re-editing after
        // switching geotagging off must strip the coordinates).
        val sourceLocation = withContext(Dispatchers.IO) { readExifLocation(originalFile) }
        val keepLocation = sourceLocation.takeIf { preferencesRepository.getSnapshot().geotagPhotos }

        val rendered = render(sourceBmp, newRecipe, existing.captureTimestamp)
        sourceBmp.recycleIfNot(rendered)

        val processedFile = File(existing.processedPath)
        saveJpeg(rendered, processedFile, quality = 94)
        val exifMeta = EditRecipeSerializer.decodeExif(existing.exifJson).copy(
            hasGpsData = keepLocation != null,
            gpsStripped = keepLocation == null
        )
        withContext(Dispatchers.IO) {
            writeExifTags(processedFile, exifMeta, keepLocation)
        }

        val thumbFile = File(existing.thumbnailPath)
        saveThumbnail(rendered, thumbFile, maxDim = 512)
        val outputWidth = rendered.width
        val outputHeight = rendered.height
        rendered.recycle()

        val now = System.currentTimeMillis()
        return@withContext withContext(Dispatchers.IO) {
            val updated = existing.copy(
                filmProfileId = profile.id,
                aspectRatio = newRecipe.aspectRatio,
                editRecipeJson = EditRecipeSerializer.encode(newRecipe),
                exifJson = EditRecipeSerializer.encodeExif(exifMeta),
                fileSizeBytes = processedFile.length(),
                checksumSha256 = computeSha256(processedFile),
                updatedAt = now,
                width = outputWidth,
                height = outputHeight,
                // A local re-render invalidates the server copy. Mark it LOCAL even
                // while signed out so a later "Sync Now" uploads the new edit.
                syncStatus = SyncStatus.LOCAL
            )
            photoDao.upsert(updated)

            if (authTokenStore.isAuthenticated) {
                SyncScheduler.enqueuePhotoOperation(context, syncQueueDao, updated.id, "update")
            }
            updated
        }
    }

    suspend fun exportPhotoToMediaStore(photoId: String): Boolean = withContext(Dispatchers.IO) {
        val photo = photoDao.getById(photoId) ?: return@withContext false
        val file = File(photo.processedPath)
        if (!file.exists()) return@withContext false
        val uri = mediaStoreRepository.saveImageToGallery(
            sourceFile = file,
            displayName = "AWWCAM_EXPORT_${photo.id.takeLast(8)}.jpg",
            mimeType = photo.mimeType
        )
        uri != null
    }

    private fun applyAspectCropAndMirror(
        source: Bitmap,
        aspectRatio: String,
        mirrorHorizontal: Boolean
    ): Bitmap {
        val w = source.width
        val h = source.height
        val effectiveTarget = CameraFormats.sceneCropRatio(aspectRatio, sceneIsPortrait = h > w)

        var cropX = 0
        var cropY = 0
        var cropW = w
        var cropH = h

        if (effectiveTarget != null) {
            val currentRatio = w.toFloat() / h.toFloat()

            if (kotlin.math.abs(currentRatio - effectiveTarget) > 0.02f) {
                if (currentRatio > effectiveTarget) {
                    cropW = (h * effectiveTarget).roundToInt().coerceIn(1, w)
                    cropX = (w - cropW) / 2
                } else {
                    cropH = (w / effectiveTarget).roundToInt().coerceIn(1, h)
                    cropY = (h - cropH) / 2
                }
            }
        }

        val cropApplied = cropX != 0 || cropY != 0 || cropW != w || cropH != h
        if (!cropApplied && !mirrorHorizontal) return source
        if (!mirrorHorizontal) {
            return Bitmap.createBitmap(source, cropX, cropY, cropW, cropH)
        }
        val matrix = Matrix().apply { postScale(-1f, 1f) }
        return Bitmap.createBitmap(source, cropX, cropY, cropW, cropH, matrix, true)
    }

    private fun burnDateStamp(bitmap: Bitmap, timestampMs: Long): Bitmap {
        // The renderer already hands us an owned mutable bitmap; draw in place
        // instead of allocating another full-resolution ARGB copy.
        val mutable = if (bitmap.isMutable) bitmap else bitmap.copy(Bitmap.Config.ARGB_8888, true)
        val canvas = Canvas(mutable)
        val stamp = SimpleDateFormat("''yy MM dd", Locale.US).format(Date(timestampMs))
        val textSize = (mutable.width.coerceAtMost(mutable.height) * 0.036f).coerceIn(22f, 96f)
        val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(110, 255, 92, 16)
            this.textSize = textSize
            typeface = Typeface.MONOSPACE
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        val corePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(255, 138, 36)
            this.textSize = textSize
            typeface = Typeface.MONOSPACE
            isFakeBoldText = true
            textAlign = Paint.Align.RIGHT
        }
        val marginX = mutable.width * 0.055f
        val marginY = mutable.height * 0.055f
        canvas.drawText(stamp, mutable.width - marginX + 2f, mutable.height - marginY + 2f, glowPaint)
        canvas.drawText(stamp, mutable.width - marginX, mutable.height - marginY, corePaint)
        return mutable
    }

    private fun saveJpeg(bitmap: Bitmap, file: File, quality: Int) {
        file.parentFile?.mkdirs()
        FileOutputStream(file).use { out ->
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
        }
    }

    private fun saveThumbnail(bitmap: Bitmap, file: File, maxDim: Int) {
        val scale = (maxDim.toFloat() / maxOf(bitmap.width, bitmap.height)).coerceAtMost(1f)
        val tw = (bitmap.width * scale).roundToInt().coerceAtLeast(1)
        val th = (bitmap.height * scale).roundToInt().coerceAtLeast(1)
        val thumb = Bitmap.createScaledBitmap(bitmap, tw, th, true)
        saveJpeg(thumb, file, quality = 85)
        if (thumb !== bitmap) thumb.recycle()
    }

    private fun buildExifMetadata(
        captured: CapturedFrameSet,
        timestampMs: Long,
        geotagEnabled: Boolean
    ): ExifMetadata {
        val t = captured.telemetry
        val expSec = t.exposureTimeNs?.let { it / 1_000_000_000f }
        val shutterStr = expSec?.let {
            if (it >= 1f) "${"%.1f".format(it)}s" else "1/${(1f / it).roundToInt().coerceAtLeast(1)}"
        }
        val hasGps = geotagEnabled && t.location != null
        return ExifMetadata(
            make = t.make,
            model = t.model,
            lensModel = t.lensLabel,
            focalLengthMm = t.focalLengthMm,
            apertureFNumber = t.apertureFNumber,
            exposureTimeSec = expSec,
            shutterSpeedDisplay = shutterStr,
            iso = t.iso,
            exposureBiasEv = t.exposureBiasEv,
            whiteBalanceMode = t.whiteBalanceLabel,
            flashFired = t.flashFired,
            dateTimeOriginal = SimpleDateFormat("yyyy:MM:dd HH:mm:ss", Locale.US).format(Date(timestampMs)),
            hasGpsData = hasGps,
            gpsStripped = !hasGps
        )
    }

    private fun writeExifTags(file: File, meta: ExifMetadata, location: Location?) {
        runCatching {
            val exif = ExifInterface(file)
            meta.make?.let { exif.setAttribute(ExifInterface.TAG_MAKE, it) }
            meta.model?.let { exif.setAttribute(ExifInterface.TAG_MODEL, it) }
            meta.lensModel?.let { exif.setAttribute(ExifInterface.TAG_LENS_MODEL, it) }
            meta.iso?.let { exif.setAttribute(ExifInterface.TAG_PHOTOGRAPHIC_SENSITIVITY, it.toString()) }
            meta.exposureTimeSec?.let { exif.setAttribute(ExifInterface.TAG_EXPOSURE_TIME, it.toString()) }
            meta.apertureFNumber?.let { exif.setAttribute(ExifInterface.TAG_F_NUMBER, it.toString()) }
            meta.focalLengthMm?.let { exif.setAttribute(ExifInterface.TAG_FOCAL_LENGTH, "${(it * 100).roundToInt()}/100") }
            meta.dateTimeOriginal?.let { exif.setAttribute(ExifInterface.TAG_DATETIME_ORIGINAL, it) }
            if (location != null) {
                exif.setGpsInfo(location)
            }
            exif.saveAttributes()
        }
    }

    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                digest.update(buf, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun readExifLocation(file: File): Location? = runCatching {
        val exif = ExifInterface(file.absolutePath)
        val latLong = exif.latLong ?: return@runCatching null
        Location("exif").apply {
            latitude = latLong[0]
            longitude = latLong[1]
        }
    }.getOrNull()

    private fun Bitmap.recycleIfNot(other: Bitmap) {
        if (this !== other && !isRecycled) recycle()
    }
}
