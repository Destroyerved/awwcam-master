export const receiptFragmentShader = `#version 300 es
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

void main() {
  vec2 uv = v_texCoord;

  // Horizontal thermal print head jitter / micro-banding
  float lineNoise = sin(gl_FragCoord.y * 0.8) * 0.04;

  vec4 raw = texture(u_videoTexture, uv);
  float luma = dot(raw.rgb, vec3(0.2126, 0.7152, 0.0722));

  // High contrast tone curve for thermal paper
  luma = clamp((luma - 0.2) / 0.7, 0.0, 1.0);
  luma += lineNoise;

  // 1-bit Bayer Dithering
  float threshold = bayer4(gl_FragCoord.xy);
  float bit = step(threshold, luma);

  // Thermal paper colors (creamy thermal receipt paper background + faded charcoal ink)
  vec3 paperColor = vec3(0.93, 0.91, 0.86);
  vec3 inkColor = vec3(0.12, 0.12, 0.14);

  vec3 col = mix(inkColor, paperColor, bit);

  fragColor = vec4(col, 1.0);
}
`;
