package app.awwcam.nativecamera.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        PhotoEntity::class,
        AlbumEntity::class,
        AlbumPhotoCrossRef::class,
        CustomFilmProfileEntity::class,
        SyncQueueEntity::class
    ],
    version = 1,
    exportSchema = true
)
abstract class AwwcamDatabase : RoomDatabase() {
    abstract fun photoDao(): PhotoDao
    abstract fun albumDao(): AlbumDao
    abstract fun customFilmProfileDao(): CustomFilmProfileDao
    abstract fun syncQueueDao(): SyncQueueDao

    companion object {
        @Volatile
        private var instance: AwwcamDatabase? = null

        fun getInstance(context: Context): AwwcamDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    AwwcamDatabase::class.java,
                    "awwcam_native.db"
                ).fallbackToDestructiveMigration().build().also { instance = it }
            }
        }
    }
}
