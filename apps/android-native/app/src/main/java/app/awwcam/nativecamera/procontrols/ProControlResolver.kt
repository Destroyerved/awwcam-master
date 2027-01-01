package app.awwcam.nativecamera.procontrols

import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.controller.CaptureMode
import app.awwcam.nativecamera.camera.controller.FlashSetting

sealed class ControlAvailability {
    data class Available(val summary: String? = null) : ControlAvailability()
    data class AutoOnly(val badge: String = "AUTO", val reason: String) : ControlAvailability()

    /** [value] is what its button says instead of a setting. */
    data class Unavailable(val shortReason: String, val value: String = "Auto") : ControlAvailability()

    val isInteractive: Boolean
        get() = this is Available || this is AutoOnly
}

data class ProControlRuntimeState(
    val isManualExposureActive: Boolean = false,
    val isManualFocusActive: Boolean = false,
    val isManualKelvinWbActive: Boolean = false,
    val totalDeviceLenses: Int = 1,
    val isVideoMode: Boolean = false,
    val isNightMode: Boolean = false
)

data class ResolvedProControl(
    val id: ProControlId,
    val availability: ControlAvailability,
    val isEnabledInLayout: Boolean,
    val isPinnedQuickAccess: Boolean,
    val isVisibleInTray: Boolean,
    val modeBadge: String
)

/** The pinned tools in the order people gave them. */
fun List<ResolvedProControl>.pinned(layout: CameraControlLayout): List<ResolvedProControl> =
    filter { it.isPinnedQuickAccess }.sortedBy { layout.quickAccessControls.indexOf(it.id) }

object ProControlResolver {

    fun resolveAll(
        layout: CameraControlLayout,
        activeLens: LensCapability?,
        allLenses: List<LensCapability>,
        runtimeState: ProControlRuntimeState = ProControlRuntimeState()
    ): List<ResolvedProControl> {
        val ordered = (layout.orderedControls + ProControlId.allOrdered).distinct()
        val enabledSet = layout.enabledControls.toSet()
        val quickSet = layout.quickAccessControls.toSet()

        return ordered.map { id ->
            val availability = evaluateAvailability(
                controlId = id,
                lens = activeLens,
                allLenses = allLenses,
                runtimeState = runtimeState
            )
            val isEnabled = enabledSet.contains(id)
            val isHiddenAdvanced = layout.hideAdvancedControls && id.isAdvanced
            val visible = isEnabled && !isHiddenAdvanced
            val badge = resolveModeBadge(id, availability, runtimeState)

            ResolvedProControl(
                id = id,
                availability = availability,
                isEnabledInLayout = isEnabled,
                isPinnedQuickAccess = quickSet.contains(id) && visible,
                isVisibleInTray = visible,
                modeBadge = badge
            )
        }
    }

