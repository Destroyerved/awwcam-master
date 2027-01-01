package app.awwcam.nativecamera.imaging.gl

import android.opengl.GLES11Ext
import android.opengl.GLES30
import android.opengl.Matrix
import app.awwcam.nativecamera.imaging.EditRecipe
import app.awwcam.nativecamera.imaging.FilmProfile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max

/**
 * Draws a camera texture through the film shaders into the current framebuffer.
 * The viewfinder and the video recorder share it, so a clip looks like its preview.
 *
 * Every call must come from the thread that owns the GL context.
 */
internal class FilmOesRenderer {
    private var gradeProgram = 0
    private var blurProgram = 0
    private var compositeProgram = 0
    private var gradeUniforms: UniformCache? = null
    private var blurUniforms: UniformCache? = null
    private var compositeUniforms: UniformCache? = null
    private val texIds = IntArray(4) // 0=graded, 1=masks, 2=blurH, 3=glow
    private val fbos = IntArray(3)
    private val vbo = IntArray(1)
    private var gradeWidth = 0
    private var gradeHeight = 0
    private var frame = 0

    private val identityMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }

    val isReady: Boolean
        get() = gradeProgram != 0 && blurProgram != 0 && compositeProgram != 0 && gradeWidth != 0

    fun create() {
        gradeProgram = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS1_GRADE_OES_FRAG
        )
        blurProgram = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS2_BLUR_FRAG
        )
        compositeProgram = FilmShaderProgram.compileProgram(
            FilmShaderProgram.VERTEX_SHADER,
            FilmShaderProgram.PASS3_COMPOSITE_OES_FRAG
        )
        gradeUniforms = UniformCache(gradeProgram)
        blurUniforms = UniformCache(blurProgram)
        compositeUniforms = UniformCache(compositeProgram)

        GLES30.glGenTextures(4, texIds, 0)
        GLES30.glGenFramebuffers(3, fbos, 0)
        GLES30.glGenBuffers(1, vbo, 0)

        val quad = ByteBuffer
            .allocateDirect(QUAD_COORDS.size * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .put(QUAD_COORDS)
        quad.position(0)
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, QUAD_COORDS.size * 4, quad, GLES30.GL_STATIC_DRAW)
    }

    /**
     * Sets the size the film grading runs at. The viewfinder uses half its own size
     * to stay smooth; recordings use full size to keep their detail. Neither is larger
     * than what the camera of [profile] had.
     */
    fun setGradeSize(fullWidth: Int, fullHeight: Int, profile: FilmProfile) {
        val (width, height) = FilmDetail.gradeSize(fullWidth, fullHeight, profile)
        if (width == gradeWidth && height == gradeHeight) return
        gradeWidth = width
        gradeHeight = height
        val blurWidth = (width / 2).coerceAtLeast(1)
        val blurHeight = (height / 2).coerceAtLeast(1)
        FilmEglRenderer.allocateTexture(texIds[0], width, height)
        FilmEglRenderer.allocateTexture(texIds[1], width, height)
        FilmEglRenderer.allocateTexture(texIds[2], blurWidth, blurHeight)
        FilmEglRenderer.allocateTexture(texIds[3], blurWidth, blurHeight)

        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
        attachTexture(GLES30.GL_COLOR_ATTACHMENT0, texIds[0])
        attachTexture(GLES30.GL_COLOR_ATTACHMENT1, texIds[1])
        GLES30.glDrawBuffers(2, intArrayOf(GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_COLOR_ATTACHMENT1), 0)

        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
        attachTexture(GLES30.GL_COLOR_ATTACHMENT0, texIds[2])
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
        attachTexture(GLES30.GL_COLOR_ATTACHMENT0, texIds[3])
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
    }

    fun draw(
        cameraTexture: Int,
        cameraMatrix: FloatArray,
        width: Int,
        height: Int,
        profile: FilmProfile,
        recipe: EditRecipe,
        focusPeaking: Boolean = false,
        zebra: Boolean = false
    ) {
        val grade = gradeUniforms ?: return
        val blur = blurUniforms ?: return
        val composite = compositeUniforms ?: return
        if (!isReady) return

        val strength = recipe.filmStrength.coerceIn(0f, 1f)
        // Grain and noise are different in every frame
        frame = frame % 240 + 1
        val seed = frame * 0.731f
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo[0])

        // Pass 1: grade the camera picture and extract the highlight masks
        GLES30.glViewport(0, 0, gradeWidth, gradeHeight)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[0])
        GLES30.glUseProgram(gradeProgram)
        FilmEglRenderer.bindQuadAttribs()
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTexture)
        GLES30.glUniform1i(grade["uSourceTex"], 0)
        FilmEglRenderer.bindPass1Uniforms(grade, cameraMatrix, gradeWidth, gradeHeight, profile, recipe, strength, seed)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

        // Pass 2: blur the masks into the halation and bloom glow
        val blurWidth = (gradeWidth / 2).coerceAtLeast(1)
        val blurHeight = (gradeHeight / 2).coerceAtLeast(1)
        val needGlow = (profile.halation.strength * strength > 0.0001f) ||
            (profile.bloom.strength * strength > 0.0001f)
        if (needGlow) {
            val radius = max(profile.halation.radius, profile.bloom.radius).coerceIn(1f, 16f) *
                (gradeWidth.toFloat() / width.coerceAtLeast(1))
            GLES30.glViewport(0, 0, blurWidth, blurHeight)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[1])
            GLES30.glUseProgram(blurProgram)
            FilmEglRenderer.bindQuadAttribs()
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[1])
            GLES30.glUniform1i(blur["uMaskTex"], 0)
            FilmEglRenderer.bindPass2Uniforms(blur, identityMatrix, 1f / gradeWidth, 0f, radius)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[2])
            FilmEglRenderer.bindPass2Uniforms(blur, identityMatrix, 0f, 1f / gradeHeight, radius)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
        } else {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbos[2])
            GLES30.glClearColor(0f, 0f, 0f, 1f)
            GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
        }

        // Pass 3: composite onto the surface
        GLES30.glViewport(0, 0, width, height)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glUseProgram(compositeProgram)
        FilmEglRenderer.bindQuadAttribs()

        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, cameraTexture)
        GLES30.glUniform1i(composite["uOrigTex"], 0)

        GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[0])
        GLES30.glUniform1i(composite["uGradedTex"], 1)

        GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texIds[3])
        GLES30.glUniform1i(composite["uGlowTex"], 2)

        FilmEglRenderer.bindPass3Uniforms(
            uniforms = composite,
            texMatrix = identityMatrix,
            origTexMatrix = cameraMatrix,
            width = width,
            height = height,
            profile = profile,
            recipe = recipe,
            strength = strength,
            focusPeaking = focusPeaking,
            zebra = zebra,
            bottomUp = true,
            seed = seed
        )
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
    }

    fun release() {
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
        for (program in intArrayOf(gradeProgram, blurProgram, compositeProgram)) {
            if (program != 0) GLES30.glDeleteProgram(program)
        }
        gradeProgram = 0
        blurProgram = 0
        compositeProgram = 0
        gradeUniforms = null
        blurUniforms = null
        compositeUniforms = null
        gradeWidth = 0
        gradeHeight = 0
    }

    private fun attachTexture(attachment: Int, texture: Int) {
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, attachment, GLES30.GL_TEXTURE_2D, texture, 0)
    }

    companion object {
        private val QUAD_COORDS = floatArrayOf(
            -1f, -1f, 0f, 0f,
            1f, -1f, 1f, 0f,
            -1f, 1f, 0f, 1f,
            1f, 1f, 1f, 1f
        )

        /** Creates the external texture a camera SurfaceTexture writes into. */
        fun createCameraTexture(): Int {
            val id = IntArray(1)
            GLES30.glGenTextures(1, id, 0)
            val target = GLES11Ext.GL_TEXTURE_EXTERNAL_OES
            GLES30.glBindTexture(target, id[0])
            GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
            GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
            GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
            GLES30.glTexParameteri(target, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
            return id[0]
        }
    }
}
