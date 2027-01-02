/**
 * The film engine of the Android app (`FilmShaderProgram.kt`) in WebGL2, for the cameras and the
 * looks that came with them:
 * 1. develop: lens, sensor, color, tone, noise and grain, and what will glow
 * 2. blur: the glow of halation and bloom, once sideways and once up and down
 * 3. print: glow, tape, smear, scan lines, light leak, vignette and how strong all of it is
 *
 * `v_at` runs over the canvas from its top left corner. The picture can be a part of that: the
 * viewfinder shows more than the photo will have, so everything that depends on the edges or the
 * middle of the picture works with `u_picture` (x, y, width, height in the same units).
 */
export const BLUR_TAPS = 16;

export const filmVertexShader = `#version 300 es
layout(location = 0) in vec2 a_position;
layout(location = 1) in vec2 a_at;
out vec2 v_at;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_at = a_at;
}
`;

const common = `#version 300 es
precision highp float;
in vec2 v_at;
uniform vec2 u_resolution;
uniform vec4 u_picture;
uniform float u_strength;
uniform float u_seed;
uniform float u_monochrome;
uniform sampler2D u_scene;
uniform vec2 u_sceneScale;
uniform vec2 u_sceneOffset;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash(vec2 p, vec2 s) {
  return fract(sin(dot(p, s)) * 43758.5453) * 2.0 - 1.0;
}

/** What the phone's camera sees at a place on the canvas. */
vec3 scene(vec2 at) {
  return texture(u_scene, clamp((at - 0.5) * u_sceneScale + 0.5 + u_sceneOffset, 0.0, 1.0)).rgb;
}
`;

