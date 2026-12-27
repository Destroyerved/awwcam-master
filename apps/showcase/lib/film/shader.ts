// Copied from apps/web/src/rendering/shaders/base.frag.ts by "npm run sync". Change it there.
export const baseFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;

// Intensity mix uniform (0.0 = raw neutral Rec.709 L, 1.0 = full filter effect)
uniform float u_intensity;

// Core tone processing uniforms
uniform float u_exposure;
uniform float u_blackPoint;
uniform float u_whitePoint;
uniform float u_gamma;
uniform float u_contrast;

// Advanced tonal split uniforms
uniform float u_shadows;
uniform float u_highlights;
uniform float u_blacksTrim;
uniform float u_whitesTrim;

// Effects uniforms
uniform float u_vignetteStrength;
uniform float u_grainAmount;
uniform float u_grainSeed;
uniform float u_grainSize;
uniform float u_sharpness;

// Darkroom Duotone Tone uniforms (used when u_monochrome > 0)
uniform vec3 u_shadowColor;
uniform vec3 u_midtoneColor;
uniform vec3 u_highlightColor;
uniform float u_tintIntensity;

// 3-Way Color Balance Palette uniforms (applied to color images)
uniform vec3 u_shadowTintColor;
uniform vec3 u_midtoneTintColor;
uniform vec3 u_highlightTintColor;
uniform float u_paletteStrength;

// Color vs Monochrome conversion uniform (0.0 = full color feed pass-through, 1.0 = monochrome / tone graded)
uniform float u_monochrome;

// Ordered Dithering mode (0.0 = none, 1.0 = bayer4x4, 2.0 = bayer8x8)
uniform float u_ditherMode;

// --- COLOR TREATMENT UNIFORMS ---
// 0.0 = none, 1.0 = monochrome, 2.0 = duotone
uniform float u_colorTreatmentType;

// Monochrome treatment uniforms
uniform vec3 u_monoColor;
uniform float u_monoHasTint;
uniform float u_monoStrength;
uniform float u_monoContrast;
uniform float u_monoBlackPoint;
uniform float u_monoWhitePoint;

// Duotone treatment uniforms
uniform vec3 u_duoShadowColor;
uniform vec3 u_duoHighlightColor;
uniform float u_duoStrength;
uniform float u_duoMidpoint;
uniform float u_duoContrast;
uniform float u_duoBlackPoint;
uniform float u_duoWhitePoint;

// --- DIGICAM UNIFORMS ---
uniform float u_digicamEnable;
uniform mat3 u_digicamColorMatrix;
uniform vec3 u_digicamWhiteBalance;
uniform float u_digicamContrast;
uniform float u_digicamSaturation;
uniform float u_digicamHighlightClip;
uniform float u_digicamShadowClip;
uniform float u_digicamSharpening;
uniform float u_digicamNoise;
uniform float u_digicamJpegStrength;
uniform float u_digicamFlash;
uniform float u_digicamLensDistortion;
uniform float u_digicamChromaticAberration;

// Analog film character (all 0 for CCD profiles)
uniform float u_filmFade;
uniform float u_filmHalation;
uniform float u_filmHalationThreshold;
uniform vec3 u_filmHalationColor;
uniform float u_filmBloom;
uniform float u_filmBloomThreshold;
uniform float u_filmStrength;
uniform float u_filmMonochrome;
uniform float u_filmToneBlackPoint;
uniform float u_filmToneWhitePoint;
uniform float u_filmToneGamma;
uniform float u_filmToneShadows;
uniform float u_filmToneMidtones;
uniform float u_filmToneHighlights;
uniform float u_filmLightLeak;
uniform vec3 u_filmLeakColor;
uniform vec2 u_filmLeakOrigin;
uniform float u_filmVignette;
uniform vec3 u_filmShadowTint;
uniform vec3 u_filmHighlightTint;

// Crop transform shared with the vertex shader, used to place film effects in frame space
uniform vec2 u_uvScale;
uniform vec2 u_uvOffset;

