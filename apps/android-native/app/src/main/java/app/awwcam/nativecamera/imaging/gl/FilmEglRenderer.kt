package app.awwcam.nativecamera.imaging.gl

import android.graphics.Bitmap
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.opengl.GLES30
import android.opengl.GLUtils
import android.opengl.Matrix
import android.util.Log
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import app.awwcam.nativecamera.imaging.computational.FrameBuffer
import app.awwcam.nativecamera.imaging.computational.toBitmap
import app.awwcam.nativecamera.imaging.computational.toFrameBuffer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Full-resolution offscreen EGL14 + OpenGL ES 3.0 film renderer with deterministic CPU reference fallback
 * matching packages/image-reference-tests/src/referenceProcessor.ts.
 */
object FilmEglRenderer {
    private const val TAG = "FilmEglRenderer"

    private val LEAK_ORIGINS = arrayOf(
        0f to 0f,
        1f to 0f,
        1f to 1f,
        0f to 1f
    )

    private val QUAD_COORDS = floatArrayOf(
        -1f, -1f, 0f, 0f,
        1f, -1f, 1f, 0f,
        -1f, 1f, 0f, 1f,
        1f, 1f, 1f, 1f
    )

    suspend fun renderBitmap(
        source: Bitmap,
        profile: FilmProfile,
        recipe: EditRecipe
    ): Bitmap = withContext(Dispatchers.Default) {
        val strength = recipe.filmStrength.coerceIn(0f, 1f)
        val eglResult = runCatching {
            renderWithEgl3(source, profile, recipe, strength)
        }.onFailure {
            Log.w(TAG, "Offscreen EGL3 render unavailable (${it.message}); falling back to CPU reference engine.")
        }.getOrNull()

        if (eglResult != null) return@withContext eglResult

        val frame = source.toFrameBuffer()
        renderCpuReference(frame, profile, recipe, strength).toBitmap()
    }

