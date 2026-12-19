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

        private var oesTexId = 0
        private var surfaceTexture: SurfaceTexture? = null
        private var cameraSurface: Surface? = null
        private val pendingRequest = AtomicReference<SurfaceRequest?>(null)

        private var prog1 = 0
        private var prog2 = 0
        private var prog3 = 0
        private var pass1Uniforms: UniformCache? = null
        private var pass2Uniforms: UniformCache? = null
        private var pass3Uniforms: UniformCache? = null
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
            pass1Uniforms = UniformCache(prog1)
            pass2Uniforms = UniformCache(prog2)
            pass3Uniforms = UniformCache(prog3)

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
            val u1 = pass1Uniforms
            val u2 = pass2Uniforms
            val u3 = pass3Uniforms
            if (profile == null || prog1 == 0 || prog2 == 0 || prog3 == 0 ||
                u1 == null || u2 == null || u3 == null || fboWidth == 0
            ) {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
                GLES30.glViewport(0, 0, viewWidth, viewHeight)
                GLES30.glClearColor(0.039f, 0.039f, 0.039f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
                return
            }

            val strength = recipe.filmStrength.coerceIn(0f, 1f)
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])
            val blurWidth = (fboWidth / 2).coerceAtLeast(1)
            val blurHeight = (fboHeight / 2).coerceAtLeast(1)

            // Pass 1 -> FBO 0 (intermediate grading resolution for high 60fps performance)
            GLES30.glViewport(0, 0, fboWidth, fboHeight)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
            GLES30.glUseProgram(prog1)
            FilmEglRenderer.bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
            GLES30.glUniform1i(u1["uSourceTex"], 0)
            FilmEglRenderer.bindPass1Uniforms(u1, oesMatrix, fboWidth, fboHeight, profile, recipe, strength)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            // Pass 2 -> Glow blur at quarter resolution (half of the intermediate FBO)
            val needGlow = (profile.halation.strength * strength > 0.0001f) ||
                (profile.bloom.strength * strength > 0.0001f)
            if (needGlow) {
                val radius = max(profile.halation.radius, profile.bloom.radius).coerceIn(1f, 16f) * 0.5f
                GLES30.glViewport(0, 0, blurWidth, blurHeight)
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
                GLES30.glUseProgram(prog2)
                FilmEglRenderer.bindQuadAttribs()
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[1])
                GLES30.glUniform1i(u2["uMaskTex"], 0)
                FilmEglRenderer.bindPass2Uniforms(u2, identityMatrix, 1f / fboWidth, 0f, radius)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[2])
                FilmEglRenderer.bindPass2Uniforms(u2, identityMatrix, 0f, 1f / fboHeight, radius)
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
            GLES30.glUniform1i(u3["uOrigTex"], 0)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            GLES30.glUniform1i(u3["uGradedTex"], 1)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[3])
            GLES30.glUniform1i(u3["uGlowTex"], 2)

            FilmEglRenderer.bindPass3Uniforms(
                uniforms = u3,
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
            val blurW = (w / 2).coerceAtLeast(1)
            val blurH = (h / 2).coerceAtLeast(1)
            FilmEglRenderer.allocateTexture(texIds[0], w, h)
            FilmEglRenderer.allocateTexture(texIds[1], w, h)
            FilmEglRenderer.allocateTexture(texIds[2], blurW, blurH)
            FilmEglRenderer.allocateTexture(texIds[3], blurW, blurH)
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
            releaseGlObjects()
        }

        private fun releaseGlObjects() {
            cameraSurface?.release()
            cameraSurface = null
            surfaceTexture?.release()
            surfaceTexture = null
            if (oesTexId != 0) {
                GLES30.glDeleteTextures(1, intArrayOf(oesTexId), 0)
                oesTexId = 0
            }
            if (texIds.any { it != 0 }) {
                GLES30.glDeleteTextures(4, texIds, 0)
                texIds.fill(0)
            }
            if (fbos.any { it != 0 }) {
                GLES30.glDeleteFramebuffers(3, fbos, 0)
                fbos.fill(0)
            }
            if (vbo[0] != 0) {
                GLES30.glDeleteBuffers(1, vbo, 0)
                vbo[0] = 0
            }
            if (prog1 != 0) GLES30.glDeleteProgram(prog1)
            if (prog2 != 0) GLES30.glDeleteProgram(prog2)
            if (prog3 != 0) GLES30.glDeleteProgram(prog3)
            prog1 = 0
            prog2 = 0
            prog3 = 0
            pass1Uniforms = null
            pass2Uniforms = null
            pass3Uniforms = null
            fboWidth = 0
            fboHeight = 0
        }
    }
}
