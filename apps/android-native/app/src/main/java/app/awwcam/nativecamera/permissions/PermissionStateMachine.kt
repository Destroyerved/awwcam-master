package app.awwcam.nativecamera.permissions

import kotlinx.serialization.Serializable

@Serializable
enum class AppPermission(
    val title: String,
    val rationale: String,
    val deniedGuidance: String
) {
    CAMERA(
        title = "Camera",
        rationale = "Awwcam needs your camera to take photos and videos. They stay on your phone.",
        deniedGuidance = "Without the camera Awwcam can only show the photos you already took. You can turn it on in the phone's settings."
    ),
    MICROPHONE(
        title = "Microphone",
        rationale = "Records sound with your videos. Without it, videos are silent.",
        deniedGuidance = "Your videos are recorded without sound until you turn on the microphone in the phone's settings."
    ),
    LOCATION(
        title = "Location",
        rationale = "Saves in each photo where it was taken. It is left out of backups unless you change that.",
        deniedGuidance = "Your photos are saved without the place. You can turn on location in the phone's settings."
    ),
    NOTIFICATIONS(
        title = "Notifications",
        rationale = "Tells you how the backup to your own server is going.",
        deniedGuidance = "Backups still run, just without telling you."
    ),
    STORAGE(
        title = "Storage",
        rationale = "This version of Android needs it to put your photos and videos in the phone's gallery.",
        deniedGuidance = "Your photos stay inside Awwcam until you turn on storage in the phone's settings."
    )
}

@Serializable
enum class PermissionStatus {
    NOT_REQUESTED,
    GRANTED,
    DENIED,
    PERMANENTLY_DENIED,
    REVOKED_BY_OS
}

@Serializable
data class PermissionRecord(
    val permission: AppPermission,
    val status: PermissionStatus = PermissionStatus.NOT_REQUESTED,
    val hasPromptedBefore: Boolean = false,
    val wasGrantedBefore: Boolean = false,
    val rationaleDismissedByUser: Boolean = false
)

sealed class ContextualTriggerAction {
    data object AlreadyGranted : ContextualTriggerAction()
    data class ShowPrePromptRationale(val record: PermissionRecord) : ContextualTriggerAction()
    data class ShowSettingsGuidance(val record: PermissionRecord) : ContextualTriggerAction()
}

@Serializable
data class PermissionSnapshot(
    val records: Map<AppPermission, PermissionRecord> = AppPermission.entries.associateWith {
        PermissionRecord(permission = it)
    }
)

object PermissionStateMachine {

    /**
     * Triggered when the user enters a feature that contextually needs [permission].
     * Strictly enforces:
     * 1) Pre-prompt rationale before the first OS request.
     * 2) Request-once rule: NEVER auto-reprompts after denial or OS revocation.
     */
    fun onContextualTrigger(
        record: PermissionRecord,
        autoShowRationaleOnlyOnFirstEntry: Boolean = true
    ): ContextualTriggerAction {
        if (record.status == PermissionStatus.GRANTED) {
            return ContextualTriggerAction.AlreadyGranted
        }

        if (!record.hasPromptedBefore && !record.rationaleDismissedByUser && !record.wasGrantedBefore) {
            return ContextualTriggerAction.ShowPrePromptRationale(record)
        }

        if (!autoShowRationaleOnlyOnFirstEntry) {
            return ContextualTriggerAction.ShowSettingsGuidance(record)
        }

        return ContextualTriggerAction.ShowSettingsGuidance(record)
    }

    /**
     * Called when user taps "Continue" on the in-app rationale sheet/dialog.
     * Marks [hasPromptedBefore] = true before launching the single OS permission dialog.
     */
    fun onRationaleAccepted(record: PermissionRecord): PermissionRecord =
        record.copy(
            hasPromptedBefore = true,
            rationaleDismissedByUser = false
        )

    /**
     * Called when user taps "Not Now" on the pre-prompt rationale without launching the OS prompt.
     */
    fun onRationaleDismissed(record: PermissionRecord): PermissionRecord =
        record.copy(
            rationaleDismissedByUser = true
        )

    /**
     * Applies the OS permission dialog callback result.
     */
    fun onOsPromptResult(
        record: PermissionRecord,
        granted: Boolean,
        shouldShowRequestRationaleAfter: Boolean
    ): PermissionRecord {
        if (granted) {
            return record.copy(
                status = PermissionStatus.GRANTED,
                hasPromptedBefore = true,
                wasGrantedBefore = true,
                rationaleDismissedByUser = false
            )
        }

        val nextStatus = if (!shouldShowRequestRationaleAfter && record.hasPromptedBefore) {
            PermissionStatus.PERMANENTLY_DENIED
        } else {
            PermissionStatus.DENIED
        }
        return record.copy(
            status = nextStatus,
            hasPromptedBefore = true
        )
    }

    /**
     * Synchronizes persisted state with real-time Android OS [ContextCompat.checkSelfPermission].
     * Honestly detects runtime revocation in Android Settings or one-time permissions expiring.
     */
    fun syncWithOsState(
        record: PermissionRecord,
        currentlyGrantedByOs: Boolean,
        shouldShowRequestRationale: Boolean
    ): PermissionRecord {
        if (currentlyGrantedByOs) {
            return record.copy(
                status = PermissionStatus.GRANTED,
                wasGrantedBefore = true,
                rationaleDismissedByUser = false
            )
        }

        // Was previously granted by OS, now revoked while app was backgrounded or via Settings
        if (record.status == PermissionStatus.GRANTED || record.wasGrantedBefore) {
            return record.copy(
                status = PermissionStatus.REVOKED_BY_OS,
                hasPromptedBefore = true
            )
        }

        if (record.hasPromptedBefore) {
            val next = if (!shouldShowRequestRationale && record.status == PermissionStatus.PERMANENTLY_DENIED) {
                PermissionStatus.PERMANENTLY_DENIED
            } else {
                PermissionStatus.DENIED
            }
            return record.copy(status = next)
        }

        return record.copy(status = PermissionStatus.NOT_REQUESTED)
    }
}