export const developShader = `${common}
uniform float u_lensDistortion;
uniform float u_chromaticAberration;
uniform float u_jpeg;
uniform vec3 u_whiteBalance;
uniform vec3 u_colorRow0;
uniform vec3 u_colorRow1;
uniform vec3 u_colorRow2;
uniform float u_saturation;
uniform float u_flash;
uniform float u_blackPoint;
uniform float u_whitePoint;
uniform float u_gammaInv;
uniform vec3 u_curve;
uniform float u_contrast;
uniform vec2 u_range;
uniform float u_sharpening;
uniform float u_noise;
uniform vec3 u_grain;
uniform vec2 u_halation;
uniform vec2 u_bloom;
uniform float u_softness;
uniform float u_chromaNoise;
uniform float u_chromaCell;
uniform float u_blocks;
uniform float u_blockSize;

layout(location = 0) out vec4 o_picture;
layout(location = 1) out vec4 o_glow;

float smoothHash(vec2 p, vec2 s) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i, s), hash(i + vec2(1.0, 0.0), s), f.x),
    mix(hash(i + vec2(0.0, 1.0), s), hash(i + vec2(1.0, 1.0), s), f.x),
    f.y
  );
}

/** The scene the way the lens of the camera draws it. */
vec3 lens(vec2 at) {
  vec3 c = scene(at);
  if (u_softness < 0.15) return c;
  vec2 p = u_softness / u_resolution;
  vec2 d = p * 0.707;
  c *= 2.0;
  c += scene(at + vec2(p.x, 0.0));
  c += scene(at - vec2(p.x, 0.0));
  c += scene(at + vec2(0.0, p.y));
  c += scene(at - vec2(0.0, p.y));
  c += scene(at + d);
  c += scene(at - d);
  c += scene(at + vec2(d.x, -d.y));
  c += scene(at + vec2(-d.x, d.y));
  return c * 0.1;
}

float tone(float v) {
  float c = clamp((v - u_blackPoint) / max(u_whitePoint - u_blackPoint, 0.0001), 0.0, 1.0);
  if (abs(u_gammaInv - 1.0) > 0.001) c = pow(c, u_gammaInv);
  float shadows = 1.0 - smoothstep(0.0, 0.5, c);
  float highlights = smoothstep(0.5, 1.0, c);
  float midtones = max(0.0, 1.0 - shadows - highlights);
  return clamp(
    c + u_curve.x * shadows * (1.0 - c) * 0.4 + u_curve.y * midtones * 0.25 + u_curve.z * highlights * c * 0.4,
    0.0, 1.0
  );
}

void main() {
  vec2 spot = (v_at - u_picture.xy) / u_picture.zw;
  float bend = u_lensDistortion * u_strength;
  float jpeg = u_jpeg * u_strength;
  float fringe = u_chromaticAberration * u_strength;

  vec2 bent = spot;
  if (bend > 0.0001) {
    vec2 c = spot - 0.5;
    bent += c * dot(c, c) * (bend * 0.8);
  }
  vec2 at = u_picture.xy + bent * u_picture.zw;

  vec3 src;
  if (fringe > 0.0001) {
    vec2 off = (bent - 0.5) * fringe * 2.0 * u_picture.zw;
    src = vec3(lens(at + off).r, lens(at).g, lens(at - off).b);
  } else {
    src = lens(at);
  }

  // Old JPEGs keep their color in large blocks
  if (u_blocks > 0.0001) {
    vec2 cell = u_blockSize / u_resolution;
    vec3 block = scene((floor(at / cell) + 0.5) * cell);
    vec3 shift = (block - vec3(luma(block))) - (src - vec3(luma(src)));
    src = clamp(src + shift * u_blocks * u_strength, 0.0, 1.0);
  }

  float light = luma(src);
  o_glow = vec4(
    u_halation.x * u_strength > 0.0001 ? smoothstep(u_halation.y, 1.0, light) : 0.0,
    u_bloom.x * u_strength > 0.0001 ? smoothstep(u_bloom.y, 1.0, light) : 0.0,
    0.0, 1.0
  );

  vec3 col = src * u_whiteBalance;
  vec3 mixed = clamp(vec3(dot(u_colorRow0, col), dot(u_colorRow1, col), dot(u_colorRow2, col)), 0.0, 1.0);
  float lum = luma(mixed);
  col = vec3(lum) + (mixed - vec3(lum)) * u_saturation;

  // A flash on the camera lights the middle and leaves the corners dark
  if (u_flash > 0.0001) {
    float far = length(spot - 0.5);
    col += vec3((1.0 - smoothstep(0.1, 0.7, far)) * u_flash * 0.4 - smoothstep(0.4, 0.9, far) * u_flash * 0.3);
  }

  col = vec3(tone(col.r), tone(col.g), tone(col.b));
  col = (col - 0.5) * u_contrast + 0.5;
  col = clamp(col, vec3(u_range.x), vec3(u_range.y));

  if (u_sharpening > 0.0001) {
    vec2 px = (1.0 + u_softness) / u_resolution;
    vec3 around = scene(at + vec2(px.x, 0.0)) + scene(at - vec2(px.x, 0.0)) +
      scene(at + vec2(0.0, px.y)) + scene(at - vec2(0.0, px.y));
    col += (src - around * 0.25) * (u_sharpening * 0.75 * u_strength);
  }

  if (u_noise > 0.0001) {
    float scale = u_noise * (1.0 - 0.5 * smoothstep(0.1, 0.8, lum)) * u_strength;
    float n1 = hash(v_at + 1.0 + u_seed, vec2(12.9898, 78.233));
    if (u_monochrome > 0.5) {
      col += vec3(n1 * scale);
    } else {
      float n2 = hash(v_at + 1.5 + u_seed, vec2(39.346, 11.135));
      float n3 = hash(v_at + 2.0 + u_seed, vec2(73.156, 52.235));
      col += vec3(n1, n2, n3) * scale;
    }
  }

  // Blotches of false color, as from a tiny sensor in the dark
  if (u_chromaNoise > 0.0001 && u_monochrome < 0.5) {
    vec2 p = v_at * u_resolution / u_chromaCell + u_seed * 37.0;
    float k = u_chromaNoise * (1.0 - 0.65 * smoothstep(0.1, 0.8, lum)) * u_strength;
    float red = smoothHash(p, vec2(41.31, 17.77)) + 0.5 * smoothHash(p * 2.3, vec2(23.17, 61.93));
    float blue = smoothHash(p + 11.0, vec2(15.73, 47.19)) + 0.5 * smoothHash(p * 2.3 + 5.0, vec2(71.93, 29.41));
    col += (vec3(0.62, -0.28, -0.1) * red + vec3(-0.06, -0.14, 0.74) * blue) * k;
  }

  if (u_grain.x > 0.0001) {
    vec2 pix = v_at * u_resolution;
    float fine = hash(pix + vec2(3.1, 7.3) + u_seed, vec2(12.9898, 78.233));
    float clumped = hash(floor(pix / max(u_grain.y, 0.5)) + vec2(1.618, 2.718) + u_seed, vec2(24.197, 57.319));
    col += vec3(mix(fine, clumped, u_grain.z) * u_grain.x * u_strength);
  }

  if (jpeg > 0.0001) {
    float levels = 256.0 * (1.0 - jpeg) + 32.0 * jpeg;
    col = floor(clamp(col, 0.0, 1.0) * levels) / levels;
  }

  if (bend > 0.0001) {
    col *= clamp(1.0 - smoothstep(0.35, 0.85, length(bent - 0.5)) * (bend * 2.2), 0.0, 1.0);
  }

  o_picture = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Pictures in a framebuffer stand on their head, so these two read them upside down.
export const blurShader = `#version 300 es
precision highp float;
in vec2 v_at;
uniform sampler2D u_glow;
uniform vec2 u_step;
uniform int u_taps;
uniform float u_weights[${BLUR_TAPS + 1}];
out vec4 o_color;
void main() {
  vec2 uv = vec2(v_at.x, 1.0 - v_at.y);
  vec4 sum = texture(u_glow, uv) * u_weights[0];
  for (int i = 1; i <= ${BLUR_TAPS}; i++) {
    if (i > u_taps) break;
    vec2 off = u_step * float(i);
    sum += (texture(u_glow, uv + off) + texture(u_glow, uv - off)) * u_weights[i];
  }
  o_color = sum;
}
`;

export const printShader = `${common}
uniform sampler2D u_developed;
uniform sampler2D u_glow;
uniform float u_mirror;
uniform float u_halation;
uniform vec3 u_halationColor;
uniform float u_bloom;
uniform vec3 u_shadowTint;
uniform vec3 u_highlightTint;
uniform float u_fade;
uniform float u_leak;
uniform vec3 u_leakColor;
uniform vec2 u_leakOrigin;
uniform vec3 u_vignette;
uniform float u_bleed;
uniform float u_smear;
uniform float u_scanlines;
uniform float u_lines;
uniform float u_flicker;
uniform vec3 u_monoTint;
out vec4 o_color;

