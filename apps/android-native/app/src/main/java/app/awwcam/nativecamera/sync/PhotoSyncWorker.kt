package app.awwcam.nativecamera.sync

import android.content.Context
import android.net.Uri
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.awwcam.nativecamera.AwwcamApplication
import app.awwcam.nativecamera.data.db.PhotoDao
import app.awwcam.nativecamera.data.db.PhotoEntity
import app.awwcam.nativecamera.data.db.SyncQueueEntity
import app.awwcam.nativecamera.data.db.SyncStatus
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import java.util.UUID
import java.util.concurrent.TimeUnit

class PhotoSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun doWork(): Result {
        val container = (applicationContext as AwwcamApplication).container
        val tokenStore = container.authTokenStore
        if (!tokenStore.isAuthenticated) {
            return Result.success()
        }

        val api = container.apiService
        val db = container.database
        val prefs = container.preferencesRepository.getSnapshot()
        val photoDao = db.photoDao()
        val queueDao = db.syncQueueDao()

        val pending = queueDao.listPending()
        var hadTransientFailure = false

        for (item in pending) {
            when (item.entityType) {
                "photo" -> {
                    val ok = processPhotoItem(item, prefs.stripGpsOnUpload, api, photoDao, queueDao)
                    if (!ok) hadTransientFailure = true
                }
                else -> queueDao.remove(item.id)
            }
        }

        // Pull server delta updates
        val deltaReq = SyncDeltaRequestDto(
            sinceCursor = prefs.syncCursor,
            deviceId = tokenStore.currentSession()?.deviceId,
            mutations = emptyList()
        )
        when (val deltaRes = api.syncDelta(deltaReq)) {
            is ApiResponse.Success -> {
                val delta = deltaRes.data
                container.preferencesRepository.setSyncCursor(delta.nextCursor)
                for (deletedId in delta.deletedPhotoIds) {
                    val local = photoDao.getByServerId(deletedId) ?: photoDao.getById(deletedId)
                    if (local != null) {
                        purgeLocalPhoto(local, photoDao)
                    }
                }
                for (conflict in delta.conflicts) {
                    if (conflict.entityType == "photo") {
                        val local = photoDao.getByServerId(conflict.entityId) ?: photoDao.getById(conflict.entityId)
                        if (local != null) {
                            photoDao.updateSyncState(
                                id = local.id,
                                status = SyncStatus.CONFLICT,
                                error = SyncDeltaOutcomeResolver.formatConflictMessage(conflict),
                                serverId = local.serverId,
                                version = conflict.serverVersion,
                                updatedAt = System.currentTimeMillis()
                            )
                        }
                    }
                }
            }
            is ApiResponse.Error -> {
                if (deltaRes.statusCode == 0 || deltaRes.statusCode >= 500) {
                    hadTransientFailure = true
                }
            }
        }

