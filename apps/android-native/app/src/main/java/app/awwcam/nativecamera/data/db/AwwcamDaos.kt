package app.awwcam.nativecamera.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface PhotoDao {
    @Query("SELECT * FROM photos WHERE deletedLocally = 0 ORDER BY captureTimestamp DESC")
    fun observeAll(): Flow<List<PhotoEntity>>

    @Query("SELECT * FROM photos WHERE deletedLocally = 0 ORDER BY captureTimestamp DESC")
    suspend fun listAll(): List<PhotoEntity>

    @Query("SELECT * FROM photos WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): PhotoEntity?

    @Query("SELECT * FROM photos WHERE serverId = :serverId LIMIT 1")
    suspend fun getByServerId(serverId: String): PhotoEntity?

    @Query("SELECT * FROM photos WHERE id = :id LIMIT 1")
    fun observeById(id: String): Flow<PhotoEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(photo: PhotoEntity)

    @Query("UPDATE photos SET isFavorite = :favorite, updatedAt = :updatedAt WHERE id = :id")
    suspend fun setFavorite(id: String, favorite: Boolean, updatedAt: Long)

    @Query("UPDATE photos SET syncStatus = :status, syncError = :error, serverId = COALESCE(:serverId, serverId), version = COALESCE(:version, version), updatedAt = :updatedAt WHERE id = :id")
    suspend fun updateSyncState(
        id: String,
        status: String,
        error: String?,
        serverId: String?,
        version: Int?,
        updatedAt: Long
    )

    @Query("UPDATE photos SET deletedLocally = 1, syncStatus = :status, updatedAt = :updatedAt WHERE id = :id")
    suspend fun markDeleted(id: String, status: String, updatedAt: Long)

    @Query("DELETE FROM photos WHERE id = :id")
    suspend fun hardDelete(id: String)
}

@Dao
interface AlbumDao {
    @Query("SELECT * FROM albums WHERE deletedLocally = 0 ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<AlbumEntity>>

    @Query("SELECT * FROM albums WHERE deletedLocally = 0 ORDER BY updatedAt DESC")
    suspend fun listAll(): List<AlbumEntity>

    @Query("SELECT * FROM albums WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): AlbumEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(album: AlbumEntity)

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun addPhotoToAlbum(ref: AlbumPhotoCrossRef)

    @Query("DELETE FROM album_photo_cross_ref WHERE albumId = :albumId AND photoId = :photoId")
    suspend fun removePhotoFromAlbum(albumId: String, photoId: String)

    @Query("SELECT photoId FROM album_photo_cross_ref WHERE albumId = :albumId")
    fun observePhotoIdsInAlbum(albumId: String): Flow<List<String>>

    @Query("SELECT * FROM album_photo_cross_ref")
    fun observeAllCrossRefs(): Flow<List<AlbumPhotoCrossRef>>

    @Query("DELETE FROM albums WHERE id = :id")
    suspend fun hardDelete(id: String)
}

@Dao
interface CustomFilmProfileDao {
    @Query("SELECT * FROM custom_film_profiles ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<CustomFilmProfileEntity>>

    @Query("SELECT * FROM custom_film_profiles ORDER BY updatedAt DESC")
    suspend fun listAll(): List<CustomFilmProfileEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: CustomFilmProfileEntity)

    @Query("DELETE FROM custom_film_profiles WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface SyncQueueDao {
    @Query("SELECT * FROM sync_queue ORDER BY createdAt ASC")
    suspend fun listPending(): List<SyncQueueEntity>

    @Query("SELECT COUNT(*) FROM sync_queue")
    fun observePendingCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun enqueue(item: SyncQueueEntity)

    @Query("DELETE FROM sync_queue WHERE id = :id")
    suspend fun remove(id: String)

    @Query("UPDATE sync_queue SET attemptCount = attemptCount + 1, lastError = :error, updatedAt = :updatedAt WHERE id = :id")
    suspend fun recordFailure(id: String, error: String?, updatedAt: Long)

    @Query("DELETE FROM sync_queue")
    suspend fun clearAll()
}
