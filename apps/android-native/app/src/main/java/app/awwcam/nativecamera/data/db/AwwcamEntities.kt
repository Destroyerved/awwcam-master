package app.awwcam.nativecamera.data.db

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "photos")
data class PhotoEntity(
    @PrimaryKey val id: String,
    val serverId: String? = null,
    val originalPath: String? = null,
    val processedPath: String,
    val dngPath: String? = null,
    val thumbnailPath: String,
    val mediaStoreUri: String? = null,
    val mimeType: String = "image/jpeg",
    val fileSizeBytes: Long = 0L,
    val originalFileSizeBytes: Long = 0L,
    val width: Int,
    val height: Int,
    val aspectRatio: String = "4:3",
    val filmProfileId: String,
    val editRecipeJson: String,
    val exifJson: String,
    val isFavorite: Boolean = false,
    val checksumSha256: String? = null,
    val captureTimestamp: Long,
    val createdAt: Long,
    val updatedAt: Long,
    val syncStatus: String = SyncStatus.LOCAL,
    val syncError: String? = null,
    val version: Int = 1,
    val deletedLocally: Boolean = false
)

object SyncStatus {
    const val LOCAL = "LOCAL"
    const val UPLOADING = "UPLOADING"
    const val SYNCED = "SYNCED"
    const val CONFLICT = "CONFLICT"
    const val FAILED = "FAILED"
    const val DELETING = "DELETING"
}

@Entity(tableName = "albums")
data class AlbumEntity(
    @PrimaryKey val id: String,
    val serverId: String? = null,
    val name: String,
    val description: String? = null,
    val coverPhotoId: String? = null,
    val version: Int = 1,
    val createdAt: Long,
    val updatedAt: Long,
    val deletedLocally: Boolean = false
)

@Entity(
    tableName = "album_photo_cross_ref",
    primaryKeys = ["albumId", "photoId"],
    foreignKeys = [
        ForeignKey(
            entity = AlbumEntity::class,
            parentColumns = ["id"],
            childColumns = ["albumId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = PhotoEntity::class,
            parentColumns = ["id"],
            childColumns = ["photoId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("photoId")]
)
data class AlbumPhotoCrossRef(
    val albumId: String,
    val photoId: String,
    val addedAt: Long
)

@Entity(tableName = "custom_film_profiles")
data class CustomFilmProfileEntity(
    @PrimaryKey val id: String,
    val serverId: String? = null,
    val name: String,
    val baseProfileId: String,
    val profileJson: String,
    val version: Int = 1,
    val createdAt: Long,
    val updatedAt: Long
)

@Entity(tableName = "sync_queue")
data class SyncQueueEntity(
    @PrimaryKey val id: String,
    val entityType: String, // "photo" | "album" | "profile"
    val entityId: String,
    val operation: String, // "upload" | "update" | "delete"
    val attemptCount: Int = 0,
    val lastError: String? = null,
    val createdAt: Long,
    val updatedAt: Long
)
