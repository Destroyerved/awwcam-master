export const baseFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;

// Tone processing uniforms
uniform float u_exposure;
uniform float u_blackPoint;
uniform float u_whitePoint;
uniform float u_gamma;
uniform float u_contrast;

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  vec4 color = texture(u_videoTexture, v_texCoord);

  // 1. Rec.709 Luminance
  float L = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));

  // 2. Exposure scaling: L *= pow(2, u_exposure)
  L *= pow(2.0, u_exposure);

  // 3. Levels remap using blackPoint and whitePoint
  L = clamp((L - u_blackPoint) / max(u_whitePoint - u_blackPoint, 0.0001), 0.0, 1.0);

  // 4. Gamma correction curve
  L = pow(L, 1.0 / max(u_gamma, 0.0001));

  // 5. Contrast adjustment pivoted around midpoint (0.5)
  L = (L - 0.5) * u_contrast + 0.5;
  L = clamp(L, 0.0, 1.0);

  // Final balanced grayscale output
  fragColor = vec4(vec3(L), color.a);
}
`;
