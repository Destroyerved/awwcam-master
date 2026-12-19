package app.awwcam.nativecamera.imaging.gl

import android.opengl.GLES30
import android.util.Log

/**
 * OpenGL ES 3.0 (#version 300 es) multi-pass shader pipeline matching the shared Awwcam film engine:
 * - Pass 1 (MRT): Geometry distortion, JPEG quantization, radial CA, WB, row-major 3x3 colorMatrix,
 *   saturation, flash radial profile, tone curve, contrast, highlight/shadow clip, 4-tap unsharp mask,
 *   sensor noise & clumped grain, optical corner falloff -> Attachment 0 = graded RGB, Attachment 1 = masks.
 * - Pass 2 (Separable Gaussian): Horizontal + vertical blur for halation & bloom masks.
 * - Pass 3 (Composite): Halation, bloom, split tint, matte fade, screen light leak, vignette,
 *   monochrome collapse, strength mix with original, fine recipe adjustments, and optional focus peaking / zebra HUD.
 */
object FilmShaderProgram {
    private const val TAG = "FilmShaderProgram"

    val VERTEX_SHADER = """
        #version 300 es
        layout(location = 0) in vec2 aPosition;
        layout(location = 1) in vec2 aTexCoord;
        uniform mat4 uTexMatrix;
        out vec2 vTexCoord;
        void main() {
            gl_Position = vec4(aPosition, 0.0, 1.0);
            vec4 tc = uTexMatrix * vec4(aTexCoord, 0.0, 1.0);
            vTexCoord = tc.xy;
        }
    """.trimIndent()