in vec2 v_texCoord;
out vec4 fragColor;

// 4x4 Bayer Matrix
const float bayer4x4[16] = float[16](
   0.0 / 16.0,  8.0 / 16.0,  2.0 / 16.0, 10.0 / 16.0,
  12.0 / 16.0,  4.0 / 16.0, 14.0 / 16.0,  6.0 / 16.0,
   3.0 / 16.0, 11.0 / 16.0,  1.0 / 16.0,  9.0 / 16.0,
  15.0 / 16.0,  7.0 / 16.0, 13.0 / 16.0,  5.0 / 16.0
);

// 8x8 Bayer Matrix
const float bayer8x8[64] = float[64](
   0.0/64.0, 32.0/64.0,  8.0/64.0, 40.0/64.0,  2.0/64.0, 34.0/64.0, 10.0/64.0, 42.0/64.0,
  48.0/64.0, 16.0/64.0, 56.0/64.0, 24.0/64.0, 50.0/64.0, 18.0/64.0, 58.0/64.0, 26.0/64.0,
  12.0/64.0, 44.0/64.0,  4.0/64.0, 36.0/64.0, 14.0/64.0, 46.0/64.0,  6.0/64.0, 38.0/64.0,
  60.0/64.0, 28.0/64.0, 52.0/64.0, 20.0/64.0, 62.0/64.0, 30.0/64.0, 54.0/64.0, 22.0/64.0,
   3.0/64.0, 35.0/64.0, 11.0/64.0, 43.0/64.0,  1.0/64.0, 33.0/64.0,  9.0/64.0, 41.0/64.0,
  51.0/64.0, 19.0/64.0, 59.0/64.0, 27.0/64.0, 49.0/64.0, 17.0/64.0, 57.0/64.0, 25.0/64.0,
  15.0/64.0, 47.0/64.0,  7.0/64.0, 39.0/64.0, 13.0/64.0, 45.0/64.0,  5.0/64.0, 37.0/64.0,
  63.0/64.0, 31.0/64.0, 55.0/64.0, 23.0/64.0, 61.0/64.0, 29.0/64.0, 53.0/64.0, 21.0/64.0
);

