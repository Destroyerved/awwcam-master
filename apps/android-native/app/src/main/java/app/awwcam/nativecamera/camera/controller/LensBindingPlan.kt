package app.awwcam.nativecamera.camera.controller

import app.awwcam.nativecamera.camera.capabilities.LensCapability
import app.awwcam.nativecamera.camera.capabilities.LensFacing

/**
 * One concrete CameraX/Camera2 bind attempt for a selected lens.
 *
 * [cameraId] is the Camera2 camera ID that CameraSelector should match. It is the logical
 * parent for a physical lens and the standalone camera ID otherwise. [physicalCameraId] is
 * routed through Camera2Interop session options when non-null. A null [cameraId] is a
 * facing-only fallback selector.
 */
data class LensBindingAttempt(
    val cameraId: String?,
    val physicalCameraId: String?,
    val facing: LensFacing,
    val label: String
)

data class LensBindingPlan(
    val lens: LensCapability?,
    val attempts: List<LensBindingAttempt>
)

object LensBindingPlanner {
    const val PHYSICAL_CAMERA_MIN_API = 28

    /** The phone's combined camera, used when a single lens cannot be opened on its own. */
    const val LOGICAL_PARENT = "logical-parent"

    fun buildPlan(lens: LensCapability?, sdkInt: Int): LensBindingPlan {
        if (lens == null) {
            return LensBindingPlan(
                lens = null,
                attempts = listOf(
                    LensBindingAttempt(
                        cameraId = null,
                        physicalCameraId = null,
                        facing = LensFacing.BACK,
                        label = "default-back"
                    )
                )
            )
        }

        val logicalId = lens.logicalCameraId.ifBlank { lens.id }
        val attempts = mutableListOf<LensBindingAttempt>()

        if (lens.isPhysical &&
            sdkInt >= PHYSICAL_CAMERA_MIN_API &&
            lens.id.isNotBlank() &&
            lens.id != logicalId
        ) {
            attempts.add(
                LensBindingAttempt(
                    cameraId = logicalId,
                    physicalCameraId = lens.id,
                    facing = lens.facing,
                    label = "physical"
                )
            )
        }

        val exactCameraId = if (lens.isPhysical) logicalId else lens.id.ifBlank { logicalId }
        attempts.add(
            LensBindingAttempt(
                cameraId = exactCameraId,
                physicalCameraId = null,
                facing = lens.facing,
                label = if (lens.isPhysical) LOGICAL_PARENT else "camera"
            )
        )
        attempts.add(
            LensBindingAttempt(
                cameraId = null,
                physicalCameraId = null,
                facing = lens.facing,
                label = "facing-fallback"
            )
        )

        return LensBindingPlan(lens = lens, attempts = attempts)
    }

    /**
     * Target used for direct Camera2 sessions such as RAW/DNG capture. This intentionally
     * mirrors the first CameraX bind attempt (physical route, then exact camera).
     */
    fun primaryCaptureTarget(lens: LensCapability, sdkInt: Int): LensBindingAttempt =
        buildPlan(lens, sdkInt).attempts.first()
}