    private fun buildPass1Fragment(useExternalOes: Boolean): String {
        val extDirective = if (useExternalOes) {
            "#extension GL_OES_EGL_image_external_essl3 : require\n"
        } else {
            ""
        }
        val samplerType = if (useExternalOes) "samplerExternalOES" else "sampler2D"

        return """
            #version 300 es
            $extDirective
            precision highp float;

            in vec2 vTexCoord;

            uniform $samplerType uSourceTex;
            uniform vec2 uResolution;
            uniform float uStrength;
            uniform float uLensDistortion;
            uniform float uJpegStrength;
            uniform float uChromaticAberration;
            uniform vec3 uWhiteBalance;
            uniform vec3 uColorMatrixRow0;
            uniform vec3 uColorMatrixRow1;
            uniform vec3 uColorMatrixRow2;
            uniform float uSaturation;
            uniform float uFlashProfile;
            uniform float uBlackPoint;
            uniform float uWhitePoint;
            uniform float uGamma;
            uniform float uCurveShadows;
            uniform float uCurveMidtones;
            uniform float uCurveHighlights;
            uniform float uContrast;
            uniform float uShadowResponse;
            uniform float uHighlightResponse;
            uniform float uSharpening;
            uniform float uNoise;
            uniform float uMonochrome;
            uniform float uGrainAmount;
            uniform float uGrainSize;
            uniform float uGrainRoughness;
            uniform float uHalationThreshold;
            uniform float uHalationStrength;
            uniform float uBloomThreshold;
            uniform float uBloomStrength;
            uniform float uExposureScale;
            uniform float uGammaInv;
            uniform float uTemperatureAdjust;
            uniform float uTintAdjust;

            layout(location = 0) out vec4 outGraded;
            layout(location = 1) out vec4 outMasks;

            float rec709Lum(vec3 c) {
                return dot(c, vec3(0.2126, 0.7152, 0.0722));
            }

            float detHash(vec2 p, vec2 s) {
                return fract(sin(dot(p, s)) * 43758.5453) * 2.0 - 1.0;
            }

            float applyToneCurveCh(float v) {
                float c = clamp((v - uBlackPoint) / max(uWhitePoint - uBlackPoint, 0.0001), 0.0, 1.0);
                if (abs(uGammaInv - 1.0) > 0.001) {
                    c = pow(max(c, 0.0), uGammaInv);
                }
                float sw = 1.0 - smoothstep(0.0, 0.5, c);
                float hw = smoothstep(0.5, 1.0, c);
                float mw = max(0.0, 1.0 - sw - hw);
                c = clamp(
                    c + uCurveShadows * sw * (1.0 - c) * 0.4 +
                        uCurveMidtones * mw * 0.25 +
                        uCurveHighlights * hw * c * 0.4,
                    0.0, 1.0
                );
                return c;
            }

            void main() {
                vec2 u = vTexCoord;
                vec2 tcu = u;
                float lensDist = uLensDistortion * uStrength;
                float jpegStr = uJpegStrength * uStrength;
                float ca = uChromaticAberration * uStrength;

                if (lensDist > 0.0001) {
                    vec2 cc = tcu - 0.5;
                    float d2 = dot(cc, cc);
                    tcu += cc * d2 * (lensDist * 0.8);
                }

                if (jpegStr > 0.0001) {
                    vec2 gridRes = uResolution / (1.0 + jpegStr * 3.0);
                    tcu = floor(tcu * gridRes) / gridRes;
                }

                vec2 safeUv = clamp(tcu, vec2(0.0), vec2(1.0));
                vec3 origSample = texture(uSourceTex, clamp(u, vec2(0.0), vec2(1.0))).rgb;
                vec3 src;
                if (ca > 0.0001) {
                    vec2 cc = safeUv - 0.5;
                    vec2 dir = normalize(cc + vec2(0.0001));
                    float dist = length(cc);
                    vec2 off = dir * dist * ca * 2.0;
                    src.r = texture(uSourceTex, clamp(safeUv + off, vec2(0.0), vec2(1.0))).r;
                    src.g = texture(uSourceTex, safeUv).g;
                    src.b = texture(uSourceTex, clamp(safeUv - off, vec2(0.0), vec2(1.0))).b;
                } else {
                    src = texture(uSourceTex, safeUv).rgb;
                }

                // Recipe exposure + temperature/tint pre-balance
                if (abs(uExposureScale - 1.0) > 0.00001) {
                    src = clamp(src * uExposureScale, 0.0, 1.0);
                }
                if (abs(uTemperatureAdjust) > 0.001 || abs(uTintAdjust) > 0.001) {
                    src.r = clamp(src.r * (1.0 + uTemperatureAdjust * 0.25), 0.0, 1.0);
                    src.g = clamp(src.g * (1.0 - uTintAdjust * 0.15), 0.0, 1.0);
                    src.b = clamp(src.b * (1.0 - uTemperatureAdjust * 0.25), 0.0, 1.0);
                }

                float rawLum = rec709Lum(src);
                float hMask = (uHalationStrength * uStrength > 0.0001)
                    ? smoothstep(uHalationThreshold, 1.0, rawLum)
                    : 0.0;
                float bMask = (uBloomStrength * uStrength > 0.0001)
                    ? smoothstep(uBloomThreshold, 1.0, rawLum)
                    : 0.0;

                // 1. White balance
                vec3 col = src * uWhiteBalance;

                // 2. Row-major 3x3 color matrix (M * rgb)
                vec3 matCol = clamp(vec3(
                    dot(uColorMatrixRow0, col),
                    dot(uColorMatrixRow1, col),
                    dot(uColorMatrixRow2, col)
                ), 0.0, 1.0);

                // 3. Saturation
                float lum = rec709Lum(matCol);
                col = vec3(lum) + (matCol - vec3(lum)) * uSaturation;

                // 4. Direct flash radial falloff
                if (uFlashProfile > 0.0001) {
                    float dist = length(u - 0.5);
                    float flashMask = 1.0 - smoothstep(0.1, 0.7, dist);
                    float edgeFall = smoothstep(0.4, 0.9, dist);
                    col += vec3(flashMask * uFlashProfile * 0.4 - edgeFall * uFlashProfile * 0.3);
                }

                // 5. Tone curve & midpoint contrast
                col = vec3(
                    applyToneCurveCh(col.r),
                    applyToneCurveCh(col.g),
                    applyToneCurveCh(col.b)
                );
                col = (col - 0.5) * uContrast + 0.5;

                // 6. Highlight & shadow response clipping
                float loClip = max(0.0, uShadowResponse);
                float hiClip = min(1.0, uHighlightResponse);
                col = clamp(col, vec3(loClip), vec3(hiClip));

                // 7. 4-tap unsharp mask sharpening
                if (uSharpening > 0.0001) {
                    vec2 px = 1.0 / max(uResolution, vec2(1.0));
                    vec3 pR = texture(uSourceTex, clamp(safeUv + vec2(px.x, 0.0), 0.0, 1.0)).rgb;
                    vec3 pL = texture(uSourceTex, clamp(safeUv - vec2(px.x, 0.0), 0.0, 1.0)).rgb;
                    vec3 pD = texture(uSourceTex, clamp(safeUv + vec2(0.0, px.y), 0.0, 1.0)).rgb;
                    vec3 pU = texture(uSourceTex, clamp(safeUv - vec2(0.0, px.y), 0.0, 1.0)).rgb;
                    vec3 blur = (pR + pL + pD + pU) * 0.25;
                    col += (src - blur) * (uSharpening * 0.75 * uStrength);
                }

                // 8. Sensor noise & clumped film grain
                if (uNoise > 0.0001) {
                    float nMask = 1.0 - smoothstep(0.1, 0.8, lum);
                    float scale = uNoise * (0.5 + nMask * 0.5) * uStrength;
                    float n1 = detHash(u + 1.0, vec2(12.9898, 78.233));
                    if (uMonochrome > 0.5) {
                        col += vec3(n1 * scale);
                    } else {
                        float n2 = detHash(u + 1.5, vec2(39.346, 11.135));
                        float n3 = detHash(u + 2.0, vec2(73.156, 52.235));
                        col += vec3(n1, n2, n3) * scale;
                    }
                }

                if (uGrainAmount > 0.0001) {
                    vec2 pix = u * uResolution;
                    vec2 gCell = floor(pix / max(uGrainSize, 0.5));
                    float fine = detHash(pix + vec2(3.1, 7.3), vec2(12.9898, 78.233));
                    float clumped = detHash(gCell + vec2(1.618, 2.718), vec2(24.197, 57.319));
                    float gVal = mix(fine, clumped, uGrainRoughness);
                    col += vec3(gVal * uGrainAmount * uStrength);
                }

                // 9. JPEG quantization
                if (jpegStr > 0.0001) {
                    float levels = 256.0 * (1.0 - jpegStr) + 32.0 * jpegStr;
                    col = floor(clamp(col, 0.0, 1.0) * levels) / levels;
                }

                // 10. Optical corner falloff
                if (lensDist > 0.0001) {
                    float cDist = length(safeUv - 0.5);
                    float falloff = clamp(1.0 - smoothstep(0.35, 0.85, cDist) * (lensDist * 2.2), 0.0, 1.0);
                    col *= falloff;
                }

                outGraded = vec4(clamp(col, 0.0, 1.0), 1.0);
                // Store masks in R/G and original luminance in B for focus peaking/zebra if needed
                outMasks = vec4(hMask, bMask, rec709Lum(origSample), 1.0);
            }
        """.trimIndent()
    }

