package app.awwcam.nativecamera.procontrols

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.controlLayoutDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "awwcam_control_layouts"
)

interface ControlLayoutStore {
    fun observeSnapshot(): Flow<ControlLayoutStorageSnapshot>
    suspend fun readSnapshot(): ControlLayoutStorageSnapshot
    suspend fun writeSnapshot(snapshot: ControlLayoutStorageSnapshot)
}

class InMemoryControlLayoutStore(
    initial: ControlLayoutStorageSnapshot = ControlLayoutStorageSnapshot()
) : ControlLayoutStore {
    private val state = MutableStateFlow(initial)
    override fun observeSnapshot(): Flow<ControlLayoutStorageSnapshot> = state
    override suspend fun readSnapshot(): ControlLayoutStorageSnapshot = state.value
    override suspend fun writeSnapshot(snapshot: ControlLayoutStorageSnapshot) {
        state.value = snapshot
    }
}

class DataStoreControlLayoutStore(private val context: Context) : ControlLayoutStore {
    private val key = stringPreferencesKey("control_layout_snapshot_json")
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    override fun observeSnapshot(): Flow<ControlLayoutStorageSnapshot> =
        context.controlLayoutDataStore.data.map { prefs ->
            decode(prefs[key])
        }

    override suspend fun readSnapshot(): ControlLayoutStorageSnapshot =
        observeSnapshot().first()

    override suspend fun writeSnapshot(snapshot: ControlLayoutStorageSnapshot) {
        context.controlLayoutDataStore.edit { prefs ->
            prefs[key] = json.encodeToString(snapshot)
        }
    }

    private fun decode(raw: String?): ControlLayoutStorageSnapshot {
        if (raw.isNullOrBlank()) return ControlLayoutStorageSnapshot()
        return runCatching { json.decodeFromString<ControlLayoutStorageSnapshot>(raw) }
            .getOrDefault(ControlLayoutStorageSnapshot())
    }
}

