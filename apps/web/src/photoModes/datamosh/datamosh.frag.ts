export const datamoshFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform sampler2D u_previousFrameTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_glitchIntensity;
uniform float u_glitchSeed;

in vec2 v_texCoord;
out vec4 fragColor;

const vec3 REC709 = vec3(0.2126, 0.7152, 0.0722);

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float getLuminance(vec4 col) {
  return dot(col.rgb, REC709);
}

void main() {
  vec2 uv = v_texCoord;
  float intensity = clamp(u_glitchIntensity, 0.0, 1.0);
  float seed = u_glitchSeed;

  // 1. Pixel-Sorting & Block-Glitch Bands
  // Frame divided into horizontal bands of random heights (4px - 40px)
  float bandHeightPx = 6.0 + hash(vec2(seed, 3.14)) * 34.0;
  float totalBands = max(1.0, u_resolution.y / bandHeightPx);
  float bandIdx = floor(uv.y * totalBands);

  // Determine if this band is glitching on this tick
  float bandGlitchRand = hash(vec2(bandIdx, seed));
  bool isGlitchedBand = bandGlitchRand < (intensity * 0.55);

  vec2 glitchedUv = uv;
  float splitOffset = 0.0;

  if (isGlitchedBand && intensity > 0.01) {
    // Horizontal scanline tearing
    float xShift = (hash(vec2(bandIdx, seed + 1.7)) - 0.5) * 0.16 * intensity;
    glitchedUv.x = fract(glitchedUv.x + xShift);

    // Occasional vertical band displacement / duplication
    if (hash(vec2(bandIdx, seed + 5.3)) > 0.82) {
      float yShift = (hash(vec2(bandIdx, seed + 8.9)) - 0.5) * 0.40 * intensity;
      glitchedUv.y = clamp(glitchedUv.y + yShift, 0.0, 1.0);
    }

    // Localized RGB channel splitting on glitched bands
    splitOffset = (hash(vec2(bandIdx, seed + 2.8)) - 0.5) * 0.02 * intensity;
  }

  // 2. Sample Current Video Frame (with localized channel split if glitched)
  vec4 curr;
  if (abs(splitOffset) > 0.0001) {
    float r = texture(u_videoTexture, clamp(glitchedUv + vec2(splitOffset, 0.0), 0.0, 1.0)).r;
    float g = texture(u_videoTexture, clamp(glitchedUv, 0.0, 1.0)).g;
    float b = texture(u_videoTexture, clamp(glitchedUv - vec2(splitOffset, 0.0), 0.0, 1.0)).b;
    curr = vec4(r, g, b, 1.0);
  } else {
    curr = texture(u_videoTexture, glitchedUv);
  }

  // 3. Sample Previous Frame
  vec4 prev = texture(u_previousFrameTexture, glitchedUv);

  // 4. Motion Delta via Rec. 709 Luminance
  float lCurr = getLuminance(curr);
  float lPrev = getLuminance(prev);
  float motion = abs(lCurr - lPrev);

  // 5. Motion-Smear vs. P-Frame Sticking
  vec4 finalColor;
  float motionThreshold = 0.06 * (1.0 - intensity * 0.4);

  if (motion < motionThreshold) {
    // Low motion: Corrupted P-frame fails to update -> previous frame sticks
    float stickMix = clamp(0.92 + intensity * 0.07, 0.0, 0.99);
    finalColor = mix(curr, prev, stickMix);
  } else {
    // High motion: Directional smear along luminance gradients
    float dX = getLuminance(texture(u_videoTexture, clamp(glitchedUv + vec2(u_texelSize.x * 2.0, 0.0), 0.0, 1.0))) -
               getLuminance(texture(u_videoTexture, clamp(glitchedUv - vec2(u_texelSize.x * 2.0, 0.0), 0.0, 1.0)));
    float dY = getLuminance(texture(u_videoTexture, clamp(glitchedUv + vec2(0.0, u_texelSize.y * 2.0), 0.0, 1.0))) -
               getLuminance(texture(u_videoTexture, clamp(glitchedUv - vec2(0.0, u_texelSize.y * 2.0), 0.0, 1.0)));

    vec2 motionDir = vec2(dX, dY);
    vec2 smearUv = clamp(glitchedUv - motionDir * (u_texelSize * (20.0 + intensity * 35.0)), 0.0, 1.0);
    vec4 smearedPrev = texture(u_previousFrameTexture, smearUv);

    float updateRate = clamp(0.18 * (1.0 - intensity * 0.6), 0.04, 0.50);
    finalColor = mix(smearedPrev, curr, updateRate);
  }

  // 6. Periodic I-Frame Refresh Block (keeps parts of the frame grounded)
  vec2 rectCenter = vec2(hash(vec2(seed, 11.2)), hash(vec2(seed, 22.4)));
  vec2 rectHalfSize = vec2(0.12 + hash(vec2(seed, 33.6)) * 0.22, 0.08 + hash(vec2(seed, 44.8)) * 0.16);
  bool inRefreshRect = abs(uv.x - rectCenter.x) < rectHalfSize.x && abs(uv.y - rectCenter.y) < rectHalfSize.y;

  if (inRefreshRect && hash(vec2(seed, 55.0)) > 0.40) {
    // Partial keyframe refresh to raw video
    finalColor = texture(u_videoTexture, uv);
  }

  // Digital compression dither noise
  float dither = (hash(gl_FragCoord.xy + seed) - 0.5) * (0.01 + intensity * 0.02);
  finalColor.rgb += dither;

  fragColor = vec4(clamp(finalColor.rgb, 0.0, 1.0), 1.0);
}
`;