    val PASS1_GRADE_2D_FRAG: String = buildPass1Fragment(useExternalOes = false)
    val PASS1_GRADE_OES_FRAG: String = buildPass1Fragment(useExternalOes = true)

    val PASS2_BLUR_FRAG = """
        #version 300 es
        precision highp float;

        in vec2 vTexCoord;
        uniform sampler2D uMaskTex;
        uniform vec2 uDirection;
        uniform int uTapCount;
        uniform float uWeights[${GaussianBlurKernel.WEIGHT_COUNT}];
        out vec4 outBlurred;

        void main() {
            vec4 sum = vec4(0.0);
            for (int i = -${GaussianBlurKernel.MAX_HALF_TAPS}; i <= ${GaussianBlurKernel.MAX_HALF_TAPS}; i++) {
                if (i < -uTapCount || i > uTapCount) continue;
                vec2 uv = clamp(vTexCoord + uDirection * float(i), vec2(0.0), vec2(1.0));
                sum += texture(uMaskTex, uv) * uWeights[i + ${GaussianBlurKernel.MAX_HALF_TAPS}];
            }
            outBlurred = sum;
        }
    """.trimIndent()

    fun buildPass3CompositeFragment(useExternalOesForOrig: Boolean): String {
        val extDirective = if (useExternalOesForOrig) {
            "#extension GL_OES_EGL_image_external_essl3 : require\n"
        } else {
            ""
        }
        val origSampler = if (useExternalOesForOrig) "samplerExternalOES" else "sampler2D"

        return """
            #version 300 es
            $extDirective
            precision highp float;

            in vec2 vTexCoord;
            uniform $origSampler uOrigTex;
            uniform sampler2D uGradedTex;
            uniform sampler2D uGlowTex;
            uniform vec2 uOrigUvScaleOffset; // reserved
            uniform vec2 uResolution;
            uniform float uStrength;
            uniform float uHalationStrength;
            uniform vec3 uHalationColor;
            uniform float uBloomStrength;
            uniform vec3 uShadowTint;
            uniform vec3 uHighlightTint;
            uniform float uFade;
            uniform float uLightLeakStrength;
            uniform vec3 uLightLeakColor;
            uniform vec2 uLightLeakOrigin;
            uniform float uVignetteStrength;
            uniform float uVignetteRadius;
            uniform float uVignetteSoftness;
            uniform float uMonochrome;
            uniform float uRecipeContrast;
            uniform float uRecipeSaturation;
            uniform float uFocusPeakingEnabled;
            uniform float uZebraEnabled;
            uniform mat4 uOrigTexMatrix;

            out vec4 fragColor;

            float rec709Lum(vec3 c) {
                return dot(c, vec3(0.2126, 0.7152, 0.0722));
            }

            void main() {
                vec4 graded = texture(uGradedTex, vTexCoord);
                vec4 glow = texture(uGlowTex, vTexCoord);
                vec3 col = graded.rgb;

                // Halation & bloom
                col += uHalationColor * (glow.r * uHalationStrength * 0.9);
                col += vec3(glow.g * uBloomStrength * 0.65);

                // Split shadow / highlight tint
                float fLum = rec709Lum(col);
                float sw = 1.0 - smoothstep(0.0, 0.55, fLum);
                float hw = smoothstep(0.45, 1.0, fLum);
                col += uShadowTint * sw + uHighlightTint * hw;

                // Matte fade
                if (uFade > 0.0001) {
                    col = col * (1.0 - uFade) + vec3(uFade);
                }

                // Light leak (screen blend)
                if (uLightLeakStrength > 0.0001) {
                    vec2 d = (vTexCoord - uLightLeakOrigin) * vec2(1.0, 1.4);
                    float leakBloom = exp(-dot(d, d) * 5.0);
                    float streak = exp(-pow(abs(vTexCoord.x - uLightLeakOrigin.x), 2.0) * 60.0) *
                        (0.6 + 0.4 * sin(vTexCoord.y * 9.0 + uLightLeakOrigin.y * 3.0));
                    float leak = clamp(leakBloom + streak * 0.5, 0.0, 1.0) * uLightLeakStrength;
                    vec3 leakCol = uLightLeakColor * leak;
                    col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - leakCol);
                }

                // Film vignette
                if (uVignetteStrength > 0.0001) {
                    float inner = max(0.05, uVignetteRadius * 0.6);
                    float outer = max(inner + 0.05, uVignetteRadius * 0.6 + uVignetteSoftness * 0.85);
                    float dist = length((vTexCoord - 0.5) * vec2(1.15, 1.0));
                    float edge = smoothstep(inner, outer, dist);
                    float vig = clamp(1.0 - edge * uVignetteStrength, 0.0, 1.0);
                    col *= vig;
                }

                col = clamp(col, 0.0, 1.0);

                // Monochrome collapse
                if (uMonochrome > 0.5) {
                    float mL = clamp(rec709Lum(col), 0.0, 1.0);
                    col = vec3(mL);
                }

                // Fine editor contrast & saturation adjustments
                if (abs(uRecipeContrast) > 0.001) {
                    col = clamp((col - 0.5) * (1.0 + uRecipeContrast) + 0.5, 0.0, 1.0);
                }
                if (abs(uRecipeSaturation) > 0.001 && uMonochrome < 0.5) {
                    float cLum = rec709Lum(col);
                    col = clamp(vec3(cLum) + (col - vec3(cLum)) * (1.0 + uRecipeSaturation), 0.0, 1.0);
                }

                // Blend with original by film strength
                vec2 origUv = (uOrigTexMatrix * vec4(vTexCoord, 0.0, 1.0)).xy;
                vec3 orig = texture(uOrigTex, clamp(origUv, 0.0, 1.0)).rgb;
                vec3 finalCol = clamp(mix(orig, col, uStrength), 0.0, 1.0);

                // Live viewfinder HUD overlays (preview only)
                if (uFocusPeakingEnabled > 0.5) {
                    vec2 px = 1.0 / max(uResolution, vec2(1.0));
                    float gL = rec709Lum(texture(uGradedTex, vTexCoord - vec2(px.x, 0.0)).rgb);
                    float gR = rec709Lum(texture(uGradedTex, vTexCoord + vec2(px.x, 0.0)).rgb);
                    float gU = rec709Lum(texture(uGradedTex, vTexCoord - vec2(0.0, px.y)).rgb);
                    float gD = rec709Lum(texture(uGradedTex, vTexCoord + vec2(0.0, px.y)).rgb);
                    float edgeMag = length(vec2(gR - gL, gD - gU));
                    if (edgeMag > 0.16) {
                        // AccentHudCyan (#00F0FF)
                        finalCol = mix(finalCol, vec3(0.0, 0.941, 1.0), 0.85);
                    }
                }

                if (uZebraEnabled > 0.5) {
                    float outLum = rec709Lum(finalCol);
                    if (outLum >= 0.95) {
                        float stripe = mod(gl_FragCoord.x + gl_FragCoord.y, 12.0);
                        if (stripe < 5.0) {
                            finalCol = mix(finalCol, vec3(0.961, 0.620, 0.043), 0.75);
                        }
                    }
                }

                fragColor = vec4(finalCol, 1.0);
            }
        """.trimIndent()
    }

