package app.awwcam.nativecamera.sync

import android.os.Build
import app.awwcam.nativecamera.BuildConfig
import app.awwcam.nativecamera.camera.capabilities.DeviceCapabilityReport
import app.awwcam.nativecamera.data.PreferencesRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.InputStream
import java.util.concurrent.TimeUnit

sealed class ApiResponse<out T> {
    data class Success<T>(val statusCode: Int, val data: T) : ApiResponse<T>()
    data class Error(val statusCode: Int, val code: String, val message: String) : ApiResponse<Nothing>()
}

@Serializable
data class ApiErrorEnvelope(
    val error: ApiErrorBody? = null
)

@Serializable
data class ApiErrorBody(
    val code: String = "HTTP_ERROR",
    val message: String = "Request failed"
)

@Serializable
data class AuthUserDto(
    val id: String,
    val email: String,
    val displayName: String,
    val storageQuotaBytes: Long = 0L
)

@Serializable
data class AuthDeviceDto(
    val id: String,
    val deviceName: String,
    val platform: String
)

@Serializable
data class AuthTokensDto(
    val accessToken: String,
    val refreshToken: String,
    val expiresInSeconds: Long = 900L,
    val tokenType: String = "Bearer"
)

@Serializable
data class AuthSessionDto(
    val user: AuthUserDto,
    val device: AuthDeviceDto,
    val tokens: AuthTokensDto
)

@Serializable
data class RefreshResponseDto(
    val tokens: AuthTokensDto
)

@Serializable
data class StorageQuotaDto(
    val photoCount: Int = 0,
    val maxPhotos: Int = 0,
    val usedBytes: Long = 0L,
    val maxStorageBytes: Long = 0L,
    val remainingBytes: Long = 0L
)

@Serializable
data class RemotePhotoDto(
    val id: String,
    val userId: String,
    val deviceId: String? = null,
    val uploadId: String? = null,
    val mimeType: String = "image/jpeg",
    val fileSize: Long = 0L,
    val originalFileSize: Long? = null,
    val width: Int = 0,
    val height: Int = 0,
    val aspectRatio: String = "4:3",
    val filmProfileId: String = "ccd-03",
    val editRecipe: JsonElement? = null,
    val exif: JsonElement? = null,
    val isFavorite: Boolean = false,
    val captureTimestamp: Long? = null,
    val version: Int = 1,
    val checksumSha256: String? = null,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
    val deletedAt: Long? = null
)

@Serializable
data class RemoteAlbumDto(
    val id: String,
    val userId: String,
    val name: String,
    val description: String? = null,
    val coverPhotoId: String? = null,
    val photoCount: Int = 0,
    val version: Int = 1,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L
)

@Serializable
data class SyncMutationItemDto(
    val entityType: String,
    val entityId: String,
    val operation: String,
    val baseVersion: Int,
    val payload: JsonObject? = null
)

@Serializable
data class SyncDeltaRequestDto(
    val sinceCursor: Long = 0L,
    val deviceId: String? = null,
    val mutations: List<SyncMutationItemDto> = emptyList()
)

@Serializable
data class SyncConflictDto(
    val entityType: String,
    val entityId: String,
    val clientBaseVersion: Int,
    val serverVersion: Int,
    val reason: String
)

@Serializable
data class SyncDeltaResponseDto(
    val nextCursor: Long = 0L,
    val photos: List<RemotePhotoDto> = emptyList(),
    val deletedPhotoIds: List<String> = emptyList(),
    val albums: List<RemoteAlbumDto> = emptyList(),
    val deletedAlbumIds: List<String> = emptyList(),
    val appliedMutations: List<String> = emptyList(),
    val conflicts: List<SyncConflictDto> = emptyList()
)

@Serializable
data class ResumableInitRequestDto(
    val uploadId: String,
    val filename: String,
    val mimeType: String,
    val totalBytes: Long,
    val chunkSizeBytes: Int,
    val totalChunks: Int,
    val sha256: String? = null,
    val editRecipe: JsonElement? = null,
    val exif: JsonElement? = null,
    val aspectRatio: String? = null,
    val filmProfileId: String? = null,
    val captureTimestamp: Long? = null,
    val deviceId: String? = null
)

@Serializable
data class ResumableInitResponseDto(
    val uploadId: String,
    val chunkSizeBytes: Int,
    val totalChunks: Int,
    val receivedChunks: List<Int> = emptyList(),
    val expiresAt: Long = 0L
)

@Serializable
data class ResumableCompleteRequestDto(
    val sha256: String? = null,
    val stripGps: Boolean = true
)

