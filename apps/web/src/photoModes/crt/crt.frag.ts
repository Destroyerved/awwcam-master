export const crtFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_noiseSeed;

// CRT Tuning Uniforms
uniform float u_crtIntensity;         // 0.0 to 1.0 (default 1.0)
uniform float u_crtBarrelDistortion;  // 0.0 to 0.20 (default 0.08)
uniform float u_crtScanlineStrength;  // 0.0 to 1.0 (default 0.40)
uniform float u_crtScanlineDensity;   // 0.2 to 2.0 (default 1.0)
uniform float u_crtAberration;        // 0.0 to 0.02 (default 0.005)
uniform float u_crtBloom;             // 0.0 to 1.0 (default 0.30)
uniform float u_crtJitter;            // 0.0 to 0.05 (default 0.01)
uniform vec3 u_phosphorColor;         // vec3(r, g, b) tint
uniform float u_isMonochromePhosphor; // 1.0 if white/green/amber monochrome, 0.0 if RGB

// Legacy compatibility uniforms
uniform float u_scanlineDensity;
uniform float u_enableBloom;
uniform float u_enableAberration;

in vec2 v_texCoord;
out vec4 fragColor;

void main() {
  float intensity = clamp(u_crtIntensity, 0.0, 1.0);
  float barrelDist = clamp(u_crtBarrelDistortion, 0.0, 0.20);
  float scanStrength = clamp(u_crtScanlineStrength, 0.0, 1.0);
  float scanDensity = max(u_crtScanlineDensity > 0.01 ? u_crtScanlineDensity : u_scanlineDensity, 0.2);
  float aberration = u_crtAberration > 0.0001 ? u_crtAberration : (u_enableAberration > 0.5 ? 0.005 : 0.0);
  float bloom = u_crtBloom > 0.0001 ? u_crtBloom : (u_enableBloom > 0.5 ? 0.30 : 0.0);
  float jitter = clamp(u_crtJitter, 0.0, 0.05);

  vec2 uv = v_texCoord;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);

  // 1. Center UV & Aspect-Ratio Corrected Barrel Curvature
  vec2 cc = uv - 0.5;
  vec2 ccAspect = vec2(cc.x * aspect, cc.y);
  float dist = dot(ccAspect, ccAspect);

  float barrelK = barrelDist * intensity;
  vec2 distortedUv = uv + cc * dist * (barrelK * 1.6);

  // 2. Horizontal Sync Jitter & Subtle Signal Displacement
  if (jitter > 0.0001 && intensity > 0.0) {
    float jitterAmount = jitter * intensity;
    float jitterLine = floor(distortedUv.y * 48.0);
    float jitterHash = fract(sin(jitterLine * 91.345 + u_time * 8.0 + u_noiseSeed) * 43758.5453);
    if (jitterHash > 0.93) {
      float jitterOffset = (fract(sin(jitterLine * 17.13 + u_time * 25.0) * 23421.631) - 0.5) * jitterAmount;
      distortedUv.x = clamp(distortedUv.x + jitterOffset, 0.0, 1.0);
    }
    float microWobble = sin(distortedUv.y * 240.0 + u_time * 60.0) * (jitterAmount * 0.05);
    distortedUv.x = clamp(distortedUv.x + microWobble, 0.0, 1.0);
  }

  // 3. Chromatic Aberration (RGB channel offsets along distortion direction)
  vec3 color;
  if (aberration > 0.0001 && intensity > 0.0) {
    float aberrOffset = aberration * (1.0 + dist * 2.5) * intensity;
    float r = texture(u_videoTexture, clamp(distortedUv + vec2(aberrOffset, 0.0), 0.0, 1.0)).r;
    float g = texture(u_videoTexture, clamp(distortedUv, 0.0, 1.0)).g;
    float b = texture(u_videoTexture, clamp(distortedUv - vec2(aberrOffset, 0.0), 0.0, 1.0)).b;
    color = vec3(r, g, b);
  } else {
    color = texture(u_videoTexture, clamp(distortedUv, 0.0, 1.0)).rgb;
  }

  // 4. Horizontal Scanlines (sinusoidal raster line modulation)
  if (scanStrength > 0.001 && intensity > 0.0) {
    float scanPhase = distortedUv.y * u_resolution.y * 3.14159265 * scanDensity;
    float scan = sin(scanPhase) * 0.5 + 0.5;
    float scanFactor = mix(1.0 - scanStrength * 0.45, 1.0 + scanStrength * 0.08, scan);
    color *= mix(1.0, scanFactor, intensity);
  }

  // 5. Phosphor-style Subpixel Pixel Structure (RGB triad simulation)
  if (intensity > 0.0) {
    float phosphorPos = fract(distortedUv.x * u_resolution.x / 3.0);
    vec3 phosphorMask = vec3(1.0);
    if (phosphorPos < 0.3333) {
      phosphorMask = vec3(1.15, 0.90, 0.90);
    } else if (phosphorPos < 0.6666) {
      phosphorMask = vec3(0.90, 1.15, 0.90);
    } else {
      phosphorMask = vec3(0.90, 0.90, 1.15);
    }
    color *= mix(vec3(1.0), phosphorMask, intensity * 0.30);
  }

  // 6. Subtle Bloom Around Bright Regions
  if (bloom > 0.001 && intensity > 0.0) {
    vec2 bloomOffset = u_texelSize * (2.0 + bloom * 2.5);
    vec3 b0 = texture(u_videoTexture, clamp(distortedUv + vec2(bloomOffset.x, 0.0), 0.0, 1.0)).rgb;
    vec3 b1 = texture(u_videoTexture, clamp(distortedUv - vec2(bloomOffset.x, 0.0), 0.0, 1.0)).rgb;
    vec3 b2 = texture(u_videoTexture, clamp(distortedUv + vec2(0.0, bloomOffset.y), 0.0, 1.0)).rgb;
    vec3 b3 = texture(u_videoTexture, clamp(distortedUv - vec2(0.0, bloomOffset.y), 0.0, 1.0)).rgb;
    vec3 blur = (b0 + b1 + b2 + b3) * 0.25;
    float luma = dot(blur, vec3(0.2126, 0.7152, 0.0722));
    float glowWeight = smoothstep(0.35, 0.90, luma) * bloom * 0.40 * intensity;
    color += blur * glowWeight;
  }

  // 7. Vignette / Edge Darkening
  if (intensity > 0.0) {
    float vigDist = length((v_texCoord - 0.5) * vec2(min(aspect, 1.0 / aspect), 1.0));
    float vig = 1.0 - smoothstep(0.30, 0.80, vigDist) * (0.45 * intensity);
    color *= clamp(vig, 0.0, 1.0);
  }

  // 8. Phosphor Color Tint (RGB vs Monochrome/Green/Amber/White)
  float monoLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  if (u_isMonochromePhosphor > 0.5) {
    vec3 tinted = monoLuma * u_phosphorColor * 1.35;
    color = mix(color, tinted, intensity);
  } else {
    color = mix(color, color * u_phosphorColor, intensity * 0.4);
  }

  // 9. Out-of-bounds Check & Rounded CRT Screen Bezel Mask
  if (distortedUv.x < 0.0 || distortedUv.x > 1.0 || distortedUv.y < 0.0 || distortedUv.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  if (intensity > 0.0) {
    vec2 boxUv = abs(distortedUv - 0.5) * 2.0;
    vec2 cornerD = max(boxUv - vec2(0.93, 0.91), 0.0);
    float cornerLen = length(cornerD * vec2(min(aspect, 1.0), 1.0));
    float bezelMask = 1.0 - smoothstep(0.04, 0.08, cornerLen);
    color *= mix(1.0, bezelMask, intensity);
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