void main() {
  vec2 tc = v_texCoord;

  // Digicam Lens Geometry: Barrel distortion & JPEG coordinate blockiness
  if (u_digicamEnable > 0.5) {
    if (u_digicamLensDistortion > 0.0001) {
      vec2 cc = tc - 0.5;
      float distSq = dot(cc, cc);
      tc = tc + cc * distSq * (u_digicamLensDistortion * 0.8);
    }
    if (u_digicamJpegStrength > 0.0001) {
      // The live preview has fewer pixels than the photo, so its blocks shrink along with it.
      // Otherwise the preview would look much coarser than what is saved.
      float previewScale = min(max(u_resolution.x, u_resolution.y) / 1440.0, 1.0);
      float blockSize = (1.0 + u_digicamJpegStrength * 3.0) * previewScale;
      if (blockSize > 1.0) {
        vec2 gridRes = u_resolution / blockSize;
        tc = floor(tc * gridRes) / gridRes;
      }
    }
  }

  // Digicam Lens Chromatic Aberration & Texture Sampling
  vec4 color;
  if (u_digicamEnable > 0.5 && u_digicamChromaticAberration > 0.0001) {
    vec2 cc = tc - 0.5;
    vec2 aberrDir = normalize(cc + vec2(0.0001));
    float dist = length(cc);
    vec2 offset = aberrDir * (dist * u_digicamChromaticAberration * 2.0);
    float r = texture(u_videoTexture, clamp(tc + offset, 0.0, 1.0)).r;
    float g = texture(u_videoTexture, clamp(tc, 0.0, 1.0)).g;
    float b = texture(u_videoTexture, clamp(tc - offset, 0.0, 1.0)).b;
    color = vec4(r, g, b, 1.0);
  } else {
    color = texture(u_videoTexture, clamp(tc, 0.0, 1.0));
  }

  // --- DIGICAM SENSOR & COLOR PIPELINE ---
  if (u_digicamEnable > 0.5) {
    vec3 rawSensorRgb = color.rgb;

    // 1. White Balance
    color.rgb *= u_digicamWhiteBalance;

    // 2. Color Matrix
    color.rgb = clamp(u_digicamColorMatrix * color.rgb, 0.0, 1.0);

    // 3. Saturation
    float lum = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
    color.rgb = mix(vec3(lum), color.rgb, u_digicamSaturation);

    // 4. Direct Flash Radial Falloff & Center Intensity
    if (u_digicamFlash > 0.0) {
      float dist = length(v_texCoord - vec2(0.5, 0.5));
      float flashMask = 1.0 - smoothstep(0.1, 0.7, dist);
      color.rgb += flashMask * u_digicamFlash * 0.4;
      color.rgb -= smoothstep(0.4, 0.9, dist) * u_digicamFlash * 0.3;
    }

    // 5. Film Tone Curve & Digicam Contrast
    float tcDenom = max(u_filmToneWhitePoint - u_filmToneBlackPoint, 0.0001);
    if (
      u_filmToneBlackPoint > 0.0001 ||
      u_filmToneWhitePoint < 0.9999 ||
      abs(u_filmToneGamma - 1.0) > 0.001 ||
      abs(u_filmToneShadows) > 0.0001 ||
      abs(u_filmToneMidtones) > 0.0001 ||
      abs(u_filmToneHighlights) > 0.0001
    ) {
      vec3 tc = clamp((color.rgb - u_filmToneBlackPoint) / tcDenom, 0.0, 1.0);
      tc = pow(max(tc, vec3(0.0)), vec3(1.0 / max(u_filmToneGamma, 0.1)));
      vec3 sW = 1.0 - smoothstep(0.0, 0.5, tc);
      vec3 hW = smoothstep(0.5, 1.0, tc);
      vec3 mW = max(vec3(0.0), 1.0 - sW - hW);
      tc = clamp(
        tc +
          u_filmToneShadows * sW * (1.0 - tc) * 0.4 +
          u_filmToneMidtones * mW * 0.25 +
          u_filmToneHighlights * hW * tc * 0.4,
        0.0,
        1.0
      );
      color.rgb = tc;
    }
    color.rgb = (color.rgb - 0.5) * u_digicamContrast + 0.5;

    // 6. Highlight & Shadow Clipping / Response
    color.rgb = clamp(color.rgb, max(0.0, u_digicamShadowClip), min(1.0, u_digicamHighlightClip));

    // 7. Unsharp Mask Sharpening. Detail is measured in the camera picture before the look is
    // applied; measured against the finished colours, every colour change would count as detail.
    if (u_digicamSharpening > 0.0) {
      vec3 s0 = texture(u_videoTexture, clamp(tc + vec2(u_texelSize.x, 0.0), 0.0, 1.0)).rgb;
      vec3 s1 = texture(u_videoTexture, clamp(tc - vec2(u_texelSize.x, 0.0), 0.0, 1.0)).rgb;
      vec3 s2 = texture(u_videoTexture, clamp(tc + vec2(0.0, u_texelSize.y), 0.0, 1.0)).rgb;
      vec3 s3 = texture(u_videoTexture, clamp(tc - vec2(0.0, u_texelSize.y), 0.0, 1.0)).rgb;
      vec3 blur = (s0 + s1 + s2 + s3) * 0.25;
      color.rgb += (rawSensorRgb - blur) * u_digicamSharpening * 0.75;
    }

    // 8. Digicam Sensor Noise
    if (u_digicamNoise > 0.0) {
      float n1 = fract(sin(dot(v_texCoord + u_grainSeed, vec2(12.9898, 78.233))) * 43758.5453) * 2.0 - 1.0;
      float n2 = fract(sin(dot(v_texCoord + u_grainSeed * 1.5, vec2(39.346, 11.135))) * 43758.5453) * 2.0 - 1.0;
      float n3 = fract(sin(dot(v_texCoord + u_grainSeed * 2.0, vec2(73.156, 52.235))) * 43758.5453) * 2.0 - 1.0;
      float noiseMask = 1.0 - smoothstep(0.1, 0.8, lum);
      color.rgb += vec3(n1, n2, n3) * u_digicamNoise * (0.5 + noiseMask * 0.5);
    }

    // 9. JPEG Artifacts (Quantization)
    if (u_digicamJpegStrength > 0.0001) {
      float quantLevels = mix(256.0, 32.0, u_digicamJpegStrength);
      color.rgb = floor(color.rgb * quantLevels) / quantLevels;
    }

    // 10. Lens Optical Vignette Falloff
    if (u_digicamLensDistortion > 0.0001) {
      float cornerDist = length(tc - 0.5);
      float lensFalloff = 1.0 - smoothstep(0.35, 0.85, cornerDist) * (u_digicamLensDistortion * 2.2);
      color.rgb *= clamp(lensFalloff, 0.0, 1.0);
    }

    // 11. Analog film character, positioned in frame space so leaks and vignettes hug the visible frame
    vec2 filmScale = length(u_uvScale) > 0.0001 ? u_uvScale : vec2(1.0);
    vec2 frameUv = (v_texCoord - 0.5 - u_uvOffset) / filmScale + 0.5;
    // Halation: light scattering back through the film base paints a warm glow around highlights
    if (u_filmHalation > 0.0001) {
      float halThresh = u_filmHalationThreshold > 0.05 ? u_filmHalationThreshold : 0.72;
      vec3 halColor = length(u_filmHalationColor) > 0.01 ? u_filmHalationColor : vec3(1.0, 0.32, 0.12);
      float glow = 0.0;
      vec2 radius = u_texelSize * 9.0;
      for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.785398;
        vec2 dir = vec2(cos(angle), sin(angle));
        vec3 near = texture(u_videoTexture, clamp(tc + dir * radius, 0.0, 1.0)).rgb;
        vec3 far = texture(u_videoTexture, clamp(tc + dir * radius * 2.5, 0.0, 1.0)).rgb;
        glow += smoothstep(halThresh, 1.0, dot(near, vec3(0.2126, 0.7152, 0.0722)));
        glow += 0.6 * smoothstep(halThresh, 1.0, dot(far, vec3(0.2126, 0.7152, 0.0722)));
      }
      glow /= 12.8;
      color.rgb += halColor * glow * u_filmHalation * 0.9;
    }

    // Bloom: soft optical highlight glow around specular sources
    if (u_filmBloom > 0.0001) {
      float bloomThresh = u_filmBloomThreshold > 0.05 ? u_filmBloomThreshold : 0.75;
      float bloomGlow = 0.0;
      vec2 bRadius = u_texelSize * 12.0;
      for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.785398;
        vec2 dir = vec2(cos(angle), sin(angle));
        vec3 nearB = texture(u_videoTexture, clamp(tc + dir * bRadius, 0.0, 1.0)).rgb;
        vec3 farB = texture(u_videoTexture, clamp(tc + dir * bRadius * 2.0, 0.0, 1.0)).rgb;
        bloomGlow += smoothstep(bloomThresh, 1.0, dot(nearB, vec3(0.2126, 0.7152, 0.0722)));
        bloomGlow += 0.5 * smoothstep(bloomThresh, 1.0, dot(farB, vec3(0.2126, 0.7152, 0.0722)));
      }
      bloomGlow /= 12.0;
      color.rgb += vec3(bloomGlow * u_filmBloom * 0.65);
    }

    // Split tint: shadows and highlights drift toward the stock's dye response
    float filmLum = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
    color.rgb += u_filmShadowTint * (1.0 - smoothstep(0.0, 0.55, filmLum));
    color.rgb += u_filmHighlightTint * smoothstep(0.45, 1.0, filmLum);

    // Matte fade: lifted blacks, highlights untouched
    color.rgb = color.rgb * (1.0 - u_filmFade) + u_filmFade;

    // Light leak: screen-blended bleed from one corner plus a soft streak along the nearest edge
    if (u_filmLightLeak > 0.0001) {
      vec2 fromOrigin = (frameUv - u_filmLeakOrigin) * vec2(1.0, 1.4);
      float bloom = exp(-dot(fromOrigin, fromOrigin) * 5.0);
      float streak = exp(-pow(abs(frameUv.x - u_filmLeakOrigin.x), 2.0) * 60.0) * (0.6 + 0.4 * sin(frameUv.y * 9.0 + u_filmLeakOrigin.y * 3.0));
      float leak = clamp(bloom + streak * 0.5, 0.0, 1.0) * u_filmLightLeak;
      color.rgb = 1.0 - (1.0 - color.rgb) * (1.0 - u_filmLeakColor * leak);
    }

    // Plastic-lens vignette
    if (u_filmVignette > 0.0001) {
      float edge = smoothstep(0.25, 0.85, length((frameUv - 0.5) * vec2(1.15, 1.0)));
      color.rgb *= 1.0 - edge * u_filmVignette;
    }

    // Monochrome stock output collapse (guarantees R == G == B for B&W films)
    if (u_filmMonochrome > 0.5) {
      float monoOut = dot(clamp(color.rgb, 0.0, 1.0), vec3(0.2126, 0.7152, 0.0722));
      color.rgb = vec3(monoOut);
    }

    color.rgb = mix(rawSensorRgb, clamp(color.rgb, 0.0, 1.0), clamp(u_filmStrength, 0.0, 1.0));
    color.rgb = clamp(color.rgb, 0.0, 1.0);
  }
  // --- END DIGICAM PIPELINE ---

  // 2. Rec.709 Neutral Luminance
  float baseL = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
  float L = baseL;

  // 3. Exposure scaling: L *= pow(2, u_exposure)
  L *= pow(2.0, u_exposure);

  // 4. Levels remap using blackPoint and whitePoint
  L = clamp((L - u_blackPoint) / max(u_whitePoint - u_blackPoint, 0.0001), 0.0, 1.0);

  // 5. Gamma tone curve
  L = pow(L, 1.0 / max(u_gamma, 0.0001));

  // 6. Contrast adjustment pivoted around midpoint (0.5)
  L = (L - 0.5) * u_contrast + 0.5;
  L = clamp(L, 0.0, 1.0);

  // 7. Smoothstep-weighted Shadows / Highlights split adjustment
  if (abs(u_shadows) > 0.0001 || abs(u_highlights) > 0.0001) {
    float shadowWeight = 1.0 - smoothstep(0.0, 0.5, L);
    float highlightWeight = smoothstep(0.5, 1.0, L);
    L += u_shadows * shadowWeight * (1.0 - L) * 0.4;
    L += u_highlights * highlightWeight * L * 0.4;
    L = clamp(L, 0.0, 1.0);
  }

  // 8. Separate Blacks / Whites extreme trim
  if (abs(u_blacksTrim) > 0.0001 || abs(u_whitesTrim) > 0.0001) {
    float blackTrimWeight = 1.0 - smoothstep(0.0, 0.2, L);
    float whiteTrimWeight = smoothstep(0.8, 1.0, L);
    L += u_blacksTrim * blackTrimWeight * 0.2;
    L += u_whitesTrim * whiteTrimWeight * 0.2;
    L = clamp(L, 0.0, 1.0);
  }

  // 9. 4-Tap Unsharp-Mask Sharpness stage
  if (abs(u_sharpness) > 0.0001) {
    vec4 s0 = texture(u_videoTexture, v_texCoord + vec2(u_texelSize.x, 0.0));
    vec4 s1 = texture(u_videoTexture, v_texCoord - vec2(u_texelSize.x, 0.0));
    vec4 s2 = texture(u_videoTexture, v_texCoord + vec2(0.0, u_texelSize.y));
    vec4 s3 = texture(u_videoTexture, v_texCoord - vec2(0.0, u_texelSize.y));
    float l0 = dot(s0.rgb, vec3(0.2126, 0.7152, 0.0722));
    float l1 = dot(s1.rgb, vec3(0.2126, 0.7152, 0.0722));
    float l2 = dot(s2.rgb, vec3(0.2126, 0.7152, 0.0722));
    float l3 = dot(s3.rgb, vec3(0.2126, 0.7152, 0.0722));
    float blurL = (l0 + l1 + l2 + l3) * 0.25;
    float highFreq = baseL - blurL;
    L += highFreq * u_sharpness * 1.5;
    L = clamp(L, 0.0, 1.0);
  }

  // 10. Smooth Radial Vignette
  if (u_vignetteStrength > 0.001) {
    vec2 uvFromCenter = v_texCoord - vec2(0.5);
    float dist = length(uvFromCenter);
    float vig = 1.0 - smoothstep(0.3, 0.85, dist) * u_vignetteStrength * 1.8;
    L *= clamp(vig, 0.0, 1.0);
  }

  // 11. Procedural Per-Pixel Film Grain
  if (u_grainAmount > 0.0001) {
    vec2 grainCoord = (v_texCoord * u_resolution) / max(u_grainSize, 0.5);
    float noise = fract(sin(dot(grainCoord + vec2(u_grainSeed, u_grainSeed * 1.6180339887), vec2(12.9898, 78.233))) * 43758.5453) * 2.0 - 1.0;
    L += noise * u_grainAmount;
    L = clamp(L, 0.0, 1.0);
  }

  // 11b. Ordered 1-Bit Bayer Dithering
  if (u_ditherMode > 0.5) {
    float threshold = 0.5;
    if (u_ditherMode > 1.5) {
      int bx = int(mod(gl_FragCoord.x, 8.0));
      int by = int(mod(gl_FragCoord.y, 8.0));
      threshold = bayer8x8[by * 8 + bx];
    } else {
      int bx = int(mod(gl_FragCoord.x, 4.0));
      int by = int(mod(gl_FragCoord.y, 4.0));
      threshold = bayer4x4[by * 4 + bx];
    }
    L = L < threshold ? 0.0 : 1.0;
  }

  // 12. Mix neutral raw Rec.709 L vs full-filter L in-shader
  L = mix(baseL, L, clamp(u_intensity, 0.0, 1.0));

  // 13. Color adjustment ratio derived from luminance curve
  float lumaRatio = baseL > 0.0001 ? (L / baseL) : 1.0;
  vec3 colorAdjusted = baseL > 0.0001 ? clamp(color.rgb * lumaRatio, 0.0, 1.0) : vec3(L);

  // 14. 3-Way Color Balance (Lift / Gamma / Gain) Palette Grading on colorAdjusted
  if (u_paletteStrength > 0.0001) {
    float pStr = clamp(u_paletteStrength, 0.0, 1.0);
    // Per-zone strength multipliers: shadows and highlights push up to 1.4x base strength
    float shadowStrength = min(pStr * 1.4, 1.0);
    float highlightStrength = min(pStr * 1.4, 1.0);
    float midtoneStrength = pStr;

    // High-strength dominance boost for rich cinematic/neon grades (>0.7)
    float highBoost = smoothstep(0.7, 1.0, pStr);

    float shadowWeight = 1.0 - smoothstep(0.0, 0.5, L);
    float highlightWeight = smoothstep(0.5, 1.0, L);
    float midtoneWeight = max(0.0, 1.0 - shadowWeight - highlightWeight);

    vec3 tinted = colorAdjusted;

    // Shadows (Lift): tint dark tones with aggressive color dominance at high strength
    vec3 shadowGraded = tinted * (u_shadowTintColor * 2.0);
    vec3 deepShadowDominance = mix(shadowGraded, u_shadowTintColor * (L * 2.0 + 0.1), highBoost * 0.6);
    tinted = mix(tinted, deepShadowDominance, shadowWeight * shadowStrength);

    // Midtones (Gamma): tint mid tones preserving luminance
    vec3 midtoneGraded = tinted * (u_midtoneTintColor * 2.0);
    tinted = mix(tinted, midtoneGraded, midtoneWeight * midtoneStrength);

    // Highlights (Gain): tint light tones without artificial ceiling
    vec3 highlightGraded = mix(tinted, u_highlightTintColor, 0.85);
    vec3 highHighlightDominance = mix(highlightGraded, u_highlightTintColor, highBoost * 0.4);
    tinted = mix(tinted, highHighlightDominance, highlightWeight * highlightStrength);

    colorAdjusted = clamp(tinted, 0.0, 1.0);
  }

  // 15. Monochrome blend: 0.0 = full color (colorAdjusted), 1.0 = grayscale (vec3(L))
  vec3 finalColorRgb = mix(colorAdjusted, vec3(L), clamp(u_monochrome, 0.0, 1.0));

  // 16. Darkroom Duotone stage (only applies when u_monochrome > 0 and tint is active)
  if (u_monochrome > 0.001 && u_tintIntensity > 0.0001) {
    vec3 duotoneColor;
    if (L < 0.5) {
      duotoneColor = mix(u_shadowColor, u_midtoneColor, L * 2.0);
    } else {
      duotoneColor = mix(u_midtoneColor, u_highlightColor, (L - 0.5) * 2.0);
    }
    finalColorRgb = mix(finalColorRgb, duotoneColor, clamp(u_tintIntensity, 0.0, 1.0));
  }

  // 17. Custom Color Treatment stage (Monochrome & Duotone)
  if (u_colorTreatmentType > 0.5) {
    float treatBaseL = dot(finalColorRgb, vec3(0.2126, 0.7152, 0.0722));

    if (u_colorTreatmentType < 1.5) {
      // MONOCHROME TREATMENT
      // 1. Levels remap using blackPoint and whitePoint
      float monoL = clamp((treatBaseL - u_monoBlackPoint) / max(u_monoWhitePoint - u_monoBlackPoint, 0.0001), 0.0, 1.0);
      // 2. Contrast adjustment pivoted around midpoint (0.5)
      monoL = clamp((monoL - 0.5) * u_monoContrast + 0.5, 0.0, 1.0);

      // 3. Luminance-preserving colorization
      vec3 monoOutput = vec3(monoL);
      if (u_monoHasTint > 0.5 && u_monoStrength > 0.0001) {
        vec3 tinted;
        if (monoL < 0.5) {
          // Shadows smoothly anchor to pure black (0,0,0)
          tinted = mix(vec3(0.0), u_monoColor, monoL * 2.0);
        } else {
          // Highlights smoothly anchor to pure white (1,1,1)
          tinted = mix(u_monoColor, vec3(1.0), (monoL - 0.5) * 2.0);
        }
        monoOutput = mix(vec3(monoL), tinted, clamp(u_monoStrength, 0.0, 1.0));
      }
      finalColorRgb = monoOutput;
    } else {
      // DUOTONE TREATMENT
      float duoL = clamp((treatBaseL - u_duoBlackPoint) / max(u_duoWhitePoint - u_duoBlackPoint, 0.0001), 0.0, 1.0);
      duoL = clamp((duoL - 0.5) * u_duoContrast + 0.5, 0.0, 1.0);

      float m = clamp(u_duoMidpoint, 0.01, 0.99);
      float gamma = log(0.5) / log(m);
      float t = duoL <= 0.0 ? 0.0 : (duoL >= 1.0 ? 1.0 : clamp(pow(duoL, gamma), 0.0, 1.0));

      vec3 duoColor = mix(u_duoShadowColor, u_duoHighlightColor, t);
      finalColorRgb = mix(finalColorRgb, duoColor, clamp(u_duoStrength, 0.0, 1.0));
    }
  }

  finalColorRgb = clamp(finalColorRgb, 0.0, 1.0);
  fragColor = vec4(finalColorRgb, color.a);
}
`;