    val PASS3_COMPOSITE_2D_FRAG: String = buildPass3CompositeFragment(useExternalOesForOrig = false)
    val PASS3_COMPOSITE_OES_FRAG: String = buildPass3CompositeFragment(useExternalOesForOrig = true)

    fun compileProgram(vertexSource: String, fragmentSource: String): Int {
        val vs = compileShader(GLES30.GL_VERTEX_SHADER, vertexSource)
        val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fragmentSource)
        if (vs == 0 || fs == 0) {
            if (vs != 0) GLES30.glDeleteShader(vs)
            if (fs != 0) GLES30.glDeleteShader(fs)
            return 0
        }
        val program = GLES30.glCreateProgram()
        GLES30.glAttachShader(program, vs)
        GLES30.glAttachShader(program, fs)
        GLES30.glLinkProgram(program)
        val linked = IntArray(1)
        GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linked, 0)
        GLES30.glDeleteShader(vs)
        GLES30.glDeleteShader(fs)
        if (linked[0] == 0) {
            Log.e(TAG, "Program link error: ${GLES30.glGetProgramInfoLog(program)}")
            GLES30.glDeleteProgram(program)
            return 0
        }
        return program
    }

    private fun compileShader(type: Int, source: String): Int {
        val shader = GLES30.glCreateShader(type)
        GLES30.glShaderSource(shader, source)
        GLES30.glCompileShader(shader)
        val compiled = IntArray(1)
        GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, compiled, 0)
        if (compiled[0] == 0) {
            Log.e(TAG, "Shader compile error ($type): ${GLES30.glGetShaderInfoLog(shader)}")
            GLES30.glDeleteShader(shader)
            return 0
        }
        return shader
    }
}

/**
 * Per-program uniform location cache. Looking up ~60 uniform locations every frame
 * through JNI dominated preview CPU time; locations are immutable for a linked program.
 */
internal class UniformCache(private val program: Int) {
    private val locations = HashMap<String, Int>(64)

    operator fun get(name: String): Int = locations.getOrPut(name) {
        GLES30.glGetUniformLocation(program, name)
    }
}
