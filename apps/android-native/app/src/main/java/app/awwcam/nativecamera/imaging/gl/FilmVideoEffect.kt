package app.awwcam.nativecamera.imaging.gl

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES30
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface
import androidx.camera.core.CameraEffect
import androidx.camera.core.ProcessingException
import androidx.camera.core.SurfaceOutput
import androidx.camera.core.SurfaceProcessor
import androidx.camera.core.SurfaceRequest
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import java.util.concurrent.Executor

/**
 * Burns the selected film into recorded video. CameraX sends the camera frames
 * here, and the graded frames go straight to the video encoder.
 */
class FilmVideoEffect private constructor(
    private val processor: FilmVideoProcessor
) : CameraEffect(
    VIDEO_CAPTURE,
    processor.executor,
    processor,
    { error -> Log.e(FILM_VIDEO_TAG, "Film video effect failed", error) }
) {
    constructor() : this(FilmVideoProcessor())

    fun setFilm(profile: FilmProfile?, recipe: EditRecipe) = processor.setFilm(profile, recipe)

    /** Call only after the camera has been unbound. */
    fun release() = processor.release()
}

private const val FILM_VIDEO_TAG = "FilmVideoEffect"

internal class FilmVideoProcessor : SurfaceProcessor {

    private class Film(val profile: FilmProfile?, val recipe: EditRecipe)

    private val thread = HandlerThread("AwwcamFilmVideo").apply { start() }
    private val handler = Handler(thread.looper)

    // CameraX can still report closed surfaces after release(), when the thread is gone.
    val executor = Executor { task -> if (!handler.post(task)) task.run() }

    @Volatile
    private var film = Film(null, EditRecipe())

    // Everything below belongs to the GL thread.
    private var display: EGLDisplay = EGL14.EGL_NO_DISPLAY
    private var context: EGLContext = EGL14.EGL_NO_CONTEXT
    private var config: EGLConfig? = null
    private var idleSurface: EGLSurface = EGL14.EGL_NO_SURFACE
    private val renderer = FilmOesRenderer()
    private val outputs = LinkedHashMap<SurfaceOutput, EGLSurface>()
    private var cameraTexture = 0
    private var input: SurfaceTexture? = null
    private val cameraMatrix = FloatArray(16)
    private val outputMatrix = FloatArray(16)

    fun setFilm(profile: FilmProfile?, recipe: EditRecipe) {
        film = Film(profile, recipe)
    }

    override fun onInputSurface(request: SurfaceRequest) {
        orReport({ request.willNotProvideSurface() }) { ensureGl() }
        val texture = FilmOesRenderer.createCameraTexture()
        val surfaceTexture = SurfaceTexture(texture).apply {
            setDefaultBufferSize(request.resolution.width, request.resolution.height)
            setOnFrameAvailableListener({ frame -> if (frame === input) drawFrame(frame) }, handler)
        }
        val surface = Surface(surfaceTexture)
        cameraTexture = texture
        input = surfaceTexture
        request.provideSurface(surface, executor) {
            if (input === surfaceTexture) input = null
            surfaceTexture.setOnFrameAvailableListener(null)
            surfaceTexture.release()
            surface.release()
            if (context != EGL14.EGL_NO_CONTEXT) {
                makeCurrent(idleSurface)
                GLES30.glDeleteTextures(1, intArrayOf(texture), 0)
            }
        }
    }

    override fun onOutputSurface(output: SurfaceOutput) {
        orReport({ output.close() }) {
            ensureGl()
            val surface = output.getSurface(executor) {
                outputs.remove(output)?.let(::destroySurface)
                output.close()
            }
            val eglSurface = EGL14.eglCreateWindowSurface(
                display, config, surface, intArrayOf(EGL14.EGL_NONE), 0
            )
            check(eglSurface != EGL14.EGL_NO_SURFACE) { "No EGL surface for the video encoder" }
            // The encoder takes no frames between clips. Replace the waiting frame then: blocking
            // this thread would keep the encoder from closing and the next clip without picture.
            if (EGL14.eglMakeCurrent(display, eglSurface, eglSurface, context)) {
                EGL14.eglSwapInterval(display, 0)
            }
            makeCurrent(idleSurface)
            outputs[output] = eglSurface
        }
    }

