export const oneBitFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_resolution;
uniform float u_time;

// 1-BIT Tuning Uniforms
uniform float u_oneBitIntensity;    // 0.0 to 1.0 (default 1.0)
uniform float u_oneBitThreshold;    // 0.0 to 1.0 (default 0.50)
uniform float u_oneBitContrast;     // 0.5 to 2.0 (default 1.20)
uniform float u_oneBitDitherSize;   // 1.0 to 8.0 (default 2.0)
uniform float u_oneBitMatrixType;   // 1.0 = 4x4, 2.0 = 8x8 (default 2.0)
uniform vec3 u_oneBitInkColor;      // Ink/Dark color (default ~#0A0A0A)
uniform vec3 u_oneBitPaperColor;    // Paper/Light color (default ~#F5F5F0)

// Legacy compatibility
uniform float u_ditherMode;

in vec2 v_texCoord;
out vec4 fragColor;

// Bayer 4x4 Dither Matrix (Normalized 0.0 .. 1.0)
const float bayer4x4[16] = float[16](
   0.0 / 16.0,  8.0 / 16.0,  2.0 / 16.0, 10.0 / 16.0,
  12.0 / 16.0,  4.0 / 16.0, 14.0 / 16.0,  6.0 / 16.0,
   3.0 / 16.0, 11.0 / 16.0,  1.0 / 16.0,  9.0 / 16.0,
  15.0 / 16.0,  7.0 / 16.0, 13.0 / 16.0,  5.0 / 16.0
);

// Bayer 8x8 Dither Matrix (Normalized 0.0 .. 1.0)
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
  vec4 rawSample = texture(u_videoTexture, v_texCoord);

  // 1. Rec.709 Luminance extraction
  float L = dot(rawSample.rgb, vec3(0.2126, 0.7152, 0.0722));

  // 2. Contrast adjustment
  float contrast = u_oneBitContrast > 0.01 ? u_oneBitContrast : 1.20;
  L = clamp((L - 0.5) * contrast + 0.5, 0.0, 1.0);

  // 3. Spatial Bayer Dither Coordinates
  float ditherScale = max(u_oneBitDitherSize, 1.0);
  vec2 ditherCoord = floor(gl_FragCoord.xy / ditherScale);

  // 4. Matrix Evaluation
  float ditherVal = 0.5;
  float matrixType = u_oneBitMatrixType > 0.5 ? u_oneBitMatrixType : (u_ditherMode == 1.0 ? 1.0 : 2.0);

  if (matrixType < 1.5) {
    // 4x4 Bayer
    int bx = int(mod(ditherCoord.x, 4.0));
    int by = int(mod(ditherCoord.y, 4.0));
    ditherVal = bayer4x4[by * 4 + bx];
  } else {
    // 8x8 Bayer
    int bx = int(mod(ditherCoord.x, 8.0));
    int by = int(mod(ditherCoord.y, 8.0));
    ditherVal = bayer8x8[by * 8 + bx];
  }

  // 5. Threshold comparison with user threshold bias
  float bias = u_oneBitThreshold > 0.001 ? (u_oneBitThreshold - 0.5) : 0.0;
  float threshold = clamp(ditherVal + bias, 0.01, 0.99);
  float bit = L < threshold ? 0.0 : 1.0;

  // 6. Paper / Ink Tonal Mapping (Pure 2-tonal 1-bit states)
  vec3 inkCol = length(u_oneBitInkColor) > 0.0001 ? u_oneBitInkColor : vec3(0.04, 0.04, 0.04);
  vec3 paperCol = length(u_oneBitPaperColor) > 0.0001 ? u_oneBitPaperColor : vec3(0.96, 0.96, 0.94);
  vec3 final1Bit = mix(inkCol, paperCol, bit);

  // 7. Master Intensity Blend
  float intensity = u_oneBitIntensity > 0.001 ? u_oneBitIntensity : 1.0;
  vec3 outputColor = mix(rawSample.rgb, final1Bit, intensity);

  fragColor = vec4(clamp(outputColor, 0.0, 1.0), 1.0);
}
`;