        return if (hadTransientFailure) Result.retry() else Result.success()
    }

    /**
     * A photo deleted remotely (or confirmed deleted by the API) must also
     * release its local JPEG/DNG/thumbnail storage; leaving files behind leaked
     * space forever because the row was only marked hidden.
     */
    private suspend fun purgeLocalPhoto(photo: PhotoEntity, photoDao: PhotoDao) {
        photoDao.hardDelete(photo.id)
        listOfNotNull(photo.processedPath, photo.originalPath, photo.dngPath, photo.thumbnailPath)
            .forEach { runCatching { File(it).delete() } }
        photo.mediaStoreUri?.let { uri ->
            runCatching { applicationContext.contentResolver.delete(Uri.parse(uri), null, null) }
        }
    }

    private suspend fun processPhotoItem(
        item: SyncQueueEntity,
        stripGps: Boolean,
        api: AwwcamApiService,
        photoDao: app.awwcam.nativecamera.data.db.PhotoDao,
        queueDao: app.awwcam.nativecamera.data.db.SyncQueueDao
    ): Boolean {
        val photo = photoDao.getById(item.entityId)
        if (photo == null) {
            queueDao.remove(item.id)
            return true
        }

        val now = System.currentTimeMillis()
        when (item.operation) {
            "delete" -> {
                val sid = photo.serverId
                if (sid == null) {
                    queueDao.remove(item.id)
                    return true
                }
                return when (val res = api.deleteRemotePhoto(sid)) {
                    is ApiResponse.Success -> {
                        purgeLocalPhoto(photo, photoDao)
                        queueDao.remove(item.id)
                        true
                    }
                    is ApiResponse.Error -> {
                        if (res.statusCode == 404) {
                            purgeLocalPhoto(photo, photoDao)
                            queueDao.remove(item.id)
                            true
                        } else {
                            queueDao.recordFailure(item.id, res.message, now)
                            false
                        }
                    }
                }
            }

            "update" -> {
                val sid = photo.serverId
                if (sid == null) {
                    // Not yet uploaded; switch to upload first
                    return uploadPhoto(item, photo, stripGps, api, photoDao, queueDao)
                }
                val recipeObj = runCatching { json.parseToJsonElement(photo.editRecipeJson) as? JsonObject }.getOrNull()
                val exifObj = runCatching { json.parseToJsonElement(photo.exifJson) as? JsonObject }.getOrNull()
                val mutation = SyncMutationItemDto(
                    entityType = "photo",
                    entityId = sid,
                    operation = "upsert",
                    baseVersion = photo.version,
                    payload = buildJsonObject {
                        recipeObj?.let { put("editRecipe", it) }
                        exifObj?.let { put("exif", it) }
                        put("isFavorite", photo.isFavorite)
                    }
                )
                return when (val res = api.syncDelta(SyncDeltaRequestDto(sinceCursor = 0, mutations = listOf(mutation)))) {
                    is ApiResponse.Success -> {
                        val outcome = SyncDeltaOutcomeResolver.resolvePhotoMutation(
                            localPhotoId = photo.id,
                            serverPhotoId = sid,
                            currentVersion = photo.version,
                            response = res.data
                        )
                        photoDao.updateSyncState(
                            id = photo.id,
                            status = outcome.syncStatus,
                            error = outcome.errorMessage,
                            serverId = sid,
                            version = outcome.nextVersion,
                            updatedAt = now
                        )
                        if (outcome.shouldRemoveFromQueue) {
                            queueDao.remove(item.id)
                        } else {
                            queueDao.recordFailure(item.id, outcome.errorMessage, now)
                        }
                        !outcome.shouldRetry
                    }
                    is ApiResponse.Error -> {
                        queueDao.recordFailure(item.id, res.message, now)
                        false
                    }
                }
            }

            else -> return uploadPhoto(item, photo, stripGps, api, photoDao, queueDao)
        }
    }

    private suspend fun uploadPhoto(
        item: SyncQueueEntity,
        photo: app.awwcam.nativecamera.data.db.PhotoEntity,
        stripGps: Boolean,
        api: AwwcamApiService,
        photoDao: app.awwcam.nativecamera.data.db.PhotoDao,
        queueDao: app.awwcam.nativecamera.data.db.SyncQueueDao
    ): Boolean {
        val processedFile = File(photo.processedPath)
        if (!processedFile.exists()) {
            photoDao.updateSyncState(photo.id, SyncStatus.FAILED, "Local file missing", null, null, System.currentTimeMillis())
            queueDao.remove(item.id)
            return true
        }

        photoDao.updateSyncState(photo.id, SyncStatus.UPLOADING, null, null, null, System.currentTimeMillis())

        val res = if (processedFile.length() > 4 * 1024 * 1024L) {
            api.uploadPhotoResumable(
                uploadId = "awwcam_${photo.id}",
                file = processedFile,
                mimeType = photo.mimeType,
                aspectRatio = photo.aspectRatio,
                filmProfileId = photo.filmProfileId,
                editRecipeJson = photo.editRecipeJson,
                exifJson = photo.exifJson,
                captureTimestamp = photo.captureTimestamp,
                stripGps = stripGps,
                sha256 = photo.checksumSha256
            )
        } else {
            api.uploadPhotoMultipart(
                uploadId = "awwcam_${photo.id}",
                processedFile = processedFile,
                originalFile = photo.originalPath?.let { File(it) },
                thumbnailFile = File(photo.thumbnailPath),
                mimeType = photo.mimeType,
                width = photo.width,
                height = photo.height,
                aspectRatio = photo.aspectRatio,
                filmProfileId = photo.filmProfileId,
                editRecipeJson = photo.editRecipeJson,
                exifJson = photo.exifJson,
                isFavorite = photo.isFavorite,
                captureTimestamp = photo.captureTimestamp,
                stripGps = stripGps,
                checksumSha256 = photo.checksumSha256
            )
        }

        val now = System.currentTimeMillis()
        return when (res) {
            is ApiResponse.Success -> {
                photoDao.updateSyncState(
                    id = photo.id,
                    status = SyncStatus.SYNCED,
                    error = null,
                    serverId = res.data.id,
                    version = res.data.version,
                    updatedAt = now
                )
                queueDao.remove(item.id)
                true
            }
            is ApiResponse.Error -> {
                // Keep any existing server link: a failed re-upload of an edit
                // must not turn a synced photo into an orphaned "new" photo
                // (which would duplicate it on the next upload attempt).
                photoDao.updateSyncState(
                    id = photo.id,
                    status = SyncStatus.FAILED,
                    error = res.message,
                    serverId = photo.serverId,
                    version = photo.version,
                    updatedAt = now
                )
                queueDao.recordFailure(item.id, res.message, now)
                res.statusCode in 400..499 && res.statusCode != 408 && res.statusCode != 429
            }
        }
    }
}

