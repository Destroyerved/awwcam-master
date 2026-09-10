export const depthMapFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;

in vec2 v_texCoord;
out vec4 fragColor;

// Turbo colormap approximation for depth visualisation
vec3 turboColormap(float x) {
  const vec4 kRedVec4 = vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234);
  const vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);
  const vec4 kBlueVec4 = vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771);
  const vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);
  const vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);
  const vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);

  x = clamp(x, 0.0, 1.0);
  vec4 v4 = vec4(1.0, x, x * x, x * x * x);
  vec2 v2 = v4.zw * v4.z;

  return clamp(
    vec3(
      dot(v4, kRedVec4) + dot(v2, kRedVec2),
      dot(v4, kGreenVec4) + dot(v2, kGreenVec2),
      dot(v4, kBlueVec4) + dot(v2, kBlueVec2)
    ),
    0.0,
    1.0
  );
}

void main() {
  vec2 uv = v_texCoord;
  vec4 raw = texture(u_videoTexture, uv);

  // Luminance + edge depth weighting
  float luma = dot(raw.rgb, vec3(0.2126, 0.7152, 0.0722));

  // Depth slices with subtle contour bands
  float depth = luma;
  float contour = sin(depth * 30.0) * 0.04;
  depth = clamp(depth + contour, 0.0, 1.0);

  vec3 col = turboColormap(depth);

  // Overlay HUD wireframe scanline
  float grid = step(0.98, fract(uv.x * 20.0)) * 0.15 + step(0.98, fract(uv.y * 20.0)) * 0.15;
  col += vec3(grid);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
