export const datamoshFragmentShader = `#version 300 es
precision highp float;

uniform sampler2D u_videoTexture;
uniform sampler2D u_previousFrameTexture;
uniform vec2 u_texelSize;
uniform vec2 u_resolution;
uniform float u_time;

in vec2 v_texCoord;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 uv = v_texCoord;

  // Macroblock quantization (16x16 pixel blocks for MPEG macroblocking)
  vec2 blockSize = u_texelSize * 16.0;
  vec2 blockUv = floor(uv / blockSize) * blockSize;

  // Sample current camera and previous frame
  vec4 curr = texture(u_videoTexture, uv);
  vec4 prev = texture(u_previousFrameTexture, uv);

  // Detect motion delta between curr and prev
  vec3 delta = abs(curr.rgb - prev.rgb);
  float motion = dot(delta, vec3(0.299, 0.587, 0.114));

  // Compute motion vector displacement from block variance
  float blockRand = hash(blockUv + floor(u_time * 6.0) * 0.1);
  vec2 motionOffset = (vec2(hash(blockUv), hash(blockUv + vec2(1.0))) - 0.5) * u_texelSize * 18.0;

  // If high motion, inject block glitch or smear previous frame
  vec4 finalColor;
  if (motion > 0.18 || blockRand > 0.94) {
    // Fresh I-frame keyframe sample or glitch displacement
    vec2 glitchUv = clamp(uv + motionOffset * (motion * 5.0), 0.0, 1.0);
    finalColor = texture(u_videoTexture, glitchUv);
  } else {
    // P-frame temporal feedback smear: sample previous frame with drift
    vec2 prevUv = clamp(uv + (motionOffset * 0.4), 0.0, 1.0);
    vec4 smearedPrev = texture(u_previousFrameTexture, prevUv);
    finalColor = mix(smearedPrev, curr, 0.08);
  }

  // Subtle digital compression noise
  float dither = (hash(gl_FragCoord.xy) - 0.5) * 0.03;
  finalColor.rgb += dither;

  fragColor = vec4(clamp(finalColor.rgb, 0.0, 1.0), 1.0);
}
`;
