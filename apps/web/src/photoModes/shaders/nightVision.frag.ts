export const nightVisionFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;

in vec2 v_texCoord;
out vec4 fragColor;

float noise(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec4 raw = texture(u_videoTexture, v_texCoord);

  // Rec.709 Luminance
  float luma = dot(raw.rgb, vec3(0.2126, 0.7152, 0.0722));

  // High-gain night vision amplification curve (gamma + contrast boost)
  luma = pow(luma, 0.65) * 1.5;

  // Green phosphor phosphor remap (P43 phosphor green spectrum)
  vec3 greenPhosphor = vec3(0.12, 0.95, 0.28);
  vec3 col = luma * greenPhosphor;

  // Scintillation / noise
  float n = noise(v_texCoord * u_resolution + vec2(u_time * 12.0, u_time * 7.0)) * 0.18 - 0.09;
  col += vec3(n * 0.5, n, n * 0.5);

  // Circular tube vignette & ocular ring
  vec2 uvDist = v_texCoord - vec2(0.5);
  float dist = length(uvDist);
  float vignette = 1.0 - smoothstep(0.35, 0.65, dist);
  col *= vignette;

  // Lens scanlines
  float scanline = sin(v_texCoord.y * u_resolution.y * 1.2) * 0.06;
  col -= scanline;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
