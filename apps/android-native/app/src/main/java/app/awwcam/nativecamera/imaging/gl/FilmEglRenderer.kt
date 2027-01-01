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
import kotlin.math.abs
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

        val size = photoSize(source, profile, strength)
        val fitted = if (size.width == source.width && size.height == source.height) source
        else Bitmap.createScaledBitmap(source, size.width, size.height, true)
        val frame = fitted.toFrameBuffer()
        if (fitted !== source) fitted.recycle()
        renderCpuReference(frame, profile, recipe, strength).toBitmap()
    }

    private fun photoSize(source: Bitmap, profile: FilmProfile, strength: Float) =
        // Without a look, a photo keeps every pixel of the phone.
        if (strength <= 0f) FilmDetail.Size(source.width, source.height)
        else FilmDetail.photoSize(source.width, source.height, profile)

    private fun renderWithEgl3(
        source: Bitmap,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ): Bitmap? {
        if (source.width <= 0 || source.height <= 0) return null
        val photo = photoSize(source, profile, strength)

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
                EGL14.EGL_WIDTH, photo.width,
                EGL14.EGL_HEIGHT, photo.height,
                EGL14.EGL_NONE
            )
            surface = EGL14.eglCreatePbufferSurface(display, config, pbufferAttribs, 0)
            if (surface == EGL14.EGL_NO_SURFACE) return null

            if (!EGL14.eglMakeCurrent(display, surface, surface, context)) return null

            val maxTex = IntArray(1)
            GLES30.glGetIntegerv(GLES30.GL_MAX_TEXTURE_SIZE, maxTex, 0)
            if (source.width > maxTex[0] || source.height > maxTex[0]) {
                return null
            }

            return executeGlPasses(source, photo, profile, recipe, strength)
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
        photo: FilmDetail.Size,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float
    ): Bitmap? {
        // The film is developed at the size of the old camera, then enlarged to the photo.
        val grade = if (strength <= 0f) photo else FilmDetail.gradeSize(source.width, source.height, profile)
        val w = grade.width
        val h = grade.height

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
        val u1 = UniformCache(prog1)
        val u2 = UniformCache(prog2)
        val u3 = UniformCache(prog3)

        try {
            GLES30.glGenTextures(5, texIds, 0)
            GLES30.glGenFramebuffers(3, fbos, 0)
            GLES30.glGenBuffers(1, vbo, 0)

            // Upload source bitmap (note: GLUtils.texImage2D uploads top-left as y=0 in texture space)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            configureClampLinear(texIds[0])
            GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, source, 0)
            if (w < source.width) {
                // Every source pixel counts when the photo gets smaller, or edges would flicker into steps.
                GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
                GLES30.glTexParameteri(
                    GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR
                )
            }

            allocateTexture(texIds[1], w, h)
            allocateTexture(texIds[2], w, h)
            // Glow sources are low-frequency masks; half-resolution buffers cut
            // peak texture memory and blur fragment work by 4x with no visible loss.
            val blurW = max(1, w / 2)
            val blurH = max(1, h / 2)
            allocateTexture(texIds[3], blurW, blurH)
            allocateTexture(texIds[4], blurW, blurH)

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
            GLES30.glUniform1i(u1["uSourceTex"], 0)
            bindPass1Uniforms(u1, identity, w, h, profile, recipe, strength)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            // ── Pass 2: Separable Gaussian Blur (only if halation/bloom active) ──
            val needGlow = (profile.halation.strength * strength > 0.0001f) ||
                (profile.bloom.strength * strength > 0.0001f)
            if (needGlow) {
                val radius = max(profile.halation.radius, profile.bloom.radius).coerceIn(1f, 24f)
                GLES30.glViewport(0, 0, blurW, blurH)
                // Horizontal
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
                GLES30.glUseProgram(prog2)
                bindQuadAttribs()
                GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[2])
                GLES30.glUniform1i(u2["uMaskTex"], 0)
                bindPass2Uniforms(u2, identity, 1f / w, 0f, radius)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

                // Vertical
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[3])
                bindPass2Uniforms(u2, identity, 0f, 1f / h, radius)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
                GLES30.glViewport(0, 0, w, h)
            } else {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
                GLES30.glViewport(0, 0, blurW, blurH)
                GLES30.glClearColor(0f, 0f, 0f, 1f)
                GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
                GLES30.glViewport(0, 0, w, h)
            }

            // ── Pass 3: Final Composite to Default Pbuffer ───────────────────
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glViewport(0, 0, photo.width, photo.height)
            GLES30.glUseProgram(prog3)
            bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
            GLES30.glUniform1i(u3["uOrigTex"], 0)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[1])
            GLES30.glUniform1i(u3["uGradedTex"], 1)

            GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[4])
            GLES30.glUniform1i(u3["uGlowTex"], 2)

            bindPass3Uniforms(
                uniforms = u3,
                texMatrix = identity,
                origTexMatrix = identity,
                width = photo.width,
                height = photo.height,
                profile = profile,
                recipe = recipe,
                strength = strength,
                focusPeaking = false,
                zebra = false
            )
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
            GLES30.glFinish()

            // Read pixels back into Bitmap
            val pixelBuf = ByteBuffer.allocateDirect(photo.width * photo.height * 4).order(ByteOrder.nativeOrder())
            GLES30.glReadPixels(
                0, 0, photo.width, photo.height, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, pixelBuf
            )
            pixelBuf.rewind()

            val outBmp = Bitmap.createBitmap(photo.width, photo.height, Bitmap.Config.ARGB_8888)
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
        uniforms: UniformCache,
        texMatrix: FloatArray,
        width: Int,
        height: Int,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float,
        seed: Float = 0f
    ) {
        val adj = recipe.adjustments
        val grainScale = (adj.grain / 100f).coerceIn(0f, 2f)
        val sharpAdd = (adj.sharpness / 100f).coerceIn(0f, 1f)

        GLES30.glUniformMatrix4fv(uniforms["uTexMatrix"], 1, false, texMatrix, 0)
        GLES30.glUniform2f(uniforms["uResolution"], width.toFloat(), height.toFloat())
        GLES30.glUniform1f(uniforms["uStrength"], strength)
        GLES30.glUniform1f(uniforms["uLensDistortion"], profile.lensDistortion)
        GLES30.glUniform1f(uniforms["uJpegStrength"], profile.jpegStrength)
        GLES30.glUniform1f(uniforms["uChromaticAberration"], profile.chromaticAberration)

        val wb = profile.whiteBalance
        GLES30.glUniform3f(uniforms["uWhiteBalance"], wb[0], wb[1], wb[2])

        val m = profile.colorMatrix
        GLES30.glUniform3f(uniforms["uColorMatrixRow0"], m[0], m[1], m[2])
        GLES30.glUniform3f(uniforms["uColorMatrixRow1"], m[3], m[4], m[5])
        GLES30.glUniform3f(uniforms["uColorMatrixRow2"], m[6], m[7], m[8])

        GLES30.glUniform1f(uniforms["uSaturation"], profile.saturation)
        GLES30.glUniform1f(uniforms["uFlashProfile"], profile.flashProfile)
        GLES30.glUniform1f(uniforms["uBlackPoint"], profile.toneCurve.blackPoint)
        GLES30.glUniform1f(uniforms["uWhitePoint"], profile.toneCurve.whitePoint)
        val gamma = (adj.gamma ?: profile.toneCurve.gamma).coerceAtLeast(0.0001f)
        GLES30.glUniform1f(uniforms["uGammaInv"], 1f / gamma)
        GLES30.glUniform1f(
            uniforms["uCurveShadows"],
            profile.toneCurve.shadows + (adj.shadows / 200f)
        )
        GLES30.glUniform1f(uniforms["uCurveMidtones"], profile.toneCurve.midtones)
        GLES30.glUniform1f(
            uniforms["uCurveHighlights"],
            profile.toneCurve.highlights + (adj.highlights / 200f)
        )
        GLES30.glUniform1f(uniforms["uContrast"], profile.contrast)
        GLES30.glUniform1f(uniforms["uShadowResponse"], profile.shadowResponse)
        GLES30.glUniform1f(uniforms["uHighlightResponse"], profile.highlightResponse)
        GLES30.glUniform1f(uniforms["uSharpening"], profile.sharpening + sharpAdd)
        GLES30.glUniform1f(uniforms["uNoise"], profile.noise * grainScale)
        GLES30.glUniform1f(uniforms["uMonochrome"], if (profile.monochrome) 1f else 0f)
        GLES30.glUniform1f(uniforms["uGrainAmount"], profile.grain.amount * grainScale)
        GLES30.glUniform1f(uniforms["uGrainSize"], profile.grain.size)
        GLES30.glUniform1f(uniforms["uGrainRoughness"], profile.grain.roughness)
        GLES30.glUniform1f(uniforms["uHalationThreshold"], profile.halation.threshold)
        GLES30.glUniform1f(uniforms["uHalationStrength"], profile.halation.strength)
        GLES30.glUniform1f(uniforms["uBloomThreshold"], profile.bloom.threshold)
        GLES30.glUniform1f(uniforms["uBloomStrength"], profile.bloom.strength)
        val exposureScale = if (abs(adj.exposure) > 0.001f) {
            2f.pow(adj.exposure)
        } else {
            1f
        }
        GLES30.glUniform1f(uniforms["uExposureScale"], exposureScale)
        GLES30.glUniform1f(uniforms["uTemperatureAdjust"], adj.temperature / 100f)
        GLES30.glUniform1f(uniforms["uTintAdjust"], adj.tint / 100f)

        val scale = FilmDetail.effectScale(width, height, profile)
        GLES30.glUniform1f(uniforms["uSeed"], seed)
        GLES30.glUniform1f(uniforms["uSoftness"], profile.digital.softness * scale)
        GLES30.glUniform1f(uniforms["uChromaNoise"], profile.digital.chromaNoise * grainScale)
        GLES30.glUniform1f(uniforms["uChromaCell"], (5f * scale).coerceAtLeast(2f))
        GLES30.glUniform1f(
            uniforms["uBlocks"],
            if (profile.detail > 0) (profile.jpegStrength * 1.6f).coerceAtMost(1f) else 0f
        )
        GLES30.glUniform1f(uniforms["uBlockSize"], (8f * scale).coerceAtLeast(4f))
    }

    internal fun bindPass2Uniforms(
        uniforms: UniformCache,
        texMatrix: FloatArray,
        directionX: Float,
        directionY: Float,
        radius: Float
    ) {
        val clampedRadius = radius.coerceIn(1f, GaussianBlurKernel.MAX_RADIUS)
        val taps = kotlin.math.ceil(clampedRadius).toInt().coerceAtMost(GaussianBlurKernel.MAX_HALF_TAPS)
        GLES30.glUniformMatrix4fv(uniforms["uTexMatrix"], 1, false, texMatrix, 0)
        GLES30.glUniform2f(uniforms["uDirection"], directionX, directionY)
        GLES30.glUniform1i(uniforms["uTapCount"], taps)
        GLES30.glUniform1fv(
            uniforms["uWeights"],
            GaussianBlurKernel.WEIGHT_COUNT,
            GaussianBlurKernel.weightsForRadius(clampedRadius),
            0
        )
    }

    internal fun bindPass3Uniforms(
        uniforms: UniformCache,
        texMatrix: FloatArray,
        origTexMatrix: FloatArray,
        width: Int,
        height: Int,
        profile: FilmProfile,
        recipe: EditRecipe,
        strength: Float,
        focusPeaking: Boolean,
        zebra: Boolean,
        bottomUp: Boolean = false,
        seed: Float = 0f
    ) {
        val adj = recipe.adjustments
        val vigScale = (adj.vignette / 100f).coerceIn(0f, 2f)
        val leakOrigin = LEAK_ORIGINS[profile.lightLeak.corner.coerceIn(0, 3)]

        GLES30.glUniformMatrix4fv(uniforms["uTexMatrix"], 1, false, texMatrix, 0)
        GLES30.glUniformMatrix4fv(uniforms["uOrigTexMatrix"], 1, false, origTexMatrix, 0)
        GLES30.glUniform2f(uniforms["uResolution"], width.toFloat(), height.toFloat())
        GLES30.glUniform1f(uniforms["uStrength"], strength)
        GLES30.glUniform1f(uniforms["uHalationStrength"], profile.halation.strength)

        val hc = profile.halation.color
        GLES30.glUniform3f(
            uniforms["uHalationColor"],
            hc.getOrElse(0) { 1f },
            hc.getOrElse(1) { 0.32f },
            hc.getOrElse(2) { 0.12f }
        )
        GLES30.glUniform1f(uniforms["uBloomStrength"], profile.bloom.strength)
        GLES30.glUniform3f(
            uniforms["uShadowTint"],
            profile.shadowTint.getOrElse(0) { 0f },
            profile.shadowTint.getOrElse(1) { 0f },
            profile.shadowTint.getOrElse(2) { 0f }
        )
        GLES30.glUniform3f(
            uniforms["uHighlightTint"],
            profile.highlightTint.getOrElse(0) { 0f },
            profile.highlightTint.getOrElse(1) { 0f },
            profile.highlightTint.getOrElse(2) { 0f }
        )
        GLES30.glUniform1f(uniforms["uFade"], profile.toneCurve.fade)
        GLES30.glUniform1f(uniforms["uLightLeakStrength"], profile.lightLeak.strength)

        val lc = profile.lightLeak.color
        GLES30.glUniform3f(
            uniforms["uLightLeakColor"],
            lc.getOrElse(0) { 1f },
            lc.getOrElse(1) { 0.45f },
            lc.getOrElse(2) { 0.15f }
        )
        GLES30.glUniform2f(uniforms["uLightLeakOrigin"], leakOrigin.first, leakOrigin.second)
        GLES30.glUniform1f(uniforms["uVignetteStrength"], profile.vignette.strength * vigScale)
        GLES30.glUniform1f(uniforms["uVignetteRadius"], profile.vignette.radius)
        GLES30.glUniform1f(uniforms["uVignetteSoftness"], profile.vignette.softness)
        GLES30.glUniform1f(uniforms["uMonochrome"], if (profile.monochrome) 1f else 0f)
        GLES30.glUniform1f(uniforms["uRecipeContrast"], adj.contrast / 100f)
        GLES30.glUniform1f(uniforms["uRecipeSaturation"], adj.saturation / 100f)
        GLES30.glUniform1f(uniforms["uFocusPeakingEnabled"], if (focusPeaking) 1f else 0f)
        GLES30.glUniform1f(uniforms["uZebraEnabled"], if (zebra) 1f else 0f)

        val digital = profile.digital
        GLES30.glUniform1f(uniforms["uBottomUp"], if (bottomUp) 1f else 0f)
        GLES30.glUniform1f(uniforms["uSeed"], seed)
        GLES30.glUniform1f(uniforms["uBleed"], digital.bleed)
        GLES30.glUniform1f(uniforms["uSmear"], digital.smear)
        GLES30.glUniform1f(uniforms["uScanlines"], digital.scanlines)
        GLES30.glUniform1f(uniforms["uLines"], (profile.detail / 2f).coerceIn(120f, 288f))
        // Only moving pictures flicker
        GLES30.glUniform1f(uniforms["uFlicker"], if (seed == 0f) 0f else digital.flicker)
        GLES30.glUniform3f(uniforms["uMonoTint"], digital.monoTint[0], digital.monoTint[1], digital.monoTint[2])
        GLES30.glUniform1f(uniforms["uExposureScale"], if (abs(adj.exposure) > 0.001f) 2f.pow(adj.exposure) else 1f)
        GLES30.glUniform1f(uniforms["uTemperatureAdjust"], adj.temperature / 100f)
        GLES30.glUniform1f(uniforms["uTintAdjust"], adj.tint / 100f)
        // Above 100% there is something to see even on a look that has no grain or dark corners
        GLES30.glUniform1f(uniforms["uExtraGrain"], ((adj.grain - 100f) / 100f).coerceIn(0f, 1f) * 0.09f)
        GLES30.glUniform1f(uniforms["uGrainCell"], min(width, height) / 900f)
        GLES30.glUniform1f(uniforms["uExtraVignette"], ((adj.vignette - 100f) / 100f).coerceIn(0f, 1f) * 0.45f)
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
        if (s <= 0f) return FrameBuffer(w, h, frame.argb.copyOf())
        val gradedR = FloatArray(count)
        val gradedG = FloatArray(count)
        val gradedB = FloatArray(count)
        val wb = profile.whiteBalance
        val m = profile.colorMatrix
        val adj = recipe.adjustments
        val evMult = 2f.pow(adj.exposure)
        val saturation = profile.saturation
        val contrast = profile.contrast
        val flashProfile = profile.flashProfile
        val loClip = max(0f, profile.shadowResponse)
        val hiClip = min(1f, profile.highlightResponse)
        val grainAmount = profile.grain.amount
        val grainSize = max(profile.grain.size, 0.5f)
        val grainRoughness = profile.grain.roughness
        val grainScale = s * (adj.grain / 100f)
        val st0 = profile.shadowTint.getOrElse(0) { 0f }
        val st1 = profile.shadowTint.getOrElse(1) { 0f }
        val st2 = profile.shadowTint.getOrElse(2) { 0f }
        val ht0 = profile.highlightTint.getOrElse(0) { 0f }
        val ht1 = profile.highlightTint.getOrElse(1) { 0f }
        val ht2 = profile.highlightTint.getOrElse(2) { 0f }
        val fade = profile.toneCurve.fade
        val leakStrength = profile.lightLeak.strength
        val leakOrigin = LEAK_ORIGINS[profile.lightLeak.corner.coerceIn(0, 3)]
        val lc0 = profile.lightLeak.color.getOrElse(0) { 1f }
        val lc1 = profile.lightLeak.color.getOrElse(1) { 0.45f }
        val lc2 = profile.lightLeak.color.getOrElse(2) { 0.15f }
        val vigStrength = profile.vignette.strength
        val vigAdjust = adj.vignette / 100f
        val vigInner = max(0.05f, profile.vignette.radius * 0.6f)
        val vigOuter = max(vigInner + 0.05f, profile.vignette.radius * 0.6f + profile.vignette.softness * 0.85f)
        val monochrome = profile.monochrome
        val monoTint = profile.digital.monoTint
        val tc = profile.toneCurve
        val tcDenom = max(tc.whitePoint - tc.blackPoint, 0.0001f)
        val tcInvGamma = 1f / max(tc.gamma, 0.0001f)
        val tcGammaIdentity = tcInvGamma == 1f
        val tcShadows = tc.shadows
        val tcMidtones = tc.midtones
        val tcHighlights = tc.highlights
        fun applyTone(value: Float): Float {
            var c = ((value - tc.blackPoint) / tcDenom).coerceIn(0f, 1f)
            if (!tcGammaIdentity) c = c.pow(tcInvGamma)
            val sw = 1f - smoothstep(0f, 0.5f, c)
            val hw = smoothstep(0.5f, 1f, c)
            val mw = max(0f, 1f - sw - hw)
            return (c + tcShadows * sw * (1f - c) * 0.4f + tcMidtones * mw * 0.25f +
                tcHighlights * hw * c * 0.4f).coerceIn(0f, 1f)
        }

        for (y in 0 until h) {
            val v = (y + 0.5f) / h
            val gy = floor(y / grainSize)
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
                r = lum + (mr - lum) * saturation
                g = lum + (mg - lum) * saturation
                b = lum + (mb - lum) * saturation

                val u = (x + 0.5f) / w
                if (flashProfile > 0.0001f) {
                    val dist = hypot(u - 0.5f, v - 0.5f)
                    val flashDelta = (1f - smoothstep(0.1f, 0.7f, dist)) * flashProfile * 0.4f -
                        smoothstep(0.4f, 0.9f, dist) * flashProfile * 0.3f
                    r += flashDelta
                    g += flashDelta
                    b += flashDelta
                }

                r = ((applyTone(r) - 0.5f) * contrast + 0.5f).coerceIn(loClip, hiClip)
                g = ((applyTone(g) - 0.5f) * contrast + 0.5f).coerceIn(loClip, hiClip)
                b = ((applyTone(b) - 0.5f) * contrast + 0.5f).coerceIn(loClip, hiClip)

                if (grainAmount > 0.0001f) {
                    val gx = floor(x / grainSize)
                    val fine = detHash(x + 3.1f, y + 7.3f, 12.9898f, 78.233f)
                    val clumped = detHash(gx + 1.618f, gy + 2.718f, 24.197f, 57.319f)
                    val gv = fine * (1f - grainRoughness) + clumped * grainRoughness
                    val gd = gv * grainAmount * grainScale
                    r += gd
                    g += gd
                    b += gd
                }

                // Split tint + matte fade + vignette
                val fLum = 0.2126f * r + 0.7152f * g + 0.0722f * b
                val sw = 1f - smoothstep(0f, 0.55f, fLum)
                val hw = smoothstep(0.45f, 1f, fLum)
                r += st0 * sw + ht0 * hw
                g += st1 * sw + ht1 * hw
                b += st2 * sw + ht2 * hw

                if (fade > 0.0001f) {
                    r = r * (1f - fade) + fade
                    g = g * (1f - fade) + fade
                    b = b * (1f - fade) + fade
                }

                if (leakStrength > 0.0001f) {
                    val fx = u - leakOrigin.first
                    val fy = (v - leakOrigin.second) * 1.4f
                    val bloom = exp(-(fx * fx + fy * fy) * 5f)
                    val streak = exp(-((u - leakOrigin.first) * (u - leakOrigin.first)) * 60f) *
                        (0.6f + 0.4f * sin(v * 9f + leakOrigin.second * 3f))
                    val leak = (bloom + streak * 0.5f).coerceIn(0f, 1f) * leakStrength
                    r = 1f - (1f - r.coerceIn(0f, 1f)) * (1f - lc0 * leak)
                    g = 1f - (1f - g.coerceIn(0f, 1f)) * (1f - lc1 * leak)
                    b = 1f - (1f - b.coerceIn(0f, 1f)) * (1f - lc2 * leak)
                }

                if (vigStrength > 0.0001f) {
                    val dist = hypot((u - 0.5f) * 1.15f, v - 0.5f)
                    val vig = (1f - smoothstep(vigInner, vigOuter, dist) * vigStrength * vigAdjust)
                        .coerceIn(0f, 1f)
                    r *= vig
                    g *= vig
                    b *= vig
                }

                r = r.coerceIn(0f, 1f)
                g = g.coerceIn(0f, 1f)
                b = b.coerceIn(0f, 1f)
                if (monochrome) {
                    val ml = (0.2126f * r + 0.7152f * g + 0.0722f * b).coerceIn(0f, 1f)
                    r = (ml * monoTint[0]).coerceAtMost(1f)
                    g = (ml * monoTint[1]).coerceAtMost(1f)
                    b = (ml * monoTint[2]).coerceAtMost(1f)
                }
                gradedR[idx] = r
                gradedG[idx] = g
                gradedB[idx] = b
            }
        }

        val out = IntArray(count)
        val invS = 1f - s
        for (i in 0 until count) {
            val orig = frame.argb[i]
            val or = ((orig ushr 16) and 0xFF) / 255f
            val og = ((orig ushr 8) and 0xFF) / 255f
            val ob = (orig and 0xFF) / 255f
            val fr = ((or * invS + gradedR[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            val fg = ((og * invS + gradedG[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            val fb = ((ob * invS + gradedB[i] * s).coerceIn(0f, 1f) * 255f).roundToInt()
            out[i] = (0xFF shl 24) or (fr shl 16) or (fg shl 8) or fb
        }
        return FrameBuffer(w, h, out)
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
