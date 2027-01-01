package app.awwcam.nativecamera.imaging.gl

import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.view.Surface
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceRequest
import androidx.core.content.ContextCompat
import app.awwcam.nativecamera.camera.controller.ViewfinderGeometry
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import java.util.concurrent.atomic.AtomicReference
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Real-time OpenGL ES 3.0 viewfinder surface implementing CameraX [Preview.SurfaceProvider].
 * Renders the camera stream through [FilmShaderProgram] with live film stock grading,
 * strength mix, focus peaking edge highlight, and zebra overexposure stripes.
 */
class LiveFilmPreviewView(context: Context) : GLSurfaceView(context) {

    private val renderer = LiveFilmGlRenderer(this)

    val surfaceProvider: Preview.SurfaceProvider = Preview.SurfaceProvider { request ->
        renderer.attachSurfaceRequest(request)
    }

    init {
        setEGLContextClientVersion(3)
        setRenderer(renderer)
        renderMode = RENDERMODE_WHEN_DIRTY
        preserveEGLContextOnPause = true
    }

    fun updateRenderParams(
        profile: FilmProfile?,
        recipe: EditRecipe,
        focusPeakingEnabled: Boolean,
        zebraEnabled: Boolean
    ) {
        if (renderer.updateParams(profile, recipe, focusPeakingEnabled, zebraEnabled)) {
            requestRender()
        }
    }

    fun releaseResources() {
        queueEvent { renderer.releaseGl() }
    }

    private class LiveFilmGlRenderer(
        private val view: GLSurfaceView
    ) : Renderer {

        private val activeProfile = AtomicReference<FilmProfile?>(null)
        private val activeRecipe = AtomicReference(EditRecipe())
        @Volatile private var focusPeaking = false
        @Volatile private var zebra = false

        private val film = FilmOesRenderer()
        private var cameraTexture = 0
        private var surfaceTexture: SurfaceTexture? = null
        private var cameraSurface: Surface? = null
        private val pendingRequest = AtomicReference<SurfaceRequest?>(null)

        private var viewWidth = 1080
        private var viewHeight = 1440
        private var gradeWidth = 0
        private var gradeHeight = 0
        private var bufferWidth = 0
        private var bufferHeight = 0

        private val streamMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
        private val cropMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
        private val cameraMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }

        fun updateParams(
            profile: FilmProfile?,
            recipe: EditRecipe,
            focusPeakingEnabled: Boolean,
            zebraEnabled: Boolean
        ): Boolean {
            val previousProfile = activeProfile.getAndSet(profile)
            val previousRecipe = activeRecipe.getAndSet(recipe)
            val changed = previousProfile != profile ||
                previousRecipe != recipe ||
                focusPeaking != focusPeakingEnabled ||
                zebra != zebraEnabled
            focusPeaking = focusPeakingEnabled
            zebra = zebraEnabled
            return changed
        }

        fun attachSurfaceRequest(request: SurfaceRequest) {
            pendingRequest.set(request)
            view.queueEvent {
                provideSurfaceToPendingRequest()
            }
        }

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            // onSurfaceCreated can fire again after context loss; release the old
            // SurfaceTexture and GL objects instead of leaking them.
            releaseGlObjects()

            cameraTexture = FilmOesRenderer.createCameraTexture()
            surfaceTexture = SurfaceTexture(cameraTexture).apply {
                setOnFrameAvailableListener {
                    view.requestRender()
                }
            }
            film.create()

            provideSurfaceToPendingRequest()
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            viewWidth = width.coerceAtLeast(1)
            viewHeight = height.coerceAtLeast(1)
            // Half resolution keeps the viewfinder at full frame rate; small ones keep more.
            // Both sides scale together, or grain would be stretched in wide formats.
            val scale = (360f / min(viewWidth, viewHeight)).coerceAtLeast(0.5f)
                .coerceAtMost(min(1f, 1440f / max(viewWidth, viewHeight)))
            gradeWidth = (viewWidth * scale).roundToInt().coerceAtLeast(1)
            gradeHeight = (viewHeight * scale).roundToInt().coerceAtLeast(1)
        }

        override fun onDrawFrame(gl: GL10?) {
            val st = surfaceTexture ?: return
            runCatching {
                st.updateTexImage()
                st.getTransformMatrix(streamMatrix)
            }
            // Crop the camera picture to the shape of the view instead of stretching it.
            ViewfinderGeometry.centerCropMatrix(
                contentAspect = ViewfinderGeometry.uprightStreamAspect(bufferWidth, bufferHeight, streamMatrix),
                viewAspect = viewWidth.toFloat() / viewHeight,
                out = cropMatrix
            )
            Matrix.multiplyMM(cameraMatrix, 0, streamMatrix, 0, cropMatrix, 0)

            val profile = activeProfile.get()
            if (profile != null && gradeWidth > 0) film.setGradeSize(gradeWidth, gradeHeight, profile)
            if (profile == null || !film.isReady) {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
                GLES30.glViewport(0, 0, viewWidth, viewHeight)
                GLES30.glClearColor(0.039f, 0.039f, 0.039f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
                return
            }
            film.draw(
                cameraTexture = cameraTexture,
                cameraMatrix = cameraMatrix,
                width = viewWidth,
                height = viewHeight,
                profile = profile,
                recipe = activeRecipe.get(),
                focusPeaking = focusPeaking,
                zebra = zebra
            )
        }

        private fun provideSurfaceToPendingRequest() {
            val request = pendingRequest.get() ?: return
            // Do not consume the request until both a SurfaceTexture and GL
            // object exist. Consuming it early (e.g. before onSurfaceCreated)
            // permanently drops the preview surface request -> black viewfinder.
            val st = surfaceTexture ?: return
            pendingRequest.compareAndSet(request, null)
            val res = request.resolution
            st.setDefaultBufferSize(res.width, res.height)
            bufferWidth = res.width
            bufferHeight = res.height
            cameraSurface?.release()
            val newSurface = Surface(st)
            cameraSurface = newSurface
            request.provideSurface(
                newSurface,
                ContextCompat.getMainExecutor(view.context)
            ) {
                newSurface.release()
            }
        }

        fun releaseGl() {
            releaseGlObjects()
        }

        private fun releaseGlObjects() {
            cameraSurface?.release()
            cameraSurface = null
            surfaceTexture?.release()
            surfaceTexture = null
            if (cameraTexture != 0) {
                GLES30.glDeleteTextures(1, intArrayOf(cameraTexture), 0)
                cameraTexture = 0
            }
            film.release()
        }
    }
}
