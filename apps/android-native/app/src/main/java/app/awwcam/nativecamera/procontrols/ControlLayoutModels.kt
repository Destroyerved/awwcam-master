package app.awwcam.nativecamera.procontrols

import kotlinx.serialization.Serializable

@Serializable
enum class ControlCategory(val title: String) {
    EXPOSURE("Exposure"),
    FOCUS("Focus"),
    WHITE_BALANCE("Color"),
    LENS_OPTICS("Lens"),
    IMAGE_FORMAT("Format"),
    IMAGE_PROCESSING("Processing"),
    COMPOSITION("Composition"),
    CAPTURE("Capture")
}

@Serializable
enum class ControlPresetId(val displayName: String) {
    BEGINNER("Simple"),
    STREET("Street"),
    PORTRAIT("Portrait"),
    NIGHT("Night"),
    PROFESSIONAL("Everything"),
    CUSTOM("Custom")
}

@Serializable
enum class ProControlId(
    val label: String,
    val shortLabel: String,
    val category: ControlCategory,
    val isAdvanced: Boolean,
    val description: String
) {
    // 1. EXPOSURE
    ISO("Light sensitivity (ISO)", "ISO", ControlCategory.EXPOSURE, true, "How strongly the sensor amplifies light"),
    SHUTTER_SPEED("Shutter speed", "Shutter", ControlCategory.EXPOSURE, true, "How long the picture is exposed"),
    EV_COMPENSATION("Brightness", "Brightness", ControlCategory.EXPOSURE, false, "Makes the picture brighter or darker"),
    METERING_AE_LOCK("Lock focus and brightness", "Lock", ControlCategory.EXPOSURE, false, "Keeps focus and brightness as they are"),

    // 2. FOCUS
    FOCUS_MODE("Focus", "Focus", ControlCategory.FOCUS, false, "Once, all the time, or by hand"),
    MANUAL_FOCUS_DISTANCE("Focus distance", "Distance", ControlCategory.FOCUS, true, "From very close to far away"),
    FOCUS_PEAKING("Show what is sharp", "Peaking", ControlCategory.FOCUS, true, "Marks sharp edges in the live picture"),

    // 3. WHITE_BALANCE
    WB_PRESET("White balance", "White balance", ControlCategory.WHITE_BALANCE, false, "Daylight, cloudy, lamp light and more"),
    WB_KELVIN("Color temperature", "Kelvin", ControlCategory.WHITE_BALANCE, true, "Color temperature in kelvin"),
    WB_TINT("Tint", "Tint", ControlCategory.WHITE_BALANCE, true, "Between green and magenta"),

    // 4. LENS_OPTICS
    LENS_SWITCHER("Lens", "Lens", ControlCategory.LENS_OPTICS, false, "Ultra-wide, wide, tele or macro"),
    ZOOM_SLIDER("Zoom", "Zoom", ControlCategory.LENS_OPTICS, false, "Zoom in and out"),
    FLASH_MODE("Flash", "Flash", ControlCategory.LENS_OPTICS, false, "Off, auto, on, or always lit"),

    // 5. IMAGE_FORMAT
    CAPTURE_FORMAT("File type", "File type", ControlCategory.IMAGE_FORMAT, true, "JPEG, or RAW and JPEG together"),
    ASPECT_RATIO("Photo shape", "Shape", ControlCategory.IMAGE_FORMAT, false, "4:3, 1:1, 16:9, cinema formats and more"),
    DATE_STAMP("Date stamp", "Date stamp", ControlCategory.IMAGE_FORMAT, false, "A glowing date in the corner, like on old photos"),

    // 6. IMAGE_PROCESSING
    FILM_PROFILE("Look", "Look", ControlCategory.IMAGE_PROCESSING, false, "The cameras and looks that color your photos"),
    FILM_STRENGTH("Look strength", "Strength", ControlCategory.IMAGE_PROCESSING, false, "How strongly the look is applied"),
    SHARPENING("Sharpening", "Sharpening", ControlCategory.IMAGE_PROCESSING, true, "How much the phone sharpens"),
    NOISE_REDUCTION("Noise reduction", "Noise", ControlCategory.IMAGE_PROCESSING, true, "How much the phone smooths out noise"),
    HIGHLIGHT_SHADOW_RECOVERY("Highlights and shadows", "Highlights", ControlCategory.IMAGE_PROCESSING, true, "Saves detail in very bright and dark parts"),
    HDR_BRACKETING("HDR", "HDR", ControlCategory.IMAGE_PROCESSING, true, "Joins three photos of different brightness"),
    NIGHT_MULTI_FRAME("Low light", "Low light", ControlCategory.IMAGE_PROCESSING, false, "Joins several photos for a cleaner picture"),

    // 7. COMPOSITION
    GRID_OVERLAY("Grid", "Grid", ControlCategory.COMPOSITION, false, "Lines that help you compose"),
    HORIZON_LEVEL("Level", "Level", ControlCategory.COMPOSITION, false, "Shows when the phone is tilted"),
    LIVE_HISTOGRAM("Histogram", "Histogram", ControlCategory.COMPOSITION, true, "Live graph of dark and bright"),
    ZEBRA_STRIPES("Show what is too bright", "Zebra", ControlCategory.COMPOSITION, true, "Stripes over parts that lose detail"),

    // 8. CAPTURE
    SHUTTER_TIMER("Timer", "Timer", ControlCategory.CAPTURE, false, "3 or 10 seconds"),
    BURST_CAPTURE("Burst", "Burst", ControlCategory.CAPTURE, true, "Hold the shutter button for 4 photos in a row"),
    VIDEO_RECORDING("Video", "Video", ControlCategory.CAPTURE, false, "Records with the look applied"),
    MIRROR_FRONT_CAMERA("Mirror selfies", "Mirror", ControlCategory.CAPTURE, false, "Saves selfies the way you see them");

    companion object {
        val allOrdered: List<ProControlId> = entries.toList()
    }
}

