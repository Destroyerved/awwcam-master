export const crtFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_noiseSeed;

// CRT Tuning & Quality Tier Uniforms
uniform float u_scanlineDensity;
uniform float u_enableBloom;
uniform float u_enableAberration;
uniform vec3 u_phosphorColor;

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  // 1. Barrel Distortion: bulge image like curved CRT tube screen
  vec2 uv = v_texCoord;
  vec2 cc = uv - 0.5;
  float dist = dot(cc, cc);
  uv = uv + cc * dist * 0.15;

  // Discard / blacken any sampled UV outside [0, 1] for pure black tube corners
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // 2. Horizontal Sync Jitter: subtle per-frame animated scanline band noise
  float jitterLine = floor(uv.y * 48.0);
  float jitterHash = fract(sin(jitterLine * 91.345 + u_time * 7.5 + u_noiseSeed) * 43758.5453);
  if (jitterHash > 0.965) {
    float jitterOffset = (fract(sin(jitterLine * 17.13 + u_time * 25.0) * 23421.631) - 0.5) * 0.005;
    uv.x = clamp(uv.x + jitterOffset, 0.0, 1.0);
  }

  // 3. Chromatic Aberration: 3-tap R, G, B channel sample with edge-scaled offset
  vec3 color;
  if (u_enableAberration > 0.5) {
    float aberrOffset = 0.0015 * (1.0 + dist * 2.8);
    float r = texture(u_videoTexture, clamp(uv + vec2(aberrOffset, 0.0), 0.0, 1.0)).r;
    float g = texture(u_videoTexture, uv).g;
    float b = texture(u_videoTexture, clamp(uv - vec2(aberrOffset, 0.0), 0.0, 1.0)).b;
    color = vec3(r, g, b);
  } else {
    color = texture(u_videoTexture, uv).rgb;
  }

  // 4. Scanlines: darken alternating horizontal raster lines
  float scanDensity = max(u_scanlineDensity, 0.2);
  float scan = sin(uv.y * u_resolution.y * 3.14159265 * scanDensity) * 0.5 + 0.5;
  color *= mix(0.75, 1.0, scan);

  // 5. Phosphor Glow / Bloom: 4-tap blur weighted by bright highlight luma
  if (u_enableBloom > 0.5) {
    vec2 offset = u_texelSize * 2.0;
    vec3 b0 = texture(u_videoTexture, clamp(uv + vec2(offset.x, 0.0), 0.0, 1.0)).rgb;
    vec3 b1 = texture(u_videoTexture, clamp(uv - vec2(offset.x, 0.0), 0.0, 1.0)).rgb;
    vec3 b2 = texture(u_videoTexture, clamp(uv + vec2(0.0, offset.y), 0.0, 1.0)).rgb;
    vec3 b3 = texture(u_videoTexture, clamp(uv - vec2(0.0, offset.y), 0.0, 1.0)).rgb;
    vec3 blur = (b0 + b1 + b2 + b3) * 0.25;
    float luma = dot(blur, vec3(0.2126, 0.7152, 0.0722));
    color += blur * smoothstep(0.35, 0.95, luma) * 0.35;
  }

  // 6. Vignette + Rounded Screen Bezel Mask: tight vignette and physical tube corner bezel
  float vigDist = length(v_texCoord - vec2(0.5));
  float vig = 1.0 - smoothstep(0.3, 0.72, vigDist) * 0.55;
  color *= clamp(vig, 0.0, 1.0);

  vec2 boxUv = abs(uv - 0.5) * 2.0;
  vec2 cornerD = max(boxUv - vec2(0.92, 0.90), 0.0);
  float cornerLen = length(cornerD);
  float bezelMask = 1.0 - smoothstep(0.06, 0.09, cornerLen);
  color *= bezelMask;

  // 7. Slight Desaturation + Phosphor Color Tint (White, Green, or Amber)
  float monoLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(color, vec3(monoLuma), 0.15);

  vec3 phosphorTint = u_phosphorColor;
  if (length(phosphorTint - vec3(1.0)) > 0.08) {
    vec3 tintedMono = monoLuma * phosphorTint * 1.35;
    color = mix(color * phosphorTint, tintedMono, 0.65);
  } else {
    color *= phosphorTint;
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;
