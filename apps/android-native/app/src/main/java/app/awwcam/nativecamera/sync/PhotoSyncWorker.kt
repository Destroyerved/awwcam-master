package app.awwcam.nativecamera.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.awwcam.nativecamera.AwwcamApplication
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
                        photoDao.markDeleted(local.id, SyncStatus.DELETING, System.currentTimeMillis())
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
                        queueDao.remove(item.id)
                        true
                    }
                    is ApiResponse.Error -> {
                        if (res.statusCode == 404) {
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
                        photoDao.updateSyncState(
                            id = photo.id,
                            status = SyncStatus.SYNCED,
                            error = null,
                            serverId = sid,
                            version = photo.version + 1,
                            updatedAt = now
                        )
                        queueDao.remove(item.id)
                        true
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
                photoDao.updateSyncState(
                    id = photo.id,
                    status = SyncStatus.FAILED,
                    error = res.message,
                    serverId = null,
                    version = null,
                    updatedAt = now
                )
                queueDao.recordFailure(item.id, res.message, now)
                res.statusCode in 400..499 && res.statusCode != 408 && res.statusCode != 429
            }
        }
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