    fun evaluateAvailability(
        controlId: ProControlId,
        lens: LensCapability?,
        allLenses: List<LensCapability>,
        runtimeState: ProControlRuntimeState
    ): ControlAvailability {
        if (lens == null) {
            return when (controlId.category) {
                ControlCategory.COMPOSITION,
                ControlCategory.IMAGE_PROCESSING,
                ControlCategory.CAPTURE -> ControlAvailability.Available()
                else -> ControlAvailability.Unavailable("The camera isn't ready.")
            }
        }

        return when (controlId) {
            ProControlId.ISO -> {
                if (!lens.supportsManualExposure || lens.isoRange == null) {
                    ControlAvailability.Unavailable("This camera only sets the ISO itself.")
                } else {
                    ControlAvailability.Available("ISO ${lens.isoRange.min}-${lens.isoRange.max}")
                }
            }

            ProControlId.SHUTTER_SPEED -> {
                if (!lens.supportsManualExposure || lens.exposureTimeNsRange == null) {
                    ControlAvailability.Unavailable("This camera only sets the shutter speed itself.")
                } else {
                    ControlAvailability.Available("Manual shutter supported")
                }
            }

            ProControlId.EV_COMPENSATION -> {
                val ev = lens.evCompensationRange
                if (ev == null || ev.min >= ev.max) {
                    ControlAvailability.Unavailable("This camera can't be made brighter or darker.")
                } else if (runtimeState.isManualExposureActive) {
                    ControlAvailability.AutoOnly(
                        badge = "MANUAL",
                        reason = "Has no effect while you set both ISO and shutter speed."
                    )
                } else {
                    ControlAvailability.Available("${ev.min}..${ev.max}")
                }
            }

            ProControlId.METERING_AE_LOCK -> ControlAvailability.Available()

            ProControlId.FOCUS_MODE -> {
                if (lens.supportedAfModes.isEmpty()) {
                    ControlAvailability.AutoOnly("FIXED", "This lens has a fixed focus.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.MANUAL_FOCUS_DISTANCE -> {
                if (!lens.supportsManualFocus) {
                    ControlAvailability.Unavailable("The ${lens.label} lens only focuses by itself.")
                } else {
                    ControlAvailability.Available("0..${"%.1f".format(lens.minFocusDistanceDiopters ?: 0f)}D")
                }
            }

            ProControlId.WB_KELVIN, ProControlId.WB_TINT -> {
                if (!lens.supportsKelvinWhiteBalance) {
                    ControlAvailability.Unavailable("This camera only sets the color temperature itself.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.WB_PRESET -> {
                if (lens.supportedAwbModes.isEmpty()) {
                    ControlAvailability.AutoOnly("AUTO", "This camera only sets the white balance itself.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.LENS_SWITCHER -> {
                if (allLenses.size <= 1) {
                    ControlAvailability.AutoOnly("1 LENS", "This side of the phone has one lens.")
                } else {
                    ControlAvailability.Available("${allLenses.size} lenses")
                }
            }

            ProControlId.ZOOM_SLIDER -> {
                if (lens.zoomRatioRange.max <= 1.05f && lens.zoomRatioRange.min >= 0.95f) {
                    ControlAvailability.Unavailable("This lens can't zoom.")
                } else {
                    ControlAvailability.Available("${lens.zoomRatioRange.min}x-${lens.zoomRatioRange.max}x")
                }
            }

            ProControlId.FLASH_MODE -> {
                val mode = if (runtimeState.isVideoMode) CaptureMode.VIDEO else CaptureMode.PHOTO
                if (FlashSetting.choices(lens, mode).isEmpty()) {
                    ControlAvailability.Unavailable("The ${lens.label} lens has no light for this.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.CAPTURE_FORMAT -> {
                if (runtimeState.isVideoMode) return ControlAvailability.Unavailable("Only for photos.", "Photos only")
                val formats = buildList {
                    add("JPEG")
                    if (lens.supportsRawSensor) add("RAW")
                }.joinToString("/")
                ControlAvailability.Available(formats)
            }

            ProControlId.SHARPENING -> {
                if (!lens.supportsEdgeMode) {
                    ControlAvailability.AutoOnly("SW", "This camera sharpens by itself. The look adds its own sharpening.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.NOISE_REDUCTION -> {
                if (!lens.supportsNoiseReductionMode) {
                    ControlAvailability.AutoOnly("AUTO", "This camera only reduces noise by itself.")
                } else {
                    ControlAvailability.Available()
                }
            }

            ProControlId.HDR_BRACKETING,
            ProControlId.NIGHT_MULTI_FRAME,
            ProControlId.BURST_CAPTURE -> {
                when {
                    runtimeState.isVideoMode -> ControlAvailability.Unavailable("Only for photos.", "Photos only")
                    runtimeState.isNightMode ->
                        ControlAvailability.Unavailable("Night already joins four photos into one.", "In Photo")
                    else -> ControlAvailability.Available()
                }
            }

            ProControlId.DATE_STAMP,
            ProControlId.HIGHLIGHT_SHADOW_RECOVERY -> {
                if (runtimeState.isVideoMode) ControlAvailability.Unavailable("Only for photos.", "Photos only")
                else ControlAvailability.Available()
            }

            ProControlId.FOCUS_PEAKING,
            ProControlId.ASPECT_RATIO,
            ProControlId.FILM_PROFILE,
            ProControlId.FILM_STRENGTH,
            ProControlId.GRID_OVERLAY,
            ProControlId.HORIZON_LEVEL,
            ProControlId.LIVE_HISTOGRAM,
            ProControlId.ZEBRA_STRIPES,
            ProControlId.SHUTTER_TIMER,
            ProControlId.VIDEO_RECORDING,
            ProControlId.MIRROR_FRONT_CAMERA -> ControlAvailability.Available()
        }
    }

    private fun resolveModeBadge(
        id: ProControlId,
        availability: ControlAvailability,
        runtimeState: ProControlRuntimeState
    ): String {
        if (availability is ControlAvailability.Unavailable) return "N/A"
        if (availability is ControlAvailability.AutoOnly) return availability.badge
        return when (id) {
            ProControlId.ISO, ProControlId.SHUTTER_SPEED ->
                if (runtimeState.isManualExposureActive) "MAN" else "AUTO"
            ProControlId.MANUAL_FOCUS_DISTANCE ->
                if (runtimeState.isManualFocusActive) "MF" else "AUTO"
            ProControlId.WB_KELVIN, ProControlId.WB_TINT ->
                if (runtimeState.isManualKelvinWbActive) "MAN" else "AUTO"
            else -> ""
        }
    }
}
