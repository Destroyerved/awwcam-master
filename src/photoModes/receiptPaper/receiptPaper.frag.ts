export const receiptPaperFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;

in vec2 v_texCoord;
out vec4 fragColor;

// 4x4 Bayer Dither Matrix normalized to [0, 1]
float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int index = x + y * 4;

  float matrix[16] = float[16](
     0.0/16.0,  8.0/16.0,  2.0/16.0, 10.0/16.0,
    12.0/16.0,  4.0/16.0, 14.0/16.0,  6.0/16.0,
     3.0/16.0, 11.0/16.0,  1.0/16.0,  9.0/16.0,
    15.0/16.0,  7.0/16.0, 13.0/16.0,  5.0/16.0
  );

  return matrix[index];
}

// Pseudo-random hash for procedural paper fiber noise
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = v_texCoord;

  // 1. Sample video texture and calculate perceived luminance
  vec4 raw = texture(u_videoTexture, uv);
  float luma = dot(raw.rgb, vec3(0.2126, 0.7152, 0.0722));

  // 2. High-contrast thermal print tone curve
  luma = clamp((luma - 0.15) / 0.75, 0.0, 1.0);

  // 3. Subtle horizontal print head micro-jitter / banding
  float lineBanding = sin(gl_FragCoord.y * 1.5) * 0.02;
  luma = clamp(luma + lineBanding, 0.0, 1.0);

  // 4. Procedural paper fiber / grain noise
  float grain = hash21(gl_FragCoord.xy * 0.5);
  float grainMod = (grain - 0.5) * 0.035;

  // 5. 1-bit Bayer Dithering
  float threshold = bayer4(gl_FragCoord.xy);
  float bit = step(threshold, luma + grainMod);

  // 6. Thermal Paper Tone Palette (#F0EAD6 paper, #1A1A1A ink)
  vec3 paperColor = vec3(0.941, 0.918, 0.839); // #F0EAD6 warm cream
  vec3 inkColor = vec3(0.102, 0.102, 0.102);   // #1A1A1A near-black

  vec3 col = mix(inkColor, paperColor, bit);

  // 7. Apply delicate warm paper fiber tint to highlights
  col = mix(col, col * (0.97 + 0.06 * grain), 0.4);

  fragColor = vec4(col, 1.0);
}
`;
