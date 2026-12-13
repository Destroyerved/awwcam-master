package app.awwcam.nativecamera

import app.awwcam.nativecamera.permissions.AppPermission
import app.awwcam.nativecamera.permissions.ContextualTriggerAction
import app.awwcam.nativecamera.permissions.PermissionRecord
import app.awwcam.nativecamera.permissions.PermissionStateMachine
import app.awwcam.nativecamera.permissions.PermissionStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PermissionStateMachineTest {

    @Test
    fun `request once flow shows rationale first and never auto-reprompts after denial`() {
        var record = PermissionRecord(AppPermission.CAMERA)

        // 1. First entry -> must explain rationale first
        val firstAction = PermissionStateMachine.onContextualTrigger(record)
        assertTrue(firstAction is ContextualTriggerAction.ShowPrePromptRationale)

        // 2. User accepts rationale -> marks prompted
        record = PermissionStateMachine.onRationaleAccepted(record)
        assertTrue(record.hasPromptedBefore)

        // 3. OS denies permission (with shouldShowRationale = true)
        record = PermissionStateMachine.onOsPromptResult(
            record = record,
            granted = false,
            shouldShowRequestRationaleAfter = true
        )
        assertEquals(PermissionStatus.DENIED, record.status)

        // 4. Re-entering camera MUST NOT auto-reprompt OS dialog; shows non-blocking settings guidance
        val secondAction = PermissionStateMachine.onContextualTrigger(record)
        assertTrue(secondAction is ContextualTriggerAction.ShowSettingsGuidance)
    }

    @Test
    fun `detects runtime OS revocation honestly and recovers when granted in settings`() {
        var record = PermissionRecord(
            permission = AppPermission.LOCATION,
            status = PermissionStatus.GRANTED,
            hasPromptedBefore = true,
            wasGrantedBefore = true
        )

        // OS revokes permission in system settings
        record = PermissionStateMachine.syncWithOsState(
            record = record,
            currentlyGrantedByOs = false,
            shouldShowRequestRationale = false
        )
        assertEquals(PermissionStatus.REVOKED_BY_OS, record.status)

        // Next trigger shows Settings guidance instead of looping OS dialog
        val action = PermissionStateMachine.onContextualTrigger(record)
        assertTrue(action is ContextualTriggerAction.ShowSettingsGuidance)

        // User re-enables in system settings
        record = PermissionStateMachine.syncWithOsState(
            record = record,
            currentlyGrantedByOs = true,
            shouldShowRequestRationale = false
        )
        assertEquals(PermissionStatus.GRANTED, record.status)
        assertTrue(PermissionStateMachine.onContextualTrigger(record) is ContextualTriggerAction.AlreadyGranted)
    }
}
