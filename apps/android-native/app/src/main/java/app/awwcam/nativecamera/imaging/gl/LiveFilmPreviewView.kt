package app.awwcam.nativecamera.imaging.gl

import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.GLES11Ext
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.view.Surface
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceRequest
import androidx.core.content.ContextCompat
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicReference
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.max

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
        renderer.updateParams(profile, recipe, focusPeakingEnabled, zebraEnabled)
        requestRender()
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

        private var oesTexId = 0
        private var surfaceTexture: SurfaceTexture? = null
        private var cameraSurface: Surface? = null
        private val pendingRequest = AtomicReference<SurfaceRequest?>(null)

        private var prog1 = 0
        private var prog2 = 0
        private var prog3 = 0
        private val texIds = IntArray(4) // 0=graded, 1=masks, 2=blurH, 3=glow
        private val fbos = IntArray(3)
        private val vbo = IntArray(1)

        private var viewWidth = 1080
        private var viewHeight = 1440
        private var fboWidth = 0
        private var fboHeight = 0

        private val oesMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
        private val identityMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
        private val quadCoords = floatArrayOf(
            -1f, -1f, 0f, 0f,
            1f, -1f, 1f, 0f,
            -1f, 1f, 0f, 1f,
            1f, 1f, 1f, 1f
        )

        fun updateParams(
            profile: FilmProfile?,
            recipe: EditRecipe,
            focusPeakingEnabled: Boolean,
            zebraEnabled: Boolean
        ) {
            activeProfile.set(profile)
            activeRecipe.set(recipe)
            focusPeaking = focusPeakingEnabled
            zebra = zebraEnabled
        }

        fun attachSurfaceRequest(request: SurfaceRequest) {
            pendingRequest.set(request)
            view.queueEvent {
                provideSurfaceToPendingRequest()
            }
        }

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            val oesArr = IntArray(1)
            GLES30.glGenTextures(1, oesArr, 0)
            oesTexId = oesArr[0]
            GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
            GLES30.glTexParameteri(
                GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
                GLES30.GL_TEXTURE_MIN_FILTER,
                GLES30.GL_LINEAR
            )
            GLES30.glTexParameteri(
                GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
                GLES30.GL_TEXTURE_MAG_FILTER,
                GLES30.GL_LINEAR
            )
            GLES30.glTexParameteri(
                GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
                GLES30.GL_TEXTURE_WRAP_S,
                GLES30.GL_CLAMP_TO_EDGE
            )
            GLES30.glTexParameteri(
                GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
                GLES30.GL_TEXTURE_WRAP_T,
                GLES30.GL_CLAMP_TO_EDGE
            )

            surfaceTexture = SurfaceTexture(oesTexId).apply {
                setOnFrameAvailableListener {
                    view.requestRender()
                }
            }

            prog1 = FilmShaderProgram.compileProgram(
                FilmShaderProgram.VERTEX_SHADER,
                FilmShaderProgram.PASS1_GRADE_OES_FRAG
            )
            prog2 = FilmShaderProgram.compileProgram(
                FilmShaderProgram.VERTEX_SHADER,
                FilmShaderProgram.PASS2_BLUR_FRAG
            )
            prog3 = FilmShaderProgram.compileProgram(
                FilmShaderProgram.VERTEX_SHADER,
                FilmShaderProgram.PASS3_COMPOSITE_OES_FRAG
            )

            GLES30.glGenTextures(4, texIds, 0)
            GLES30.glGenFramebuffers(3, fbos, 0)
            GLES30.glGenBuffers(1, vbo, 0)

            val buf = ByteBuffer
                .allocateDirect(quadCoords.size * 4)
                .order(ByteOrder.nativeOrder())
                .asFloatBuffer()
                .put(quadCoords)
            buf.position(0)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, quadCoords.size * 4, buf, GLES30.GL_STATIC_DRAW)

            provideSurfaceToPendingRequest()
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            viewWidth = width.coerceAtLeast(1)
            viewHeight = height.coerceAtLeast(1)
            allocateIntermediateFbos(
                (viewWidth / 2).coerceIn(360, 1080),
                (viewHeight / 2).coerceIn(480, 1440)
            )
        }

        override fun onDrawFrame(gl: GL10?) {
            val st = surfaceTexture ?: return
            runCatching {
                st.updateTexImage()
                st.getTransformMatrix(oesMatrix)
            }

            val profile = activeProfile.get()
            val recipe = activeRecipe.get()
            if (profile == null || prog1 == 0 || prog2 == 0 || prog3 == 0 || fboWidth == 0) {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
                GLES30.glViewport(0, 0, viewWidth, viewHeight)
                GLES30.glClearColor(0.039f, 0.039f, 0.039f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
                return
            }

            val strength = recipe.filmStrength.coerceIn(0f, 1f)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])

            // Pass 1 -> FBO 0 (intermediate grading resolution for high 60fps performance)
            GLES30.glViewport(0, 0, fboWidth, fboHeight)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
            GLES30.glUseProgram(prog1)
            FilmEglRenderer.bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog1, "uSourceTex"), 0)
            FilmEglRenderer.bindPass1Uniforms(prog1, oesMatrix, fboWidth, fboHeight, profile, recipe, strength)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            // Pass 2 -> Glow blur
            val needGlow = (profile.halation.strength * strength > 0.0001f) ||
                (profile.bloom.strength * strength > 0.0001f)
            if (needGlow) {
                val radius = max(profile.halation.radius, profile.bloom.radius).coerceIn(1f, 16f) * 0.5f
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
                GLES30.glUseProgram(prog2)
                FilmEglRenderer.bindQuadAttribs()
                GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(prog2, "uTexMatrix"), 1, false, identityMatrix, 0)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[1])
                GLES30.glUniform1i(GLES30.glGetUniformLocation(prog2, "uMaskTex"), 0)
                GLES30.glUniform2f(GLES30.glGetUniformLocation(prog2, "uDirection"), 1f / fboWidth, 0f)
                GLES30.glUniform1f(GLES30.glGetUniformLocation(prog2, "uRadius"), radius)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[2])
                GLES30.glUniform2f(GLES30.glGetUniformLocation(prog2, "uDirection"), 0f, 1f / fboHeight)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
            } else {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glClearColor(0f, 0f, 0f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
            }

            // Pass 3 -> Screen
            GLES30.glViewport(0, 0, viewWidth, viewHeight)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glUseProgram(prog3)
            FilmEglRenderer.bindQuadAttribs()

            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uOrigTex"), 0)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uGradedTex"), 1)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[3])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uGlowTex"), 2)

            FilmEglRenderer.bindPass3Uniforms(
                program = prog3,
                texMatrix = identityMatrix,
                origTexMatrix = oesMatrix,
                width = viewWidth,
                height = viewHeight,
                profile = profile,
                recipe = recipe,
                strength = strength,
                focusPeaking = focusPeaking,
                zebra = zebra
            )
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
        }

        private fun allocateIntermediateFbos(w: Int, h: Int) {
            fboWidth = w
            fboHeight = h
            for (i in 0..3) {
                FilmEglRenderer.allocateTexture(texIds[i], w, h)
            }
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[0], 0
            )
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT1,
                GLES30.GL_TEXTURE_2D, texIds[1], 0
            )
            GLES30.glDrawBuffers(2, intArrayOf(GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_COLOR_ATTACHMENT1), 0)

            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[2], 0
            )
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[3], 0
            )
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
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
            cameraSurface?.release()
            cameraSurface = null
            surfaceTexture?.release()
            surfaceTexture = null
            if (oesTexId != 0) GLES30.glDeleteTextures(1, intArrayOf(oesTexId), 0)
            GLES30.glDeleteTextures(4, texIds, 0)
            GLES30.glDeleteFramebuffers(3, fbos, 0)
            GLES30.glDeleteBuffers(1, vbo, 0)
            if (prog1 != 0) GLES30.glDeleteProgram(prog1)
            if (prog2 != 0) GLES30.glDeleteProgram(prog2)
            if (prog3 != 0) GLES30.glDeleteProgram(prog3)
        }
    }
}
