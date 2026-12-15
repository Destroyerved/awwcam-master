package app.awwcam.nativecamera.permissions

import kotlinx.serialization.Serializable

@Serializable
enum class AppPermission(
    val title: String,
    val rationale: String,
    val deniedGuidance: String
) {
    CAMERA(
        title = "Camera Access",
        rationale = "Awwcam needs camera access to preview live film profiles and capture photos or videos on your device.",
        deniedGuidance = "Camera access was declined. You can still browse your Gallery and Settings, or enable Camera in App Settings."
    ),
    MICROPHONE(
        title = "Microphone Access",
        rationale = "Allow microphone access to record audio with your video clips. Video can also be recorded silently without it.",
        deniedGuidance = "Microphone access is off. Video recording will proceed silently unless you enable Microphone in App Settings."
    ),
    LOCATION(
        title = "Photo Geotagging",
        rationale = "Allow precise location only to embed GPS coordinates into local photos when Geotagging is enabled. Location is stripped on cloud upload by default.",
        deniedGuidance = "Location permission is off. Photos will be saved without GPS coordinates. Enable in App Settings anytime."
    ),
    NOTIFICATIONS(
        title = "Sync Notifications",
        rationale = "Allow notifications for cloud upload progress and background sync completion alerts.",
        deniedGuidance = "Notifications are disabled. Photos still sync quietly in the background without alerts."
    ),
    STORAGE(
        title = "Storage Access (Android 8–9)",
        rationale = "Android 8 and 9 require storage access to save photos in Pictures/Awwcam and videos in Movies/Awwcam. Android 10 and newer do not need this permission.",
        deniedGuidance = "Storage access is off. Captures stay in the app's private gallery; enable Storage in App Settings to also export them to Pictures and Movies."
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
