export const crtFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform sampler2D u_previousFrameTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;

in vec2 v_texCoord;
out vec4 fragColor;

vec2 curve(vec2 uv) {
  uv = (uv - 0.5) * 2.0;
  uv *= 1.1;
  uv.x *= 1.0 + pow((abs(uv.y) / 5.0), 2.0);
  uv.y *= 1.0 + pow((abs(uv.x) / 4.0), 2.0);
  uv = (uv / 2.0) + 0.5;
  return uv;
}

void main() {
  vec2 uv = curve(v_texCoord);

  // Black out border if outside screen curve
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Chromatic aberration (RGB shift)
  float r = texture(u_videoTexture, uv + vec2(u_texelSize.x * 2.0, 0.0)).r;
  float g = texture(u_videoTexture, uv).g;
  float b = texture(u_videoTexture, uv - vec2(u_texelSize.x * 2.0, 0.0)).b;
  vec3 col = vec3(r, g, b);

  // Scanlines
  float scanline = sin(uv.y * u_resolution.y * 1.5) * 0.12;
  col -= scanline;

  // RGB phosphor subpixel mask (triad stripe)
  float mask = fract(gl_FragCoord.x / 3.0);
  if (mask < 0.333) {
    col.gb *= 0.82;
  } else if (mask < 0.666) {
    col.rb *= 0.82;
  } else {
    col.rg *= 0.82;
  }

  // Subtle corner vignette
  float vig = 16.0 * uv.x * uv.y * (1.0 - uv.x) * (1.0 - uv.y);
  col *= clamp(pow(vig, 0.25), 0.0, 1.0);

  // Slight phosphor glow boost
  col *= 1.15;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