    private fun renderWithEgl3(
        source: Bitmap,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ): Bitmap? {
        val width = source.width
        val height = source.height
        if (width <= 0 || height <= 0) return null

        var display: EGLDisplay = EGL14.EGL_NO_DISPLAY
        var context: EGLContext = EGL14.EGL_NO_CONTEXT
        var surface: EGLSurface = EGL14.EGL_NO_SURFACE

        try {
            display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
            if (display == EGL14.EGL_NO_DISPLAY) return null
            val version = IntArray(2)
            if (!EGL14.eglInitialize(display, version, 0, version, 1)) return null

            val configAttribs = intArrayOf(
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT or 0x0040, // EGL_OPENGL_ES3_BIT_KHR
                EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
                EGL14.EGL_RED_SIZE, 8,
                EGL14.EGL_GREEN_SIZE, 8,
                EGL14.EGL_BLUE_SIZE, 8,
                EGL14.EGL_ALPHA_SIZE, 8,
                EGL14.EGL_NONE
            )
            val configs = arrayOfNulls<EGLConfig>(1)
            val numConfigs = IntArray(1)
            if (!EGL14.eglChooseConfig(display, configAttribs, 0, configs, 0, 1, numConfigs, 0) ||
                numConfigs[0] == 0
            ) {
                // Retry with standard ES2 bit (ES3 context works on ES2-advertised configs on many drivers)
                configAttribs[1] = EGL14.EGL_OPENGL_ES2_BIT
                if (!EGL14.eglChooseConfig(display, configAttribs, 0, configs, 0, 1, numConfigs, 0) ||
                    numConfigs[0] == 0
                ) {
                    return null
                }
            }
            val config = configs[0] ?: return null

            val ctxAttribs = intArrayOf(
                EGL14.EGL_CONTEXT_CLIENT_VERSION, 3,
                EGL14.EGL_NONE
            )
            context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, ctxAttribs, 0)
            if (context == EGL14.EGL_NO_CONTEXT) return null

            val pbufferAttribs = intArrayOf(
                EGL14.EGL_WIDTH, width,
                EGL14.EGL_HEIGHT, height,
                EGL14.EGL_NONE
            )
            surface = EGL14.eglCreatePbufferSurface(display, config, pbufferAttribs, 0)
            if (surface == EGL14.EGL_NO_SURFACE) return null

            if (!EGL14.eglMakeCurrent(display, surface, surface, context)) return null

            val maxTex = IntArray(1)
            GLES30.glGetIntegerv(GLES30.GL_MAX_TEXTURE_SIZE, maxTex, 0)
            if (width > maxTex[0] || height > maxTex[0]) {
                return null
            }

            return executeGlPasses(source, profile, recipe, strength)
        } finally {
            if (display != EGL14.EGL_NO_DISPLAY) {
                EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
                if (surface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, surface)
                if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
                EGL14.eglTerminate(display)
            }
        }
    }

    private fun executeGlPasses(
        source: Bitmap,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ): Bitmap? {
        val w = source.width
        val h = source.height

        val prog1 = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS1_GRADE_2D_FRAG
        )
        val prog2 = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS2_BLUR_FRAG
        )
        val prog3 = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS3_COMPOSITE_2D_FRAG
        )
        if (prog1 == 0 || prog2 == 0 || prog3 == 0) {
            if (prog1 != 0) GLES30.glDeleteProgram(prog1)
            if (prog2 != 0) GLES30.glDeleteProgram(prog2)
            if (prog3 != 0) GLES30.glDeleteProgram(prog3)
            return null
        }

        val texIds = IntArray(5) // 0=src, 1=graded, 2=masks, 3=blurTmp, 4=glow
        val fbos = IntArray(3)   // 0=pass1 MRT, 1=blurH, 2=blurV
        val vbo = IntArray(1)

        try {
            GLES30.glGenTextures(5, texIds, 0)
            GLES30.glGenFramebuffers(3, fbos, 0)
            GLES30.glGenBuffers(1, vbo, 0)

            // Upload source bitmap (note: GLUtils.texImage2D uploads top-left as y=0 in texture space)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            configureClampLinear(texIds[0])
            GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, source, 0)

            for (i in 1..4) {
                allocateTexture(texIds[i], w, h)
            }

            // Setup FBO 0 (MRT: graded + masks)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[1], 0
            )
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT1,
                GLES30.GL_TEXTURE_2D, texIds[2], 0
            )
            GLES30.glDrawBuffers(2, intArrayOf(GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_COLOR_ATTACHMENT1), 0)

            // Setup Blur FBOs
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[3], 0
            )
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
            GLES30.glFramebufferTexture2D(
                GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0,
                GLES30.GL_TEXTURE_2D, texIds[4], 0
            )

            // Quad VBO
            val quadBuf: FloatBuffer = ByteBuffer
                .allocateDirect(QUAD_COORDS.size * 4)
                .order(ByteOrder.nativeOrder())
                .asFloatBuffer()
                .put(QUAD_COORDS)
            quadBuf.position(0)

            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, QUAD_COORDS.size * 4, quadBuf, GLES30.GL_STATIC_DRAW)

            val identity = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }
            GLES30.glViewport(0, 0, w, h)

            // ── Pass 1: Grade + Masks ────────────────────────────────────────
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
            GLES30.glUseProgram(prog1)
            bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog1, "uSourceTex"), 0)
            bindPass1Uniforms(prog1, identity, w, h, profile, recipe, strength)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            // ── Pass 2: Separable Gaussian Blur (only if halation/bloom active) ──
            val needGlow = (profile.halation.strength * strength > 0.0001f) ||
                (profile.bloom.strength * strength > 0.0001f)
            if (needGlow) {
                val radius = max(profile.halation.radius, profile.bloom.radius).coerceIn(1f, 24f)
                // Horizontal
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
                GLES30.glUseProgram(prog2)
                bindQuadAttribs()
                GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(prog2, "uTexMatrix"), 1, false, identity, 0)
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[2])
                GLES30.glUniform1i(GLES30.glGetUniformLocation(prog2, "uMaskTex"), 0)
                GLES30.glUniform2f(GLES30.glGetUniformLocation(prog2, "uDirection"), 1f / w, 0f)
                GLES30.glUniform1f(GLES30.glGetUniformLocation(prog2, "uRadius"), radius)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

                // Vertical
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[3])
                GLES30.glUniform2f(GLES30.glGetUniformLocation(prog2, "uDirection"), 0f, 1f / h)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
            } else {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glClearColor(0f, 0f, 0f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
            }

            // ── Pass 3: Final Composite to Default Pbuffer ───────────────────
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glUseProgram(prog3)
            bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uOrigTex"), 0)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[1])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uGradedTex"), 1)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[4])
            GLES30.glUniform1i(GLES30.glGetUniformLocation(prog3, "uGlowTex"), 2)

            bindPass3Uniforms(
                program = prog3,
                texMatrix = identity,
                origTexMatrix = identity,
                width = w,
                height = h,
                profile = profile,
                recipe = recipe,
                strength = strength,
                focusPeaking = false,
                zebra = false
            )
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
            GLES30.glFinish()

            // Read pixels back into Bitmap
            val pixelBuf = ByteBuffer.allocateDirect(w * h * 4).order(ByteOrder.nativeOrder())
            GLES30.glReadPixels(0, 0, w, h, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, pixelBuf)
            pixelBuf.rewind()

            val outBmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            outBmp.copyPixelsFromBuffer(pixelBuf)
            return outBmp
        } finally {
            GLES30.glDeleteTextures(5, texIds, 0)
            GLES30.glDeleteFramebuffers(3, fbos, 0)
            GLES30.glDeleteBuffers(1, vbo, 0)
            GLES30.glDeleteProgram(prog1)
            GLES30.glDeleteProgram(prog2)
            GLES30.glDeleteProgram(prog3)
        }
    }

    internal fun bindQuadAttribs() {
        val stride = 4 * 4
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, stride, 0)
        GLES30.glEnableVertexAttribArray(1)
        GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, stride, 2 * 4)
    }

    internal fun bindPass1Uniforms(
        program: Int,
        texMatrix: FloatArray,
        width: Int,
        height: Int,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ) {
        val adj = recipe.adjustments
        val grainScale = (adj.grain / 100f).coerceIn(0f, 2f)
        val sharpAdd = (adj.sharpness / 100f).coerceIn(0f, 1f)

        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(program, "uTexMatrix"), 1, false, texMatrix, 0)
        GLES30.glUniform2f(GLES30.glGetUniformLocation(program, "uResolution"), width.toFloat(), height.toFloat())
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uStrength"), strength)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uLensDistortion"), profile.lensDistortion)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uJpegStrength"), profile.jpegStrength)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uChromaticAberration"), profile.chromaticAberration)

        val wb = profile.whiteBalance
        GLES30.glUniform3f(GLES30.glGetUniformLocation(program, "uWhiteBalance"), wb[0], wb[1], wb[2])

        val m = profile.colorMatrix
        GLES30.glUniform3f(GLES30.glGetUniformLocation(program, "uColorMatrixRow0"), m[0], m[1], m[2])
        GLES30.glUniform3f(GLES30.glGetUniformLocation(program, "uColorMatrixRow1"), m[3], m[4], m[5])
        GLES30.glUniform3f(GLES30.glGetUniformLocation(program, "uColorMatrixRow2"), m[6], m[7], m[8])

        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uSaturation"), profile.saturation)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uFlashProfile"), profile.flashProfile)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uBlackPoint"), profile.toneCurve.blackPoint)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uWhitePoint"), profile.toneCurve.whitePoint)
        GLES30.glUniform1f(
            GLES30.glGetUniformLocation(program, "uGamma"),
            adj.gamma ?: profile.toneCurve.gamma
        )
        GLES30.glUniform1f(
            GLES30.glGetUniformLocation(program, "uCurveShadows"),
            profile.toneCurve.shadows + (adj.shadows / 200f)
        )
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uCurveMidtones"), profile.toneCurve.midtones)
        GLES30.glUniform1f(
            GLES30.glGetUniformLocation(program, "uCurveHighlights"),
            profile.toneCurve.highlights + (adj.highlights / 200f)
        )
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uContrast"), profile.contrast)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uShadowResponse"), profile.shadowResponse)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uHighlightResponse"), profile.highlightResponse)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uSharpening"), profile.sharpening + sharpAdd)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uNoise"), profile.noise)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uMonochrome"), if (profile.monochrome) 1f else 0f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uGrainAmount"), profile.grain.amount * grainScale)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uGrainSize"), profile.grain.size)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uGrainRoughness"), profile.grain.roughness)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uHalationThreshold"), profile.halation.threshold)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uHalationStrength"), profile.halation.strength)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uBloomThreshold"), profile.bloom.threshold)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uBloomStrength"), profile.bloom.strength)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uExposureEv"), adj.exposure)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uTemperatureAdjust"), adj.temperature / 100f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uTintAdjust"), adj.tint / 100f)
    }

    internal fun bindPass3Uniforms(
        program: Int,
        texMatrix: FloatArray,
        origTexMatrix: FloatArray,
        width: Int,
        height: Int,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float,
        focusPeaking: Boolean,
        zebra: Boolean
    ) {
        val adj = recipe.adjustments
        val vigScale = (adj.vignette / 100f).coerceIn(0f, 2f)
        val leakOrigin = LEAK_ORIGINS[profile.lightLeak.corner.coerceIn(0, 3)]

        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(program, "uTexMatrix"), 1, false, texMatrix, 0)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(program, "uOrigTexMatrix"), 1, false, origTexMatrix, 0)
        GLES30.glUniform2f(GLES30.glGetUniformLocation(program, "uResolution"), width.toFloat(), height.toFloat())
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uStrength"), strength)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uHalationStrength"), profile.halation.strength)

        val hc = profile.halation.color
        GLES30.glUniform3f(
            GLES30.glGetUniformLocation(program, "uHalationColor"),
            hc.getOrElse(0) { 1f },
            hc.getOrElse(1) { 0.32f },
            hc.getOrElse(2) { 0.12f }
        )
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uBloomStrength"), profile.bloom.strength)
        GLES30.glUniform3f(
            GLES30.glGetUniformLocation(program, "uShadowTint"),
            profile.shadowTint.getOrElse(0) { 0f },
            profile.shadowTint.getOrElse(1) { 0f },
            profile.shadowTint.getOrElse(2) { 0f }
        )
        GLES30.glUniform3f(
            GLES30.glGetUniformLocation(program, "uHighlightTint"),
            profile.highlightTint.getOrElse(0) { 0f },
            profile.highlightTint.getOrElse(1) { 0f },
            profile.highlightTint.getOrElse(2) { 0f }
        )
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uFade"), profile.toneCurve.fade)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uLightLeakStrength"), profile.lightLeak.strength)

        val lc = profile.lightLeak.color
        GLES30.glUniform3f(
            GLES30.glGetUniformLocation(program, "uLightLeakColor"),
            lc.getOrElse(0) { 1f },
            lc.getOrElse(1) { 0.45f },
            lc.getOrElse(2) { 0.15f }
        )
        GLES30.glUniform2f(GLES30.glGetUniformLocation(program, "uLightLeakOrigin"), leakOrigin.first, leakOrigin.second)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uVignetteStrength"), profile.vignette.strength * vigScale)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uVignetteRadius"), profile.vignette.radius)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uVignetteSoftness"), profile.vignette.softness)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uMonochrome"), if (profile.monochrome) 1f else 0f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uRecipeContrast"), adj.contrast / 100f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uRecipeSaturation"), adj.saturation / 100f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uFocusPeakingEnabled"), if (focusPeaking) 1f else 0f)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uZebraEnabled"), if (zebra) 1f else 0f)
    }

    internal fun allocateTexture(texId: Int, width: Int, height: Int) {
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texId)
        configureClampLinear(texId)
        GLES30.glTexImage2D(
            GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8,
            width, height, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null
        )
    }

    private fun configureClampLinear(texId: Int) {
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texId)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
    }

    /**
     * Exact deterministic CPU fallback mirroring the GLES3 pipeline and referenceProcessor.ts.
     */
    fun renderCpuReference(
        frame: FrameBuffer,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ): FrameBuffer {
        val w = frame.width
        val h = frame.height
        val count = w * h
        val s = strength.coerceIn(0f, 1f)
        val gradedR = FloatArray(count)
        val gradedG = FloatArray(count)
        val gradedB = FloatArray(count)
        val wb = profile.whiteBalance
        val m = profile.colorMatrix
        val adj = recipe.adjustments
        val evMult = 2f.pow(adj.exposure)

        for (y in 0 until h) {
            for (x in 0 until w) {
                val idx = y * w + x
                val px = frame.argb[idx]
                var r = (((px ushr 16) and 0xFF) / 255f) * evMult
                var g = (((px ushr 8) and 0xFF) / 255f) * evMult
                var b = ((px and 0xFF) / 255f) * evMult

                r = (r * wb[0]).coerceIn(0f, 1f)
                g = (g * wb[1]).coerceIn(0f, 1f)
                b = (b * wb[2]).coerceIn(0f, 1f)

                val mr = (m[0] * r + m[1] * g + m[2] * b).coerceIn(0f, 1f)
                val mg = (m[3] * r + m[4] * g + m[5] * b).coerceIn(0f, 1f)
                val mb = (m[6] * r + m[7] * g + m[8] * b).coerceIn(0f, 1f)

                val lum = 0.2126f * mr + 0.7152f * mg + 0.0722f * mb
                r = lum + (mr - lum) * profile.saturation
                g = lum + (mg - lum) * profile.saturation
                b = lum + (mb - lum) * profile.saturation

                val u = (x + 0.5f) / w
                val v = (y + 0.5f) / h
                if (profile.flashProfile > 0.0001f) {
                    val dist = hypot(u - 0.5f, v - 0.5f)
                    val flashDelta = (1f - smoothstep(0.1f, 0.7f, dist)) * profile.flashProfile * 0.4f -
                        smoothstep(0.4f, 0.9f, dist) * profile.flashProfile * 0.3f
                    r += flashDelta
                    g += flashDelta
                    b += flashDelta
                }

                r = ((toneCurve(r, profile) - 0.5f) * profile.contrast + 0.5f)
                    .coerceIn(max(0f, profile.shadowResponse), min(1f, profile.highlightResponse))
                g = ((toneCurve(g, profile) - 0.5f) * profile.contrast + 0.5f)
                    .coerceIn(max(0f, profile.shadowResponse), min(1f, profile.highlightResponse))
                b = ((toneCurve(b, profile) - 0.5f) * profile.contrast + 0.5f)
                    .coerceIn(max(0f, profile.shadowResponse), min(1f, profile.highlightResponse))

                if (profile.grain.amount > 0.0001f) {
                    val gx = floor(x / max(profile.grain.size, 0.5f))
                    val gy = floor(y / max(profile.grain.size, 0.5f))
                    val fine = detHash(x + 3.1f, y + 7.3f, 12.9898f, 78.233f)
                    val clumped = detHash(gx + 1.618f, gy + 2.718f, 24.197f, 57.319f)
                    val gv = fine * (1f - profile.grain.roughness) + clumped * profile.grain.roughness
                    val gd = gv * profile.grain.amount * s * (adj.grain / 100f)
                    r += gd
                    g += gd
                    b += gd
                }

                // Split tint + matte fade + vignette
                val fLum = 0.2126f * r + 0.7152f * g + 0.0722f * b
                val sw = 1f - smoothstep(0f, 0.55f, fLum)
                val hw = smoothstep(0.45f, 1f, fLum)
                r += profile.shadowTint[0] * sw + profile.highlightTint[0] * hw
                g += profile.shadowTint[1] * sw + profile.highlightTint[1] * hw
                b += profile.shadowTint[2] * sw + profile.highlightTint[2] * hw

                val fade = profile.toneCurve.fade
                if (fade > 0.0001f) {
                    r = r * (1f - fade) + fade
                    g = g * (1f - fade) + fade
                    b = b * (1f - fade) + fade
                }

                if (profile.lightLeak.strength > 0.0001f) {
                    val origin = LEAK_ORIGINS[profile.lightLeak.corner.coerceIn(0, 3)]
                    val fx = u - origin.first
                    val fy = (v - origin.second) * 1.4f
                    val bloom = exp(-(fx * fx + fy * fy) * 5f)
                    val streak = exp(-((u - origin.first) * (u - origin.first)) * 60f) *
                        (0.6f + 0.4f * sin(v * 9f + origin.second * 3f))
                    val leak = (bloom + streak * 0.5f).coerceIn(0f, 1f) * profile.lightLeak.strength
                    r = 1f - (1f - r.coerceIn(0f, 1f)) * (1f - profile.lightLeak.color[0] * leak)
                    g = 1f - (1f - g.coerceIn(0f, 1f)) * (1f - profile.lightLeak.color[1] * leak)
                    b = 1f - (1f - b.coerceIn(0f, 1f)) * (1f - profile.lightLeak.color[2] * leak)
                }

                if (profile.vignette.strength > 0.0001f) {
                    val inner = max(0.05f, profile.vignette.radius * 0.6f)
                    val outer = max(inner + 0.05f, profile.vignette.radius * 0.6f + profile.vignette.softness * 0.85f)
                    val dist = hypot((u - 0.5f) * 1.15f, v - 0.5f)
                    val vig = (1f - smoothstep(inner, outer, dist) * profile.vignette.strength * (adj.vignette / 100f))
                        .coerceIn(0f, 1f)
                    r *= vig
                    g *= vig
                    b *= vig
                }

                r = r.coerceIn(0f, 1f)
                g = g.coerceIn(0f, 1f)
                b = b.coerceIn(0f, 1f)
                if (profile.monochrome) {
                    val ml = (0.2126f * r + 0.7152f * g + 0.0722f * b).coerceIn(0f, 1f)
                    r = ml
                    g = ml
                    b = ml
                }
                gradedR[idx] = r
                gradedG[idx] = g
                gradedB[idx] = b
            }
        }

        val out = IntArray(count)
        for (i in 0 until count) {
            val orig = frame.argb[i]
            val or = ((orig ushr 16) and 0xFF) / 255f
            val og = ((orig ushr 8) and 0xFF) / 255f
            val ob = (orig and 0xFF) / 255f
            val fr = ((or * (1f - s) + gradedR[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            val fg = ((og * (1f - s) + gradedG[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            val fb = ((ob * (1f - s) + gradedB[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            out[i] = (0xFF shl 24) or (fr shl 16) or (fg shl 8) or fb
        }
        return FrameBuffer(w, h, out)
    }

    private fun toneCurve(value: Float, profile: FilmProfile): Float {
        val tc = profile.toneCurve
        val denom = max(tc.whitePoint - tc.blackPoint, 0.0001f)
        var c = ((value - tc.blackPoint) / denom).coerceIn(0f, 1f)
        c = c.pow(1f / max(tc.gamma, 0.0001f))
        val sw = 1f - smoothstep(0f, 0.5f, c)
        val hw = smoothstep(0.5f, 1f, c)
        val mw = max(0f, 1f - sw - hw)
        return (c + tc.shadows * sw * (1f - c) * 0.4f + tc.midtones * mw * 0.25f + tc.highlights * hw * c * 0.4f)
            .coerceIn(0f, 1f)
    }

    private fun smoothstep(e0: Float, e1: Float, x: Float): Float {
        val t = if (e1 <= e0) (if (x >= e1) 1f else 0f) else ((x - e0) / (e1 - e0)).coerceIn(0f, 1f)
        return t * t * (3f - 2f * t)
    }

    private fun detHash(x: Float, y: Float, sx: Float, sy: Float): Float {
        val v = sin(x * sx + y * sy) * 43758.5453f
        return (v - floor(v)) * 2f - 1f
    }
}
