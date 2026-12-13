package app.awwcam.nativecamera.procontrols

import kotlinx.serialization.Serializable

@Serializable
enum class ControlCategory(val title: String) {
    EXPOSURE("Exposure"),
    FOCUS("Focus"),
    WHITE_BALANCE("White Balance"),
    LENS_OPTICS("Lens & Optics"),
    IMAGE_FORMAT("Image Format"),
    IMAGE_PROCESSING("Image Processing"),
    COMPOSITION("Composition"),
    CAPTURE("Capture")
}

@Serializable
enum class ControlPresetId(val displayName: String) {
    BEGINNER("Beginner"),
    STREET("Street"),
    PORTRAIT("Portrait"),
    NIGHT("Night"),
    PROFESSIONAL("Professional"),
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
    ISO("ISO Sensitivity", "ISO", ControlCategory.EXPOSURE, true, "Sensor gain sensitivity (requires manual exposure)"),
    SHUTTER_SPEED("Shutter Speed", "SS", ControlCategory.EXPOSURE, true, "Exposure duration in seconds"),
    EV_COMPENSATION("Exposure Bias (EV)", "EV", ControlCategory.EXPOSURE, false, "Exposure compensation stops"),
    METERING_AE_LOCK("AE/AF Lock", "LOCK", ControlCategory.EXPOSURE, false, "Lock auto-exposure and focus"),

    // 2. FOCUS
    FOCUS_MODE("Focus Mode", "AF", ControlCategory.FOCUS, false, "Auto, Continuous, or Manual focus"),
    MANUAL_FOCUS_DISTANCE("Focus Distance", "MF", ControlCategory.FOCUS, true, "Diopter distance from macro to infinity"),
    FOCUS_PEAKING("Focus Peaking", "PEAK", ControlCategory.FOCUS, true, "Highlight sharp in-focus edges"),

    // 3. WHITE_BALANCE
    WB_PRESET("White Balance Preset", "WB", ControlCategory.WHITE_BALANCE, false, "Auto, Daylight, Cloudy, Tungsten, Fluorescent"),
    WB_KELVIN("Color Temp (Kelvin)", "K", ControlCategory.WHITE_BALANCE, true, "Manual color temperature in Kelvin"),
    WB_TINT("WB Tint (G/M)", "TINT", ControlCategory.WHITE_BALANCE, true, "Fine green-magenta balance"),

    // 4. LENS_OPTICS
    LENS_SWITCHER("Lens Selector", "LENS", ControlCategory.LENS_OPTICS, false, "Switch physical ultra-wide, wide, telephoto, macro"),
    ZOOM_SLIDER("Zoom Ratio", "ZOOM", ControlCategory.LENS_OPTICS, false, "Optical & digital zoom ratio"),
    FLASH_MODE("Flash", "FLASH", ControlCategory.LENS_OPTICS, false, "Off, Auto, On, or Torch"),

    // 5. IMAGE_FORMAT
    CAPTURE_FORMAT("Output Format", "FMT", ControlCategory.IMAGE_FORMAT, true, "JPEG, HEIF, RAW DNG, or RAW+JPEG"),
    ASPECT_RATIO("Aspect Ratio", "RATIO", ControlCategory.IMAGE_FORMAT, false, "4:3, 3:2, 1:1, 16:9, or 4:5"),
    DATE_STAMP("Analog Date Stamp", "DATE", ControlCategory.IMAGE_FORMAT, false, "Burn retro amber date stamp"),

    // 6. IMAGE_PROCESSING
    FILM_PROFILE("Film Stock", "FILM", ControlCategory.IMAGE_PROCESSING, false, "18 calibrated CCD & analog film profiles"),
    FILM_STRENGTH("Film Strength", "MIX", ControlCategory.IMAGE_PROCESSING, false, "Blend intensity of active film stock"),
    SHARPENING("ISP Sharpening", "SHRP", ControlCategory.IMAGE_PROCESSING, true, "Camera2 hardware edge sharpening"),
    NOISE_REDUCTION("Noise Reduction", "NR", ControlCategory.IMAGE_PROCESSING, true, "Camera2 hardware luminance/chroma NR"),
    HIGHLIGHT_SHADOW_RECOVERY("Highlight / Shadow", "H/S", ControlCategory.IMAGE_PROCESSING, true, "Computational highlight compression & shadow lift"),
    HDR_BRACKETING("HDR Exposure Fusion", "HDR", ControlCategory.IMAGE_PROCESSING, true, "3-bracket multi-exposure Mertens fusion"),
    NIGHT_MULTI_FRAME("Night Multi-Frame", "NIGHT", ControlCategory.IMAGE_PROCESSING, false, "Multi-frame burst alignment & noise reduction"),

    // 7. COMPOSITION
    GRID_OVERLAY("Framing Grid", "GRID", ControlCategory.COMPOSITION, false, "Rule of thirds, golden ratio, or square"),
    HORIZON_LEVEL("Horizon Level", "LVL", ControlCategory.COMPOSITION, false, "Live roll degree bubble indicator"),
    LIVE_HISTOGRAM("Live Histogram", "HIST", ControlCategory.COMPOSITION, true, "Real-time RGB & luminance histogram"),
    ZEBRA_STRIPES("Zebra Overexposure", "ZEBRA", ControlCategory.COMPOSITION, true, "Highlight clipping warning overlay"),

    // 8. CAPTURE
    SHUTTER_TIMER("Self-Timer", "TMR", ControlCategory.CAPTURE, false, "0s, 3s, or 10s countdown shutter"),
    BURST_CAPTURE("Burst Mode", "BRST", ControlCategory.CAPTURE, true, "Multi-frame rapid burst capture"),
    VIDEO_RECORDING("Video Capture", "VID", ControlCategory.CAPTURE, false, "Record film-graded video clip"),
    MIRROR_FRONT_CAMERA("Mirror Front Selfie", "MIRR", ControlCategory.CAPTURE, false, "Flip front-facing captures horizontally");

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
                presetName = "Beginner",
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