vec3 developed(vec2 at) {
  return texture(u_developed, clamp(vec2(at.x, 1.0 - at.y), 0.0, 1.0)).rgb;
}

void main() {
  vec2 spot = (v_at - u_picture.xy) / u_picture.zw;
  // A selfie is shown like in a mirror. Light leaks and tape stay the way they will be in the photo.
  float side = u_mirror > 0.5 ? -1.0 : 1.0;
  vec2 place = vec2(u_mirror > 0.5 ? 1.0 - spot.x : spot.x, spot.y);
  vec3 col;

  if (u_bleed > 0.001) {
    // Tape: every line sways a little, and color runs to the right of it
    float wide = u_picture.z * u_bleed * side;
    float sway = hash(vec2(floor(place.y * u_lines), u_seed), vec2(12.9898, 78.233));
    vec2 at = vec2(v_at.x + sway * 0.0011 * wide, v_at.y);
    vec3 sharp = developed(at);
    vec3 run = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < 9; i++) {
      float t = float(i) / 8.0;
      float k = 1.0 - t * 0.7;
      run += developed(vec2(at.x - (t * 1.3 - 0.25) * 0.026 * wide, at.y)) * k;
      total += k;
    }
    run /= total;
    col = run + vec3(luma(sharp) - luma(run));
  } else {
    col = developed(v_at);
  }

  // A lamp that is too bright for the sensor draws a thin line from top to bottom.
  // Only something narrow does, so a bright wall or the sky leaves the picture alone.
  if (u_smear > 0.001) {
    float lit = 0.0;
    vec2 beside = vec2(0.03 * u_picture.z, 0.0);
    for (int i = 0; i < 20; i++) {
      vec2 at = vec2(v_at.x, u_picture.y + (float(i) + 0.5) / 20.0 * u_picture.w);
      float here = smoothstep(0.94, 1.0, luma(developed(at)));
      if (here > 0.3) {
        lit += here * (1.0 - smoothstep(0.7, 0.9, max(luma(developed(at - beside)), luma(developed(at + beside)))));
      }
    }
    col += vec3(1.0, 0.9, 1.06) * (min(lit * 0.5, 1.0) * u_smear);
  }

  vec2 glow = texture(u_glow, vec2(v_at.x, 1.0 - v_at.y)).rg;
  col += u_halationColor * (glow.r * u_halation * 0.9);
  col += vec3(glow.g * u_bloom * 0.65);

  float lum = luma(col);
  col += u_shadowTint * (1.0 - smoothstep(0.0, 0.55, lum)) + u_highlightTint * smoothstep(0.45, 1.0, lum);
  col = mix(col, vec3(1.0), u_fade);

  if (u_leak > 0.0001) {
    vec2 d = (place - u_leakOrigin) * vec2(1.0, 1.4);
    float streak = exp(-d.x * d.x * 60.0) * (0.6 + 0.4 * sin(place.y * 9.0 + u_leakOrigin.y * 3.0));
    float leak = clamp(exp(-dot(d, d) * 5.0) + streak * 0.5, 0.0, 1.0) * u_leak;
    col = 1.0 - (1.0 - clamp(col, 0.0, 1.0)) * (1.0 - u_leakColor * leak);
  }

  if (u_vignette.x > 0.0001) {
    float inner = max(0.05, u_vignette.y * 0.6);
    float outer = max(inner + 0.05, u_vignette.y * 0.6 + u_vignette.z * 0.85);
    col *= clamp(1.0 - smoothstep(inner, outer, length((spot - 0.5) * vec2(1.15, 1.0))) * u_vignette.x, 0.0, 1.0);
  }

  col = clamp(col, 0.0, 1.0);
  if (u_monochrome > 0.5) col = clamp(vec3(luma(col)) * u_monoTint, 0.0, 1.0);

  if (u_scanlines > 0.001) {
    col *= 1.0 - u_scanlines * 0.34 * (0.5 + 0.5 * cos(6.2831853 * place.y * u_lines));
  }
  if (u_flicker > 0.001) {
    col = clamp(col * (1.0 + u_flicker * 0.14 * hash(vec2(u_seed, 1.7), vec2(12.9898, 78.233))), 0.0, 1.0);
  }

  o_color = vec4(mix(scene(v_at), col, u_strength), 1.0);
}
`;