    fun release() {
        executor.execute {
            input = null
            outputs.keys.toList().forEach { output ->
                outputs.remove(output)?.let(::destroySurface)
                output.close()
            }
            if (display != EGL14.EGL_NO_DISPLAY) {
                if (idleSurface != EGL14.EGL_NO_SURFACE) {
                    makeCurrent(idleSurface)
                    renderer.release()
                }
                EGL14.eglMakeCurrent(
                    display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT
                )
                if (idleSurface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, idleSurface)
                if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
                EGL14.eglTerminate(display)
            }
            idleSurface = EGL14.EGL_NO_SURFACE
            context = EGL14.EGL_NO_CONTEXT
            display = EGL14.EGL_NO_DISPLAY
            thread.quitSafely()
        }
    }

    private fun drawFrame(frame: SurfaceTexture) {
        makeCurrent(idleSurface)
        frame.updateTexImage()
        val current = film
        val profile = current.profile ?: return
        frame.getTransformMatrix(cameraMatrix)
        for ((output, surface) in outputs) {
            val size = output.size
            // Applies the crop and rotation the recording needs.
            output.updateTransformMatrix(outputMatrix, cameraMatrix)
            // The encoder can drop its surface at any moment while a clip is ending.
            if (!EGL14.eglMakeCurrent(display, surface, surface, context)) continue
            renderer.setGradeSize(size.width, size.height, profile)
            renderer.draw(cameraTexture, outputMatrix, size.width, size.height, profile, current.recipe)
            EGLExt.eglPresentationTimeANDROID(display, surface, frame.timestamp)
            EGL14.eglSwapBuffers(display, surface)
        }
    }

    /** CameraX handles a [ProcessingException]; anything else would crash the app. */
    private inline fun orReport(cleanUp: () -> Unit, block: () -> Unit) {
        try {
            block()
        } catch (error: IllegalStateException) {
            Log.e(FILM_VIDEO_TAG, "Cannot render film into video", error)
            cleanUp()
            throw ProcessingException()
        }
    }

    private fun ensureGl() {
        if (context != EGL14.EGL_NO_CONTEXT) {
            makeCurrent(idleSurface)
            return
        }
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        val version = IntArray(2)
        check(EGL14.eglInitialize(display, version, 0, version, 1)) { "EGL is unavailable" }

        val attributes = intArrayOf(
            EGL14.EGL_RENDERABLE_TYPE, EGLExt.EGL_OPENGL_ES3_BIT_KHR,
            EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT or EGL14.EGL_PBUFFER_BIT,
            EGL14.EGL_RED_SIZE, 8,
            EGL14.EGL_GREEN_SIZE, 8,
            EGL14.EGL_BLUE_SIZE, 8,
            EGL_RECORDABLE_ANDROID, 1,
            EGL14.EGL_NONE
        )
        val configs = arrayOfNulls<EGLConfig>(1)
        val found = IntArray(1)
        check(
            EGL14.eglChooseConfig(display, attributes, 0, configs, 0, 1, found, 0) && found[0] > 0
        ) { "No recordable OpenGL ES 3 configuration" }
        config = configs[0]

        context = EGL14.eglCreateContext(
            display, config, EGL14.EGL_NO_CONTEXT,
            intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0
        )
        check(context != EGL14.EGL_NO_CONTEXT) { "Could not create an OpenGL ES 3 context" }
        idleSurface = EGL14.eglCreatePbufferSurface(
            display, config, intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0
        )
        makeCurrent(idleSurface)
        renderer.create()
    }

    private fun makeCurrent(surface: EGLSurface) {
        check(EGL14.eglMakeCurrent(display, surface, surface, context)) { "EGL surface was lost" }
    }

    private fun destroySurface(surface: EGLSurface) {
        // A surface must not be current while it is destroyed.
        makeCurrent(idleSurface)
        EGL14.eglDestroySurface(display, surface)
    }

    private companion object {
        const val EGL_RECORDABLE_ANDROID = 0x3142
    }
}
