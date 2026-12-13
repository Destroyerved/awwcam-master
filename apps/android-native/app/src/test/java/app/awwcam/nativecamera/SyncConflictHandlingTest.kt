package app.awwcam.nativecamera

import app.awwcam.nativecamera.data.db.SyncStatus
import app.awwcam.nativecamera.sync.SyncConflictDto
import app.awwcam.nativecamera.sync.SyncDeltaOutcomeResolver
import app.awwcam.nativecamera.sync.SyncDeltaResponseDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncConflictHandlingTest {

    @Test
    fun `marks photo CONFLICT instead of SYNCED when server returns conflict for photo`() {
        val response = SyncDeltaResponseDto(
            nextCursor = 42L,
            appliedMutations = emptyList(),
            conflicts = listOf(
                SyncConflictDto(
                    entityType = "photo",
                    entityId = "srv_photo_123",
                    clientBaseVersion = 2,
                    serverVersion = 5,
                    reason = "Photo edit conflict."
                )
            )
        )

        val outcome = SyncDeltaOutcomeResolver.resolvePhotoMutation(
            localPhotoId = "local_photo_1",
            serverPhotoId = "srv_photo_123",
            currentVersion = 2,
            response = response
        )

        assertEquals(SyncStatus.CONFLICT, outcome.syncStatus)
        assertEquals(5, outcome.nextVersion)
        assertTrue(outcome.errorMessage?.contains("Photo edit conflict.") == true)
        assertTrue(outcome.shouldRemoveFromQueue)
        assertFalse(outcome.shouldRetry)
    }

    @Test
    fun `marks photo SYNCED and increments version only when mutation is in appliedMutations`() {
        val response = SyncDeltaResponseDto(
            nextCursor = 43L,
            appliedMutations = listOf("srv_photo_123"),
            conflicts = emptyList()
        )

        val outcome = SyncDeltaOutcomeResolver.resolvePhotoMutation(
            localPhotoId = "local_photo_1",
            serverPhotoId = "srv_photo_123",
            currentVersion = 2,
            response = response
        )

        assertEquals(SyncStatus.SYNCED, outcome.syncStatus)
        assertEquals(3, outcome.nextVersion)
        assertNull(outcome.errorMessage)
        assertTrue(outcome.shouldRemoveFromQueue)
        assertFalse(outcome.shouldRetry)
    }

    @Test
    fun `marks photo FAILED and requests retry when neither appliedMutations nor conflicts includes photo`() {
        val response = SyncDeltaResponseDto(
            nextCursor = 44L,
            appliedMutations = emptyList(),
            conflicts = emptyList()
        )

        val outcome = SyncDeltaOutcomeResolver.resolvePhotoMutation(
            localPhotoId = "local_photo_1",
            serverPhotoId = "srv_photo_123",
            currentVersion = 2,
            response = response
        )

        assertEquals(SyncStatus.FAILED, outcome.syncStatus)
        assertEquals(2, outcome.nextVersion)
        assertFalse(outcome.shouldRemoveFromQueue)
        assertTrue(outcome.shouldRetry)
    }
}