data class PhotoDeltaMutationOutcome(
    val syncStatus: String,
    val nextVersion: Int,
    val errorMessage: String?,
    val shouldRemoveFromQueue: Boolean,
    val shouldRetry: Boolean
)

object SyncDeltaOutcomeResolver {
    fun formatConflictMessage(conflict: SyncConflictDto): String =
        "Sync conflict (client v${conflict.clientBaseVersion}, server v${conflict.serverVersion}): ${conflict.reason}"

    fun resolvePhotoMutation(
        localPhotoId: String,
        serverPhotoId: String,
        currentVersion: Int,
        response: SyncDeltaResponseDto
    ): PhotoDeltaMutationOutcome {
        val conflict = response.conflicts.firstOrNull { c ->
            c.entityType == "photo" && (c.entityId == serverPhotoId || c.entityId == localPhotoId)
        }
        if (conflict != null) {
            return PhotoDeltaMutationOutcome(
                syncStatus = SyncStatus.CONFLICT,
                nextVersion = conflict.serverVersion.coerceAtLeast(currentVersion),
                errorMessage = formatConflictMessage(conflict),
                shouldRemoveFromQueue = true,
                shouldRetry = false
            )
        }

        if (response.appliedMutations.contains(serverPhotoId) ||
            response.appliedMutations.contains(localPhotoId)
        ) {
            return PhotoDeltaMutationOutcome(
                syncStatus = SyncStatus.SYNCED,
                nextVersion = currentVersion + 1,
                errorMessage = null,
                shouldRemoveFromQueue = true,
                shouldRetry = false
            )
        }

        return PhotoDeltaMutationOutcome(
            syncStatus = SyncStatus.FAILED,
            nextVersion = currentVersion,
            errorMessage = "Mutation not acknowledged in delta sync response",
            shouldRemoveFromQueue = false,
            shouldRetry = true
        )
    }
}

object SyncScheduler {
    private const val UNIQUE_WORK_NAME = "awwcam_photo_sync"

    suspend fun enqueuePhotoOperation(
        context: Context,
        queueDao: app.awwcam.nativecamera.data.db.SyncQueueDao,
        photoId: String,
        operation: String
    ) {
        val now = System.currentTimeMillis()
        queueDao.enqueue(
            SyncQueueEntity(
                id = "${photoId}_$operation",
                entityType = "photo",
                entityId = photoId,
                operation = operation,
                createdAt = now,
                updatedAt = now
            )
        )
        triggerImmediateSync(context)
    }

    fun triggerImmediateSync(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val request = OneTimeWorkRequestBuilder<PhotoSyncWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(UNIQUE_WORK_NAME, ExistingWorkPolicy.APPEND_OR_REPLACE, request)
    }

    fun newUploadId(): String = UUID.randomUUID().toString().replace("-", "")
}