@Serializable
data class CameraControlLayout(
    val presetId: ControlPresetId = ControlPresetId.PROFESSIONAL,
    val presetName: String = ControlPresetId.PROFESSIONAL.displayName,
    val enabledControls: List<ProControlId> = ProControlId.allOrdered,
    val orderedControls: List<ProControlId> = ProControlId.allOrdered,
    val quickAccessControls: List<ProControlId> = listOf(
        ProControlId.ISO,
        ProControlId.SHUTTER_SPEED,
        ProControlId.EV_COMPENSATION,
        ProControlId.MANUAL_FOCUS_DISTANCE,
        ProControlId.WB_KELVIN,
        ProControlId.CAPTURE_FORMAT
    ),
    val hideAdvancedControls: Boolean = false
)

/** Swaps [id] with the one before or after it that [counts], and leaves all others where they are. */
internal fun List<ProControlId>.movedPast(
    id: ProControlId,
    delta: Int,
    counts: (ProControlId) -> Boolean
): List<ProControlId> {
    val from = indexOf(id)
    if (from < 0 || delta == 0) return this
    val step = if (delta < 0) -1 else 1
    val to = generateSequence(from + step) { it + step }.takeWhile { it in indices }.firstOrNull { counts(this[it]) }
        ?: return this
    return toMutableList().apply {
        this[from] = this@movedPast[to]
        this[to] = id
    }
}

@Serializable
data class ControlLayoutStorageSnapshot(
    val perDeviceLayouts: Map<String, CameraControlLayout> = emptyMap(),
    val customPresets: Map<String, CameraControlLayout> = emptyMap()
)

