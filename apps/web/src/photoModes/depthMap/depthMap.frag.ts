export const depthMapFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_depthRampColors[5];

in vec2 v_texCoord;
out vec4 fragColor;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// Piecewise linear interpolation across 5 evenly spaced color stops
vec3 sampleDepthRamp(float d) {
  d = clamp(d, 0.0, 1.0);
  if (d <= 0.25) {
    return mix(u_depthRampColors[0], u_depthRampColors[1], d / 0.25);
  } else if (d <= 0.50) {
    return mix(u_depthRampColors[1], u_depthRampColors[2], (d - 0.25) / 0.25);
  } else if (d <= 0.75) {
    return mix(u_depthRampColors[2], u_depthRampColors[3], (d - 0.50) / 0.25);
  } else {
    return mix(u_depthRampColors[3], u_depthRampColors[4], (d - 0.75) / 0.25);
  }
}

void main() {
  vec2 uv = v_texCoord;
  vec4 raw = texture(u_videoTexture, uv);
  float baseLuma = dot(raw.rgb, LUMA);

  // 1. Focus & Edge Detail Detection (4-tap high-frequency difference)
  vec2 stepOffset = u_texelSize * 2.0;
  float tap0 = dot(texture(u_videoTexture, uv + vec2(stepOffset.x, 0.0)).rgb, LUMA);
  float tap1 = dot(texture(u_videoTexture, uv - vec2(stepOffset.x, 0.0)).rgb, LUMA);
  float tap2 = dot(texture(u_videoTexture, uv + vec2(0.0, stepOffset.y)).rgb, LUMA);
  float tap3 = dot(texture(u_videoTexture, uv - vec2(0.0, stepOffset.y)).rgb, LUMA);
  float blurLuma = (tap0 + tap1 + tap2 + tap3) * 0.25;

  float highFreq = abs(baseLuma - blurLuma);
  float edgeSharpness = clamp(highFreq * 9.0, 0.0, 1.0);

  // 2. Vertical Position Bias (lower in frame = closer; gl_FragCoord.y is 0 at bottom)
  float verticalBias = clamp(1.0 - gl_FragCoord.y / max(u_resolution.y, 1.0), 0.0, 1.0);

  // 3. Luminance Accent (highlights slightly lifted)
  float lumaBias = baseLuma * 0.2;

  // 4. Combined Stylized Pseudo-Depth (0=far, 1=near)
  float depth = clamp(edgeSharpness * 0.55 + verticalBias * 0.35 + lumaBias, 0.0, 1.0);

  // 5. Topographic LiDAR Contour Bands
  float contour = sin(depth * 38.0) * 0.025;
  depth = clamp(depth + contour, 0.0, 1.0);

  // 6. Color Ramp Evaluation
  vec3 col = sampleDepthRamp(depth);

  // 7. Subtle HUD Grid Scanline Overlay
  float grid = (step(0.988, fract(uv.x * 16.0)) + step(0.988, fract(uv.y * 16.0))) * 0.07;
  col += vec3(grid);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
