package app.awwcam.nativecamera.permissions

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.permissionDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "awwcam_permissions"
)

class PermissionManager(private val context: Context) {

    private val key = stringPreferencesKey("permission_snapshot_json")
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val _snapshot = MutableStateFlow(PermissionSnapshot())
    val snapshot: StateFlow<PermissionSnapshot> = _snapshot.asStateFlow()

    fun manifestPermissionsFor(permission: AppPermission): Array<String> = when (permission) {
        AppPermission.CAMERA -> arrayOf(Manifest.permission.CAMERA)
        AppPermission.MICROPHONE -> arrayOf(Manifest.permission.RECORD_AUDIO)
        AppPermission.LOCATION -> arrayOf(
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        )
        AppPermission.NOTIFICATIONS -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            arrayOf(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            emptyArray()
        }
        AppPermission.STORAGE -> if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P) {
            arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE)
        } else {
            // Scoped storage: no legacy permission is needed on Android 10+.
            emptyArray()
        }
    }

    fun isGrantedInOs(permission: AppPermission): Boolean {
        val perms = manifestPermissionsFor(permission)
        if (perms.isEmpty()) return true // POST_NOTIFICATIONS auto-granted on API < 33
        return when (permission) {
            AppPermission.LOCATION -> perms.any {
                ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
            }
            else -> perms.all {
                ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED
            }
        }
    }

    suspend fun refreshFromOs(activity: Activity? = null): PermissionSnapshot {
        val persisted = readPersistedSnapshot()
        // Always reconcile every permission, including entries added in newer app
        // versions that may be missing from an older persisted snapshot map.
        val updated = AppPermission.entries.associateWith { perm ->
            val record = persisted.records[perm] ?: PermissionRecord(perm)
            val granted = isGrantedInOs(perm)
            val shouldShow = if (activity != null) {
                manifestPermissionsFor(perm).any {
                    ActivityCompat.shouldShowRequestPermissionRationale(activity, it)
                }
            } else {
                false
            }
            PermissionStateMachine.syncWithOsState(
                record = record,
                currentlyGrantedByOs = granted,
                shouldShowRequestRationale = shouldShow
            )
        }
        val next = PermissionSnapshot(records = updated)
        writeSnapshot(next)
        _snapshot.value = next
        return next
    }

    suspend fun triggerContextual(permission: AppPermission, activity: Activity? = null): ContextualTriggerAction {
        val current = refreshFromOs(activity)
        val record = current.records[permission] ?: PermissionRecord(permission)
        return PermissionStateMachine.onContextualTrigger(record)
    }

    suspend fun markRationaleAccepted(permission: AppPermission): PermissionRecord {
        val current = readPersistedSnapshot()
        val record = current.records[permission] ?: PermissionRecord(permission)
        val nextRecord = PermissionStateMachine.onRationaleAccepted(record)
        saveRecord(current, nextRecord)
        return nextRecord
    }

    suspend fun markRationaleDismissed(permission: AppPermission): PermissionRecord {
        val current = readPersistedSnapshot()
        val record = current.records[permission] ?: PermissionRecord(permission)
        val nextRecord = PermissionStateMachine.onRationaleDismissed(record)
        saveRecord(current, nextRecord)
        return nextRecord
    }

    suspend fun recordOsResult(
        permission: AppPermission,
        results: Map<String, Boolean>,
        activity: Activity? = null
    ): PermissionRecord {
        val current = readPersistedSnapshot()
        val record = current.records[permission] ?: PermissionRecord(permission)
        val granted = when (permission) {
            AppPermission.LOCATION -> results.values.any { it } || isGrantedInOs(permission)
            else -> results.values.all { it } && isGrantedInOs(permission)
        }
        val shouldShow = if (activity != null) {
            manifestPermissionsFor(permission).any {
                ActivityCompat.shouldShowRequestPermissionRationale(activity, it)
            }
        } else {
            false
        }
        val nextRecord = PermissionStateMachine.onOsPromptResult(
            record = record,
            granted = granted,
            shouldShowRequestRationaleAfter = shouldShow
        )
        saveRecord(current, nextRecord)
        return nextRecord
    }

    fun createAppSettingsIntent(): Intent {
        return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openAppSettings() {
        runCatching {
            context.startActivity(createAppSettingsIntent())
        }
    }

    private suspend fun saveRecord(snapshot: PermissionSnapshot, record: PermissionRecord) {
        val next = snapshot.copy(records = snapshot.records + (record.permission to record))
        writeSnapshot(next)
        _snapshot.value = next
    }

    private suspend fun readPersistedSnapshot(): PermissionSnapshot {
        val raw = context.permissionDataStore.data.map { it[key] }.first()
        if (raw.isNullOrBlank()) return PermissionSnapshot()
        return runCatching { json.decodeFromString<PermissionSnapshot>(raw) }
            .getOrDefault(PermissionSnapshot())
    }

    private suspend fun writeSnapshot(snapshot: PermissionSnapshot) {
        context.permissionDataStore.edit { prefs ->
            prefs[key] = json.encodeToString(snapshot)
        }
    }
}
