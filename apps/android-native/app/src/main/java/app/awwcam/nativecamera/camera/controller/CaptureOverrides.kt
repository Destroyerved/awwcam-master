package app.awwcam.nativecamera.camera.controller

import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.params.RggbChannelVector
import app.awwcam.nativecamera.camera.capabilities.LensCapability

/** Somewhere Camera2 request values can be written: a CameraX options bundle or a raw request. */
interface CaptureRequestSink {
    fun <T : Any> set(key: CaptureRequest.Key<T>, value: T)
}

/**
 * The Camera2 values the user's settings force, and nothing else.
 *
 * CameraX treats interop options as absolute: they win over the values it needs
 * for its own work. Forcing "AE on" cancels the flash modes, and forcing
 * continuous AF cancels tap-to-focus. A field therefore stays null, leaving
 * CameraX (or the request template) in charge, unless the user picked something
 * that differs from the automatic behaviour.
 */
data class CaptureOverrides(
    val aeMode: Int? = null,
    val iso: Int? = null,
    val exposureTimeNs: Long? = null,
    val aeLocked: Boolean? = null,
    val afMode: Int? = null,
    val focusDistance: Float? = null,
    val awbMode: Int? = null,
    val kelvin: Int? = null,
    val tint: Float? = null,
    val edgeMode: Int? = null,
    val noiseReductionMode: Int? = null
) {
    fun writeTo(sink: CaptureRequestSink) {
        aeMode?.let { sink.set(CaptureRequest.CONTROL_AE_MODE, it) }
        iso?.let { sink.set(CaptureRequest.SENSOR_SENSITIVITY, it) }
        exposureTimeNs?.let { sink.set(CaptureRequest.SENSOR_EXPOSURE_TIME, it) }
        aeLocked?.let { sink.set(CaptureRequest.CONTROL_AE_LOCK, it) }
        afMode?.let { sink.set(CaptureRequest.CONTROL_AF_MODE, it) }
        focusDistance?.let { sink.set(CaptureRequest.LENS_FOCUS_DISTANCE, it) }
        awbMode?.let { sink.set(CaptureRequest.CONTROL_AWB_MODE, it) }
        kelvin?.let {
            sink.set(
                CaptureRequest.COLOR_CORRECTION_MODE,
                CaptureRequest.COLOR_CORRECTION_MODE_TRANSFORM_MATRIX
            )
            val gains = CaptureMath.whiteBalanceGains(it, tint ?: 0f)
            sink.set(
                CaptureRequest.COLOR_CORRECTION_GAINS,
                RggbChannelVector(gains.red, gains.green, gains.green, gains.blue)
            )
        }
        edgeMode?.let { sink.set(CaptureRequest.EDGE_MODE, it) }
        noiseReductionMode?.let { sink.set(CaptureRequest.NOISE_REDUCTION_MODE, it) }
    }

    companion object {
        fun isManualExposure(params: ActiveCameraParameters, lens: LensCapability?): Boolean =
            lens?.supportsManualExposure == true &&
                lens.isoRange != null &&
                lens.exposureTimeNsRange != null &&
                params.manualIso != null &&
                params.manualExposureTimeNs != null

        fun from(params: ActiveCameraParameters, lens: LensCapability?): CaptureOverrides {
            var result = CaptureOverrides()

            if (isManualExposure(params, lens)) {
                val isoRange = lens!!.isoRange!!
                val exposureRange = lens.exposureTimeNsRange!!
                result = result.copy(
                    aeMode = CaptureRequest.CONTROL_AE_MODE_OFF,
                    iso = params.manualIso!!.coerceIn(isoRange.min, isoRange.max),
                    exposureTimeNs = params.manualExposureTimeNs!!
                        .coerceIn(exposureRange.min, exposureRange.max)
                )
            } else if (params.aeLocked) {
                result = result.copy(aeLocked = true)
            }

            if (lens?.supportsManualFocus == true &&
                params.focusMode == FocusModeSetting.MANUAL &&
                params.manualFocusDiopters != null
            ) {
                result = result.copy(
                    afMode = CaptureRequest.CONTROL_AF_MODE_OFF,
                    focusDistance = params.manualFocusDiopters
                        .coerceIn(0f, lens.minFocusDistanceDiopters ?: 10f)
                )
            } else if (params.focusMode == FocusModeSetting.AUTO &&
                lens?.supportedAfModes?.contains(CaptureRequest.CONTROL_AF_MODE_AUTO) != false
            ) {
                result = result.copy(afMode = CaptureRequest.CONTROL_AF_MODE_AUTO)
            }

            if (params.wbPreset == WhiteBalancePreset.MANUAL_KELVIN) {
                if (lens?.supportsKelvinWhiteBalance == true) {
                    result = result.copy(
                        awbMode = CaptureRequest.CONTROL_AWB_MODE_OFF,
                        kelvin = params.manualKelvin,
                        tint = params.manualTint
                    )
                }
            } else if (params.wbPreset != WhiteBalancePreset.AUTO &&
                lens?.supportedAwbModes?.contains(params.wbPreset.awbMode) != false
            ) {
                result = result.copy(awbMode = params.wbPreset.awbMode)
            }

            // FAST is what the preview uses by default. Forcing it would also downgrade
            // still photos, whose template asks for HIGH_QUALITY processing.
            if (lens?.supportsEdgeMode == true && params.sharpeningMode != CaptureRequest.EDGE_MODE_FAST) {
                result = result.copy(edgeMode = params.sharpeningMode)
            }
            if (lens?.supportsNoiseReductionMode == true &&
                params.noiseReductionMode != CaptureRequest.NOISE_REDUCTION_MODE_FAST
            ) {
                result = result.copy(noiseReductionMode = params.noiseReductionMode)
            }
            return result
        }
    }
}