class AwwcamApiService(
    private val tokenStore: AuthTokenStore,
    private val preferencesRepository: PreferencesRepository
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val refreshMutex = Mutex()
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val octetStreamType = "application/octet-stream".toMediaType()

    private suspend fun baseUrl(): String =
        preferencesRepository.getSnapshot().apiBaseUrl.trimEnd('/')

    suspend fun health(): ApiResponse<Boolean> {
        val url = "${baseUrl()}/api/health"
        val req = Request.Builder().url(url).get().build()
        return executeJson(req, skipAuth = true) { true }
    }

    suspend fun register(
        email: String,
        password: String,
        displayName: String? = null
    ): ApiResponse<StoredAuthSession> {
        val payload = buildMap<String, String> {
            put("email", email.trim())
            put("password", password)
            if (!displayName.isNullOrBlank()) put("displayName", displayName.trim())
            put("deviceName", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            put("platform", "android-native")
        }
        val body = json.encodeToString(payload).toRequestBody(jsonMediaType)
        val req = Request.Builder().url("${baseUrl()}/api/auth/register").post(body).build()
        val res = executeJson<AuthSessionDto>(req, skipAuth = true)
        return when (res) {
            is ApiResponse.Success -> {
                val dto = res.data
                val session = StoredAuthSession(
                    userId = dto.user.id,
                    email = dto.user.email,
                    displayName = dto.user.displayName,
                    deviceId = dto.device.id,
                    accessToken = dto.tokens.accessToken,
                    refreshToken = dto.tokens.refreshToken,
                    storageQuotaBytes = dto.user.storageQuotaBytes
                )
                tokenStore.saveSession(session)
                ApiResponse.Success(res.statusCode, session)
            }
            is ApiResponse.Error -> res
        }
    }

    suspend fun login(email: String, password: String): ApiResponse<StoredAuthSession> {
        val payload = mapOf(
            "email" to email.trim(),
            "password" to password,
            "deviceName" to "${Build.MANUFACTURER} ${Build.MODEL}".trim(),
            "platform" to "android-native"
        )
        val body = json.encodeToString(payload).toRequestBody(jsonMediaType)
        val req = Request.Builder().url("${baseUrl()}/api/auth/login").post(body).build()
        val res = executeJson<AuthSessionDto>(req, skipAuth = true)
        return when (res) {
            is ApiResponse.Success -> {
                val dto = res.data
                val session = StoredAuthSession(
                    userId = dto.user.id,
                    email = dto.user.email,
                    displayName = dto.user.displayName,
                    deviceId = dto.device.id,
                    accessToken = dto.tokens.accessToken,
                    refreshToken = dto.tokens.refreshToken,
                    storageQuotaBytes = dto.user.storageQuotaBytes
                )
                tokenStore.saveSession(session)
                ApiResponse.Success(res.statusCode, session)
            }
            is ApiResponse.Error -> res
        }
    }

    suspend fun logout() {
        val session = tokenStore.currentSession()
        if (session != null) {
            val body = json.encodeToString(mapOf("refreshToken" to session.refreshToken))
                .toRequestBody(jsonMediaType)
            val req = Request.Builder().url("${baseUrl()}/api/auth/logout").post(body).build()
            runCatching { executeJson<JsonObject>(req) }
        }
        tokenStore.clear()
    }

    suspend fun getStorageQuota(): ApiResponse<StorageQuotaDto> {
        val req = Request.Builder().url("${baseUrl()}/api/storage/quota").get().build()
        return executeJson(req)
    }

    suspend fun registerDeviceCapabilities(report: DeviceCapabilityReport): ApiResponse<AuthDeviceDto> {
        val bodyJson = buildString {
            append("{")
            append("\"deviceName\":${json.encodeToString("${Build.MANUFACTURER} ${Build.MODEL}".trim())},")
            append("\"platform\":\"android-native\",")
            append("\"model\":${json.encodeToString(Build.MODEL)},")
            append("\"osVersion\":${json.encodeToString(Build.VERSION.RELEASE ?: "")},")
            append("\"appVersion\":${json.encodeToString(BuildConfig.VERSION_NAME)},")
            append("\"capabilitiesJson\":${report.toPrettyJson()}")
            append("}")
        }
        val req = Request.Builder()
            .url("${baseUrl()}/api/devices")
            .post(bodyJson.toRequestBody(jsonMediaType))
            .build()
        return executeJson(req)
    }

    suspend fun uploadPhotoMultipart(
        uploadId: String,
        processedFile: File,
        originalFile: File?,
        thumbnailFile: File?,
        mimeType: String,
        width: Int,
        height: Int,
        aspectRatio: String,
        filmProfileId: String,
        editRecipeJson: String,
        exifJson: String,
        isFavorite: Boolean,
        captureTimestamp: Long,
        stripGps: Boolean,
        checksumSha256: String?
    ): ApiResponse<RemotePhotoDto> {
        val builder = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("uploadId", uploadId)
            .addFormDataPart("width", width.toString())
            .addFormDataPart("height", height.toString())
            .addFormDataPart("aspectRatio", aspectRatio)
            .addFormDataPart("filmProfileId", filmProfileId)
            .addFormDataPart("editRecipe", editRecipeJson)
            .addFormDataPart("exif", exifJson)
            .addFormDataPart("isFavorite", isFavorite.toString())
            .addFormDataPart("captureTimestamp", captureTimestamp.toString())
            .addFormDataPart("platform", "android-native")
            .addFormDataPart("stripGps", stripGps.toString())

        if (!checksumSha256.isNullOrBlank()) {
            builder.addFormDataPart("checksumSha256", checksumSha256)
        }
        tokenStore.currentSession()?.deviceId?.takeIf { it.isNotBlank() }?.let {
            builder.addFormDataPart("deviceId", it)
        }

        val mediaType = mimeType.toMediaType()
        builder.addFormDataPart("processed", processedFile.name, processedFile.asRequestBody(mediaType))
        if (originalFile != null && originalFile.exists()) {
            builder.addFormDataPart("original", originalFile.name, originalFile.asRequestBody("image/jpeg".toMediaType()))
        }
        if (thumbnailFile != null && thumbnailFile.exists()) {
            builder.addFormDataPart("thumbnail", thumbnailFile.name, thumbnailFile.asRequestBody("image/jpeg".toMediaType()))
        }

        val req = Request.Builder()
            .url("${baseUrl()}/api/photos")
            .header("Idempotency-Key", uploadId)
            .post(builder.build())
            .build()

        return executeJson(req)
    }

    suspend fun uploadPhotoResumable(
        uploadId: String,
        file: File,
        mimeType: String,
        aspectRatio: String,
        filmProfileId: String,
        editRecipeJson: String,
        exifJson: String,
        captureTimestamp: Long,
        stripGps: Boolean,
        sha256: String?
    ): ApiResponse<RemotePhotoDto> = withContext(Dispatchers.IO) {
        val totalBytes = file.length()
        val chunkSize = 1024 * 1024 // 1 MiB
        val totalChunks = ((totalBytes + chunkSize - 1) / chunkSize).toInt().coerceAtLeast(1)

        val initPayload = ResumableInitRequestDto(
            uploadId = uploadId,
            filename = file.name,
            mimeType = mimeType,
            totalBytes = totalBytes,
            chunkSizeBytes = chunkSize,
            totalChunks = totalChunks,
            sha256 = sha256,
            editRecipe = runCatching { json.parseToJsonElement(editRecipeJson) }.getOrNull(),
            exif = runCatching { json.parseToJsonElement(exifJson) }.getOrNull(),
            aspectRatio = aspectRatio,
            filmProfileId = filmProfileId,
            captureTimestamp = captureTimestamp,
            deviceId = tokenStore.currentSession()?.deviceId
        )

        val initReq = Request.Builder()
            .url("${baseUrl()}/api/uploads/init")
            .post(json.encodeToString(initPayload).toRequestBody(jsonMediaType))
            .build()
        val initRes = executeJson<ResumableInitResponseDto>(initReq)
        if (initRes is ApiResponse.Error) return@withContext initRes
        val received = (initRes as ApiResponse.Success).data.receivedChunks.toSet()

        file.inputStream().use { input ->
            val buf = ByteArray(chunkSize)
            for (idx in 0 until totalChunks) {
                val expected = minOf(chunkSize.toLong(), totalBytes - idx.toLong() * chunkSize)
                    .toInt()
                if (expected <= 0) break
                if (received.contains(idx)) {
                    skipFully(input, expected.toLong())
                    continue
                }
                val read = readChunkFully(input, buf, expected)
                if (read <= 0) break
                val chunkBody = buf.toRequestBody(octetStreamType, 0, read)
                val chunkReq = Request.Builder()
                    .url("${baseUrl()}/api/uploads/$uploadId/chunks/$idx")
                    .put(chunkBody)
                    .build()
                val chunkRes = executeJson<JsonObject>(chunkReq)
                if (chunkRes is ApiResponse.Error) return@withContext chunkRes
            }
        }

        val completeReq = Request.Builder()
            .url("${baseUrl()}/api/uploads/$uploadId/complete")
            .post(
                json.encodeToString(ResumableCompleteRequestDto(sha256 = sha256, stripGps = stripGps))
                    .toRequestBody(jsonMediaType)
            )
            .build()
        executeJson(completeReq)
    }

    suspend fun deleteRemotePhoto(serverPhotoId: String): ApiResponse<Boolean> {
        val req = Request.Builder()
            .url("${baseUrl()}/api/photos/$serverPhotoId")
            .delete()
            .build()
        return executeJson<JsonObject>(req).let { res ->
            when (res) {
                is ApiResponse.Success -> ApiResponse.Success(res.statusCode, true)
                is ApiResponse.Error -> res
            }
        }
    }

    suspend fun syncDelta(request: SyncDeltaRequestDto): ApiResponse<SyncDeltaResponseDto> {
        val req = Request.Builder()
            .url("${baseUrl()}/api/sync/delta")
            .post(json.encodeToString(request).toRequestBody(jsonMediaType))
            .build()
        return executeJson(req)
    }

    private suspend inline fun <reified T> executeJson(
        request: Request,
        skipAuth: Boolean = false,
        crossinline mapper: (JsonElement) -> T = { json.decodeFromJsonElement(it) }
    ): ApiResponse<T> = withContext(Dispatchers.IO) {
        executeRequestInternal(request, skipAuth, allowRefresh = !skipAuth) { el -> mapper(el) }
    }

    private suspend fun <T> executeRequestInternal(
        request: Request,
        skipAuth: Boolean,
        allowRefresh: Boolean,
        mapper: (JsonElement) -> T
    ): ApiResponse<T> {
        val authedBuilder = request.newBuilder()
        val session = tokenStore.currentSession()
        if (!skipAuth && session != null) {
            authedBuilder.header("Authorization", "Bearer ${session.accessToken}")
        }

        return runCatching {
            client.newCall(authedBuilder.build()).execute().use { response ->
                if (response.code == 401 && allowRefresh && session?.refreshToken != null) {
                    val refreshed = performSingleFlightRefresh(session.refreshToken)
                    if (refreshed) {
                        return executeRequestInternal(
                            request = request,
                            skipAuth = skipAuth,
                            allowRefresh = false,
                            mapper = mapper
                        )
                    }
                }

                val rawBody = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val err = runCatching {
                        json.decodeFromString<ApiErrorEnvelope>(rawBody).error
                    }.getOrNull()
                    return@use ApiResponse.Error(
                        statusCode = response.code,
                        code = err?.code ?: "HTTP_${response.code}",
                        message = err?.message ?: "HTTP ${response.code}"
                    )
                }

                if (rawBody.isBlank()) {
                    @Suppress("UNCHECKED_CAST")
                    return@use ApiResponse.Success(response.code, Unit as T)
                }

                val root = json.parseToJsonElement(rawBody)
                val payloadElement = if (root is JsonObject && root.containsKey("data")) {
                    root.jsonObject["data"]!!
                } else {
                    root
                }
                ApiResponse.Success(response.code, mapper(payloadElement))
            }
        }.getOrElse { ex ->
            ApiResponse.Error(
                statusCode = 0,
                code = "NETWORK_ERROR",
                message = ex.message ?: "Unable to reach server"
            )
        }
    }

    private suspend fun performSingleFlightRefresh(refreshToken: String): Boolean = refreshMutex.withLock {
        val current = tokenStore.currentSession() ?: return false
        if (current.refreshToken != refreshToken) {
            return true // Another coroutine already rotated the tokens
        }
        val body = json.encodeToString(mapOf("refreshToken" to refreshToken)).toRequestBody(jsonMediaType)
        val req = Request.Builder()
            .url("${baseUrl()}/api/auth/refresh")
            .post(body)
            .build()

        val refreshed = runCatching {
            client.newCall(req).execute().use { response ->
                if (!response.isSuccessful) return@use false
                val raw = response.body?.string().orEmpty()
                val root = json.parseToJsonElement(raw)
                val dataEl = if (root is JsonObject && root.containsKey("data")) root.jsonObject["data"]!! else root
                val dto = json.decodeFromJsonElement<RefreshResponseDto>(dataEl)
                tokenStore.updateTokens(dto.tokens.accessToken, dto.tokens.refreshToken)
                true
            }
        }.getOrDefault(false)

        if (!refreshed) {
            tokenStore.clear()
        }
        refreshed
    }
}

/**
 * Reads up to [expected] bytes unless EOF is reached, defending against short reads
 * from streams (e.g. buffered/network-backed file streams) so resumable chunks stay aligned.
 */
internal fun readChunkFully(input: InputStream, buffer: ByteArray, expected: Int): Int {
    var offset = 0
    while (offset < expected) {
        val read = input.read(buffer, offset, expected - offset)
        if (read < 0) break
        offset += read
    }
    return offset
}

internal fun skipFully(input: InputStream, byteCount: Long) {
    var remaining = byteCount
    while (remaining > 0) {
        val skipped = input.skip(remaining)
        if (skipped > 0) {
            remaining -= skipped
        } else {
            if (input.read() < 0) return
            remaining--
        }
    }
}