class ControlLayoutRepository(
    private val store: ControlLayoutStore
) {
    constructor(context: Context) : this(DataStoreControlLayoutStore(context))

    fun observeLayout(deviceKey: String): Flow<CameraControlLayout> =
        store.observeSnapshot().map { snapshot ->
            snapshot.perDeviceLayouts[deviceKey] ?: PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        }

    fun observeCustomPresets(): Flow<Map<String, CameraControlLayout>> =
        store.observeSnapshot().map { it.customPresets }

    suspend fun getLayout(deviceKey: String): CameraControlLayout {
        val snapshot = store.readSnapshot()
        return snapshot.perDeviceLayouts[deviceKey] ?: PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
    }

    suspend fun selectPreset(deviceKey: String, presetId: ControlPresetId): CameraControlLayout {
        val newLayout = PresetCatalog.forPreset(presetId)
        updateDeviceLayout(deviceKey) { newLayout }
        return newLayout
    }

    suspend fun applyCustomPreset(deviceKey: String, presetName: String): CameraControlLayout? {
        val snapshot = store.readSnapshot()
        val preset = snapshot.customPresets[presetName] ?: return null
        val applied = preset.copy(presetId = ControlPresetId.CUSTOM, presetName = presetName)
        updateDeviceLayout(deviceKey) { applied }
        return applied
    }

    suspend fun toggleControl(
        deviceKey: String,
        controlId: ProControlId,
        enabled: Boolean
    ): CameraControlLayout {
        return updateDeviceLayout(deviceKey) { current ->
            val updated = if (enabled) {
                (current.enabledControls + controlId).distinct()
            } else {
                current.enabledControls.filterNot { it == controlId }
            }
            val updatedPins = if (enabled) current.quickAccessControls else current.quickAccessControls.filterNot { it == controlId }
            current.copy(
                presetId = ControlPresetId.CUSTOM,
                presetName = "Custom",
                enabledControls = updated,
                quickAccessControls = updatedPins
            )
        }
    }

    suspend fun moveControl(
        deviceKey: String,
        controlId: ProControlId,
        delta: Int
    ): CameraControlLayout {
        return updateDeviceLayout(deviceKey) { current ->
            // The list on the screen is in groups, so a tool only trades places within its own.
            val all = (current.orderedControls + ProControlId.allOrdered).distinct()
            val moved = all.movedPast(controlId, delta) { it.category == controlId.category }
            if (moved == all) return@updateDeviceLayout current
            current.copy(
                presetId = ControlPresetId.CUSTOM,
                presetName = "Custom",
                orderedControls = moved
            )
        }
    }

    /** Changes the order of the pinned tools on the camera screen. */
    suspend fun movePinned(
        deviceKey: String,
        controlId: ProControlId,
        delta: Int
    ): CameraControlLayout {
        return updateDeviceLayout(deviceKey) { current ->
            // Hidden tools are not on the screen, so moving past one would look like nothing happened.
            val moved = current.quickAccessControls.movedPast(controlId, delta) { id ->
                id in current.enabledControls && !(current.hideAdvancedControls && id.isAdvanced)
            }
            if (moved == current.quickAccessControls) return@updateDeviceLayout current
            current.copy(
                presetId = ControlPresetId.CUSTOM,
                presetName = "Custom",
                quickAccessControls = moved
            )
        }
    }

    suspend fun togglePinQuickAccess(
        deviceKey: String,
        controlId: ProControlId
    ): CameraControlLayout {
        return updateDeviceLayout(deviceKey) { current ->
            val alreadyPinned = current.quickAccessControls.contains(controlId)
            val newPins = if (alreadyPinned) {
                current.quickAccessControls.filterNot { it == controlId }
            } else {
                (current.quickAccessControls + controlId).distinct()
            }
            val newEnabled = if (!alreadyPinned) {
                (current.enabledControls + controlId).distinct()
            } else {
                current.enabledControls
            }
            current.copy(
                presetId = ControlPresetId.CUSTOM,
                presetName = "Custom",
                enabledControls = newEnabled,
                quickAccessControls = newPins
            )
        }
    }

    suspend fun setHideAdvancedControls(
        deviceKey: String,
        hideAdvanced: Boolean
    ): CameraControlLayout {
        return updateDeviceLayout(deviceKey) { current ->
            current.copy(
                presetId = ControlPresetId.CUSTOM,
                presetName = "Custom",
                hideAdvancedControls = hideAdvanced
            )
        }
    }

    suspend fun saveCustomPreset(deviceKey: String, name: String): CameraControlLayout {
        val cleanName = name.trim().ifEmpty { "My Custom Layout" }.take(48)
        val snapshot = store.readSnapshot()
        val current = snapshot.perDeviceLayouts[deviceKey]
            ?: PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        val saved = current.copy(
            presetId = ControlPresetId.CUSTOM,
            presetName = cleanName
        )
        store.writeSnapshot(
            snapshot.copy(
                perDeviceLayouts = snapshot.perDeviceLayouts + (deviceKey to saved),
                customPresets = snapshot.customPresets + (cleanName to saved)
            )
        )
        return saved
    }

    suspend fun deleteCustomPreset(name: String) {
        val snapshot = store.readSnapshot()
        store.writeSnapshot(
            snapshot.copy(customPresets = snapshot.customPresets - name)
        )
    }

    suspend fun restoreDefault(deviceKey: String): CameraControlLayout {
        val defaultLayout = PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        updateDeviceLayout(deviceKey) { defaultLayout }
        return defaultLayout
    }

    private suspend fun updateDeviceLayout(
        deviceKey: String,
        transform: (CameraControlLayout) -> CameraControlLayout
    ): CameraControlLayout {
        val snapshot = store.readSnapshot()
        val current = snapshot.perDeviceLayouts[deviceKey]
            ?: PresetCatalog.forPreset(ControlPresetId.PROFESSIONAL)
        val next = transform(current)
        store.writeSnapshot(
            snapshot.copy(
                perDeviceLayouts = snapshot.perDeviceLayouts + (deviceKey to next)
            )
        )
        return next
    }
}
