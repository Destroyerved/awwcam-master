export const nightVisionFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_noiseSeed;

// Night Vision Tuning Uniforms
uniform vec3 u_nvColor;        // Phosphor spectrum tint (default P43 green [0.45, 1.0, 0.28])
uniform float u_nvGain;        // Shadow lift & gain amplification (default 0.75)
uniform float u_nvNoise;       // Tube scintillation static noise amount (default 0.18)
uniform float u_nvBloom;       // Bright source highlight bloom toggle / strength (default 1.0)
uniform float u_nvGoggleMask;  // 0.0 = full frame, 1.0 = monocular circle, 2.0 = binocular dual circle
uniform float u_nvHexGrid;     // Microchannel plate (MCP) hexagonal mesh overlay (default 1.0)

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  // 1. Calculate aspect ratio for circular geometry
  float aspect = u_resolution.x / u_resolution.y;

  // 2. Compute Goggle Mask & Optical Border
  float mask = 1.0;
  if (u_nvGoggleMask > 1.5) {
    // Binocular (Dual Overlapping Circles)
    vec2 p1 = vec2((v_texCoord.x - 0.38) * aspect, v_texCoord.y - 0.5);
    vec2 p2 = vec2((v_texCoord.x - 0.62) * aspect, v_texCoord.y - 0.5);
    float gDist = min(length(p1), length(p2));
    mask = 1.0 - smoothstep(0.38, 0.44, gDist);
  } else if (u_nvGoggleMask > 0.5) {
    // Monocular (Single Centered Circle)
    vec2 p = vec2((v_texCoord.x - 0.5) * aspect, v_texCoord.y - 0.5);
    float gDist = length(p);
    mask = 1.0 - smoothstep(0.44, 0.48, gDist);
  }

  // Fast early-exit for fragments fully outside goggle boundary
  if (mask <= 0.0001) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // 3. Sample video texture & convert to Rec.709 luminance
  vec4 rawColor = texture(u_videoTexture, v_texCoord);
  float luma = dot(rawColor.rgb, vec3(0.2126, 0.7152, 0.0722));

  // 4. Heavy Gain & Shadows Lift (Night Vision Image Intensifier Amplification)
  float gainStrength = max(u_nvGain, 0.0);
  float shadowWeight = 1.0 - smoothstep(0.0, 0.55, luma);
  luma = pow(luma, 0.68) * (1.0 + gainStrength * 0.40) + shadowWeight * gainStrength * 0.45;
  luma = clamp(luma, 0.0, 1.0);

  // 5. 4-Tap Highlight Bloom on Bright Sources (Light Bleed & Halo)
  if (u_nvBloom > 0.5) {
    vec2 offset = u_texelSize * 2.5;
    float l0 = dot(texture(u_videoTexture, clamp(v_texCoord + vec2(offset.x, 0.0), 0.0, 1.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float l1 = dot(texture(u_videoTexture, clamp(v_texCoord - vec2(offset.x, 0.0), 0.0, 1.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float l2 = dot(texture(u_videoTexture, clamp(v_texCoord + vec2(0.0, offset.y), 0.0, 1.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float l3 = dot(texture(u_videoTexture, clamp(v_texCoord - vec2(0.0, offset.y), 0.0, 1.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    float neighborLuma = (l0 + l1 + l2 + l3) * 0.25;

    // Bloom triggers when neighbors or source are bright
    if (neighborLuma > 0.75) {
      float bloom = (neighborLuma - 0.75) / 0.25;
      luma = clamp(luma + bloom * 0.42, 0.0, 1.0);
    }
  }

  // 6. High-Frequency Tube Scintillation Noise (Photomultiplier Static)
  float noiseAmp = max(u_nvNoise, 0.0);
  if (noiseAmp > 0.001) {
    vec2 grainCoord = (v_texCoord * u_resolution) / 1.35;
    float n = fract(sin(dot(grainCoord + vec2(u_noiseSeed * 23.17, u_time * 28.0), vec2(12.9898, 78.233))) * 43758.5453);
    float noiseVal = (n - 0.5) * noiseAmp;
    luma = clamp(luma + noiseVal * (0.35 + 0.65 * luma), 0.0, 1.0);
  }

  // 7. Microchannel Plate (MCP) Hexagonal Mesh Grid
  if (u_nvHexGrid > 0.5) {
    vec2 hexCoord = v_texCoord * u_resolution * 0.12;
    vec2 r = vec2(1.0, 1.7320508);
    vec2 h = r * 0.5;
    vec2 ga = mod(hexCoord, r) - h;
    vec2 gb = mod(hexCoord - h, r) - h;
    vec2 gv = dot(ga, ga) < dot(gb, gb) ? ga : gb;
    float hexDist = max(abs(gv.x) * 1.7320508 + abs(gv.y), abs(gv.y) * 2.0) * 0.5;
    float hexLine = smoothstep(0.40, 0.48, hexDist);
    luma *= (1.0 - hexLine * 0.06);
  }

  // 8. Phosphor Tint Mapping
  vec3 phosphorColor = length(u_nvColor) > 0.01 ? u_nvColor : vec3(0.45, 1.0, 0.28);
  vec3 finalColor = phosphorColor * luma;

  // 9. Apply Goggle Vignette & Border Mask
  finalColor *= mask;

  fragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
}
`;