object PresetCatalog {
    fun forPreset(presetId: ControlPresetId): CameraControlLayout {
        val all = ProControlId.allOrdered
        return when (presetId) {
            ControlPresetId.BEGINNER -> CameraControlLayout(
                presetId = ControlPresetId.BEGINNER,
                presetName = "Simple",
                enabledControls = listOf(
                    ProControlId.EV_COMPENSATION,
                    ProControlId.LENS_SWITCHER,
                    ProControlId.ZOOM_SLIDER,
                    ProControlId.FLASH_MODE,
                    ProControlId.ASPECT_RATIO,
                    ProControlId.DATE_STAMP,
                    ProControlId.FILM_PROFILE,
                    ProControlId.FILM_STRENGTH,
                    ProControlId.NIGHT_MULTI_FRAME,
                    ProControlId.GRID_OVERLAY,
                    ProControlId.SHUTTER_TIMER,
                    ProControlId.VIDEO_RECORDING,
                    ProControlId.MIRROR_FRONT_CAMERA
                ),
                orderedControls = all,
                quickAccessControls = listOf(
                    ProControlId.EV_COMPENSATION,
                    ProControlId.FLASH_MODE,
                    ProControlId.ASPECT_RATIO,
                    ProControlId.GRID_OVERLAY
                ),
                hideAdvancedControls = true
            )

            ControlPresetId.STREET -> CameraControlLayout(
                presetId = ControlPresetId.STREET,
                presetName = "Street",
                enabledControls = listOf(
                    ProControlId.ISO,
                    ProControlId.SHUTTER_SPEED,
                    ProControlId.EV_COMPENSATION,
                    ProControlId.METERING_AE_LOCK,
                    ProControlId.FOCUS_MODE,
                    ProControlId.MANUAL_FOCUS_DISTANCE,
                    ProControlId.FOCUS_PEAKING,
                    ProControlId.WB_PRESET,
                    ProControlId.LENS_SWITCHER,
                    ProControlId.ZOOM_SLIDER,
                    ProControlId.ASPECT_RATIO,
                    ProControlId.DATE_STAMP,
                    ProControlId.FILM_PROFILE,
                    ProControlId.FILM_STRENGTH,
                    ProControlId.GRID_OVERLAY,
                    ProControlId.HORIZON_LEVEL,
                    ProControlId.BURST_CAPTURE,
                    ProControlId.SHUTTER_TIMER
                ),
                orderedControls = all,
                quickAccessControls = listOf(
                    ProControlId.SHUTTER_SPEED,
                    ProControlId.ISO,
                    ProControlId.MANUAL_FOCUS_DISTANCE,
                    ProControlId.FOCUS_PEAKING,
                    ProControlId.HORIZON_LEVEL
                ),
                hideAdvancedControls = false
            )

            ControlPresetId.PORTRAIT -> CameraControlLayout(
                presetId = ControlPresetId.PORTRAIT,
                presetName = "Portrait",
                enabledControls = listOf(
                    ProControlId.EV_COMPENSATION,
                    ProControlId.METERING_AE_LOCK,
                    ProControlId.FOCUS_MODE,
                    ProControlId.WB_PRESET,
                    ProControlId.WB_KELVIN,
                    ProControlId.LENS_SWITCHER,
                    ProControlId.ZOOM_SLIDER,
                    ProControlId.FLASH_MODE,
                    ProControlId.ASPECT_RATIO,
                    ProControlId.FILM_PROFILE,
                    ProControlId.FILM_STRENGTH,
                    ProControlId.HIGHLIGHT_SHADOW_RECOVERY,
                    ProControlId.GRID_OVERLAY,
                    ProControlId.SHUTTER_TIMER,
                    ProControlId.MIRROR_FRONT_CAMERA
                ),
                orderedControls = all,
                quickAccessControls = listOf(
                    ProControlId.EV_COMPENSATION,
                    ProControlId.WB_KELVIN,
                    ProControlId.HIGHLIGHT_SHADOW_RECOVERY,
                    ProControlId.FLASH_MODE
                ),
                hideAdvancedControls = false
            )

            ControlPresetId.NIGHT -> CameraControlLayout(
                presetId = ControlPresetId.NIGHT,
                presetName = "Night",
                enabledControls = listOf(
                    ProControlId.ISO,
                    ProControlId.SHUTTER_SPEED,
                    ProControlId.EV_COMPENSATION,
                    ProControlId.METERING_AE_LOCK,
                    ProControlId.FOCUS_MODE,
                    ProControlId.MANUAL_FOCUS_DISTANCE,
                    ProControlId.FOCUS_PEAKING,
                    ProControlId.WB_PRESET,
                    ProControlId.WB_KELVIN,
                    ProControlId.LENS_SWITCHER,
                    ProControlId.CAPTURE_FORMAT,
                    ProControlId.FILM_PROFILE,
                    ProControlId.FILM_STRENGTH,
                    ProControlId.NOISE_REDUCTION,
                    ProControlId.HIGHLIGHT_SHADOW_RECOVERY,
                    ProControlId.NIGHT_MULTI_FRAME,
                    ProControlId.HORIZON_LEVEL,
                    ProControlId.LIVE_HISTOGRAM,
                    ProControlId.SHUTTER_TIMER
                ),
                orderedControls = all,
                quickAccessControls = listOf(
                    ProControlId.NIGHT_MULTI_FRAME,
                    ProControlId.SHUTTER_SPEED,
                    ProControlId.ISO,
                    ProControlId.MANUAL_FOCUS_DISTANCE,
                    ProControlId.HORIZON_LEVEL
                ),
                hideAdvancedControls = false
            )

            ControlPresetId.PROFESSIONAL, ControlPresetId.CUSTOM -> CameraControlLayout(
                presetId = presetId,
                presetName = presetId.displayName,
                enabledControls = all,
                orderedControls = all,
                quickAccessControls = listOf(
                    ProControlId.ISO,
                    ProControlId.SHUTTER_SPEED,
                    ProControlId.EV_COMPENSATION,
                    ProControlId.MANUAL_FOCUS_DISTANCE,
                    ProControlId.WB_KELVIN,
                    ProControlId.CAPTURE_FORMAT,
                    ProControlId.LIVE_HISTOGRAM,
                    ProControlId.ZEBRA_STRIPES
                ),
                hideAdvancedControls = false
            )
        }
    }
}
