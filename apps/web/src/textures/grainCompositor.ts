import { GrainSettings } from '../types/texture';

export interface ApplyGrainOptions {
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap;
  settings: GrainSettings;
  width?: number;
  height?: number;
  targetCanvas?: HTMLCanvasElement;
}

/**
 * High-performance deterministic Film Grain and Texture Compositor.
 *
 * Implements GPU/WebGL2 procedural grain with Canvas2D fallback.
 * Guarantees temporal stability (deterministic seed), independent Digicam noise coexistence,
 * and distinct physical modeling for density, size, intensity, irregularity, shadow bias,
 * and highlight roll-off.
 */
export function applyGrainTexture(options: ApplyGrainOptions): HTMLCanvasElement {
  const { source, settings } = options;

  const w = options.width || (source as HTMLCanvasElement).width || 1920;
  const h = options.height || (source as HTMLCanvasElement).height || 1080;

  const canvas = options.targetCanvas || document.createElement('canvas');
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  // 1. If density is 0, draw source directly without grain
  if (settings.density <= 0) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(source, 0, 0, w, h);
    }
    return canvas;
  }

  // 2. Try GPU WebGL2 procedural rendering if supported
  if (typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined') {
    try {
      const glCanvas = renderGrainWebGL2(source, settings, w, h);
      if (glCanvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(glCanvas, 0, 0, w, h);
          return canvas;
        }
        return glCanvas;
      }
    } catch {
      // Fall through to deterministic Canvas2D CPU compositor
    }
  }

  // 3. Fallback to deterministic CPU pixel compositor
  return renderGrainCanvas2D(source, settings, w, h, canvas);
}

// ── CPU DETERMINISTIC PIXEL COMPOSITOR (Fallback & Test Verification) ────────
function renderGrainCanvas2D(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap,
  settings: GrainSettings,
  w: number,
  h: number,
  targetCanvas: HTMLCanvasElement
): HTMLCanvasElement {
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return targetCanvas;

  ctx.drawImage(source, 0, 0, w, h);

  // If in headless environment where getImageData is stubbed or missing, return
  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return targetCanvas;
  }

  const data = imgData.data;
  const len = data.length;

  const normDensity = settings.density / 100.0;
  const normSize = settings.size / 100.0;
  const normIntensity = settings.intensity / 100.0;
  const normIrreg = settings.irregularity / 100.0;
  const normShadowBias = settings.shadowBias / 100.0;
  const normHighlightRed = settings.highlightReduction / 100.0;
  const seed = settings.seed || 42.1337;

  const grainCellSize = Math.max(1, Math.round(1 + normSize * 5.0));

  for (let i = 0; i < len; i += 4) {
    const pixelIdx = i / 4;
    const x = pixelIdx % w;
    const y = Math.floor(pixelIdx / w);

    let gx = Math.floor(x / grainCellSize);
    let gy = Math.floor(y / grainCellSize);

    // Irregularity: fractal domain warping
    if (normIrreg > 0.001) {
      const warpX = hash2D(gx * 0.4, gy * 0.4, seed + 1.1) * normIrreg * 2.5;
      const warpY = hash2D(gx * 0.4 + 3.7, gy * 0.4 + 7.1, seed + 2.3) * normIrreg * 2.5;
      gx += Math.round(warpX);
      gy += Math.round(warpY);
    }

    // Base noise sample
    let n0 = hash2D(gx, gy, seed);

    // Distribution clustering
    if (settings.distribution === 'fine_clustered') {
      n0 = n0 * 0.65 + hash2D(x, y, seed + 9.5) * 0.35;
    } else if (settings.distribution === 'organic_clustered') {
      n0 = n0 * 0.7 + hash2D(gx * 0.5, gy * 0.5, seed + 5.5) * 0.3;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Normalized Rec.709 Luminance
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;

    // Shadow Bias weighting: deposits more grain in dark tones
    const shadowWeight = (1.0 - normShadowBias) + normShadowBias * Math.pow(Math.max(0, 1.0 - lum), 1.2) * 1.5;

    // Highlight Reduction: smoothly attenuates grain in bright burnouts
    const highlightWeight = Math.max(0, Math.min(1.0, 1.0 - normHighlightRed * Math.pow(Math.max(0, lum - 0.35) / 0.65, 1.5)));

    // Dynamic range distribution multiplier
    let distWeight = 1.0;
    if (settings.distribution === 'shadow_weighted') {
      distWeight = Math.max(0.2, 1.3 - lum * 0.9);
    } else if (settings.distribution === 'highlight_weighted') {
      distWeight = Math.max(0.2, 0.3 + lum * 1.2);
    }

    // Combined amplitude
    const weight = shadowWeight * highlightWeight * distWeight * normIntensity * (0.25 + 0.75 * normDensity);

    let deltaR: number;
    let deltaG: number;
    let deltaB: number;

    if (settings.character === 'monochrome') {
      const delta = n0 * weight * 128.0;
      deltaR = delta;
      deltaG = delta;
      deltaB = delta;
    } else if (settings.character === 'chromatic') {
      const nr = n0;
      const ng = hash2D(gx + 17, gy + 31, seed + 3.1);
      const nb = hash2D(gx + 53, gy + 79, seed + 6.7);
      deltaR = nr * weight * 128.0;
      deltaG = ng * weight * 128.0;
      deltaB = nb * weight * 128.0;
    } else {
      // Mixed: 70% luminance noise + 30% chromatic variation
      const nr = n0;
      const ng = hash2D(gx + 17, gy + 31, seed + 3.1);
      const nb = hash2D(gx + 53, gy + 79, seed + 6.7);
      deltaR = (0.7 * n0 + 0.3 * nr) * weight * 128.0;
      deltaG = (0.7 * n0 + 0.3 * ng) * weight * 128.0;
      deltaB = (0.7 * n0 + 0.3 * nb) * weight * 128.0;
    }

    data[i] = Math.max(0, Math.min(255, Math.round(r + deltaR)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(g + deltaG)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(b + deltaB)));
  }

  ctx.putImageData(imgData, 0, 0);
  return targetCanvas;
}

// ── GPU WEBGL2 PROCEDURAL GRAIN SHADER ──────────────────────────────────────
export const GRAIN_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
out vec2 v_texCoord;
void main() {
  v_texCoord = vec2((a_position.x + 1.0) * 0.5, 1.0 - (a_position.y + 1.0) * 0.5);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const GRAIN_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_image;
uniform vec2 u_resolution;
uniform float u_density;
uniform float u_size;
uniform float u_intensity;
uniform float u_irregularity;
uniform float u_shadowBias;
uniform float u_highlightReduction;
uniform float u_character;      // 0.0 = mono, 1.0 = chromatic, 2.0 = mixed
uniform float u_distribution;   // 0.0 = uniform, 1.0 = shadow, 2.0 = highlight, 3.0 = fine, 4.0 = organic
uniform float u_seed;

in vec2 v_texCoord;
out vec4 fragColor;

float hash2D(vec2 p, float s) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031 + s);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z) * 2.0 - 1.0;
}

void main() {
  vec4 src = texture(u_image, v_texCoord);
  if (u_density <= 0.0001) {
    fragColor = src;
    return;
  }

  float grainCellSize = max(1.0, 1.0 + u_size * 5.0);
  vec2 coord = floor((v_texCoord * u_resolution) / grainCellSize);

  // Irregularity: domain warping
  if (u_irregularity > 0.001) {
    vec2 warp = vec2(
      hash2D(coord * 0.4, u_seed + 1.1),
      hash2D(coord * 0.4 + vec2(3.7, 7.1), u_seed + 2.3)
    ) * (u_irregularity * 2.5);
    coord += floor(warp);
  }

  // Base noise
  float n0 = hash2D(coord, u_seed);

  // Distribution clustering
  if (u_distribution > 2.5 && u_distribution < 3.5) {
    // Fine clustered (T-grain)
    n0 = n0 * 0.65 + hash2D(v_texCoord * u_resolution, u_seed + 9.5) * 0.35;
  } else if (u_distribution > 3.5) {
    // Organic clustered
    n0 = n0 * 0.7 + hash2D(coord * 0.5, u_seed + 5.5) * 0.3;
  }

  // Luminance
  float lum = dot(src.rgb, vec3(0.299, 0.587, 0.114));

  // Shadow bias & highlight reduction
  float shadowWeight = (1.0 - u_shadowBias) + u_shadowBias * pow(clamp(1.0 - lum, 0.0, 1.0), 1.2) * 1.5;
  float highlightWeight = clamp(1.0 - u_highlightReduction * pow(clamp((lum - 0.35) / 0.65, 0.0, 1.0), 1.5), 0.0, 1.0);

  float distWeight = 1.0;
  if (u_distribution > 0.5 && u_distribution < 1.5) {
    distWeight = max(0.2, 1.3 - lum * 0.9);
  } else if (u_distribution > 1.5 && u_distribution < 2.5) {
    distWeight = max(0.2, 0.3 + lum * 1.2);
  }

  float weight = shadowWeight * highlightWeight * distWeight * u_intensity * (0.25 + 0.75 * u_density) * 0.5;

  vec3 delta;
  if (u_character < 0.5) {
    // Monochrome
    delta = vec3(n0 * weight);
  } else if (u_character < 1.5) {
    // Chromatic
    float nr = n0;
    float ng = hash2D(coord + vec2(17.0, 31.0), u_seed + 3.1);
    float nb = hash2D(coord + vec2(53.0, 79.0), u_seed + 6.7);
    delta = vec3(nr, ng, nb) * weight;
  } else {
    // Mixed
    float nr = n0;
    float ng = hash2D(coord + vec2(17.0, 31.0), u_seed + 3.1);
    float nb = hash2D(coord + vec2(53.0, 79.0), u_seed + 6.7);
    delta = mix(vec3(n0), vec3(nr, ng, nb), 0.3) * weight;
  }

  fragColor = vec4(clamp(src.rgb + delta, 0.0, 1.0), src.a);
}
`;

let cachedGLContext: {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  uResolutionLoc: WebGLUniformLocation;
  uDensityLoc: WebGLUniformLocation;
  uSizeLoc: WebGLUniformLocation;
  uIntensityLoc: WebGLUniformLocation;
  uIrregLoc: WebGLUniformLocation;
  uShadowLoc: WebGLUniformLocation;
  uHighlightLoc: WebGLUniformLocation;
  uCharLoc: WebGLUniformLocation;
  uDistLoc: WebGLUniformLocation;
  uSeedLoc: WebGLUniformLocation;
} | null = null;

function initGrainGL(): typeof cachedGLContext | null {
  if (cachedGLContext) return cachedGLContext;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    preserveDrawingBuffer: true,
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
  });
  if (!gl) return null;

  const vs = gl.createShader(gl.VERTEX_SHADER)!;
  gl.shaderSource(vs, GRAIN_VERTEX_SHADER);
  gl.compileShader(vs);

  const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(fs, GRAIN_FRAGMENT_SHADER);
  gl.compileShader(fs);

  const program = gl.createProgram()!;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }

  gl.useProgram(program);

  // Full-screen quad buffer
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  cachedGLContext = {
    canvas,
    gl,
    program,
    texture,
    uResolutionLoc: gl.getUniformLocation(program, 'u_resolution')!,
    uDensityLoc: gl.getUniformLocation(program, 'u_density')!,
    uSizeLoc: gl.getUniformLocation(program, 'u_size')!,
    uIntensityLoc: gl.getUniformLocation(program, 'u_intensity')!,
    uIrregLoc: gl.getUniformLocation(program, 'u_irregularity')!,
    uShadowLoc: gl.getUniformLocation(program, 'u_shadowBias')!,
    uHighlightLoc: gl.getUniformLocation(program, 'u_highlightReduction')!,
    uCharLoc: gl.getUniformLocation(program, 'u_character')!,
    uDistLoc: gl.getUniformLocation(program, 'u_distribution')!,
    uSeedLoc: gl.getUniformLocation(program, 'u_seed')!,
  };

  return cachedGLContext;
}

function renderGrainWebGL2(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap,
  settings: GrainSettings,
  w: number,
  h: number
): HTMLCanvasElement | null {
  const glCtx = initGrainGL();
  if (!glCtx) return null;

  const { gl, canvas, program, texture } = glCtx;

  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  gl.viewport(0, 0, w, h);
  gl.useProgram(program);

  // Upload source to texture
  gl.activeTexture?.(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

  // Character mapping
  let charNum = 0.0;
  if (settings.character === 'chromatic') charNum = 1.0;
  else if (settings.character === 'mixed') charNum = 2.0;

  // Distribution mapping
  let distNum = 0.0;
  if (settings.distribution === 'shadow_weighted') distNum = 1.0;
  else if (settings.distribution === 'highlight_weighted') distNum = 2.0;
  else if (settings.distribution === 'fine_clustered') distNum = 3.0;
  else if (settings.distribution === 'organic_clustered') distNum = 4.0;

  gl.uniform2f(glCtx.uResolutionLoc, w, h);
  gl.uniform1f(glCtx.uDensityLoc, settings.density / 100.0);
  gl.uniform1f(glCtx.uSizeLoc, settings.size / 100.0);
  gl.uniform1f(glCtx.uIntensityLoc, settings.intensity / 100.0);
  gl.uniform1f(glCtx.uIrregLoc, settings.irregularity / 100.0);
  gl.uniform1f(glCtx.uShadowLoc, settings.shadowBias / 100.0);
  gl.uniform1f(glCtx.uHighlightLoc, settings.highlightReduction / 100.0);
  gl.uniform1f(glCtx.uCharLoc, charNum);
  gl.uniform1f(glCtx.uDistLoc, distNum);
  gl.uniform1f(glCtx.uSeedLoc, settings.seed || 42.1337);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  return canvas;
}

// ── UTILITY: DETERMINISTIC PSEUDO-RANDOM HASH ──────────────────────────────
export function hash2D(x: number, y: number, s: number): number {
  const dot = x * 12.9898 + y * 78.233 + s * 37.719;
  const sin = Math.sin(dot) * 43758.5453;
  return (sin - Math.floor(sin)) * 2.0 - 1.0;
}

/**
 * Bakes film grain texture into a photo Blob at native resolution.
 * If grain density is 0 or Clean preset is active, returns original blob untouched.
 */
export async function bakeGrainIntoBlob(
  blob: Blob,
  settings: GrainSettings,
  width?: number,
  height?: number
): Promise<Blob> {
  if (settings.density <= 0) {
    return blob;
  }

  let source: ImageBitmap | HTMLImageElement;
  if (typeof createImageBitmap === 'function') {
    try {
      source = await createImageBitmap(blob);
    } catch {
      source = await loadImageElement(blob);
    }
  } else {
    source = await loadImageElement(blob);
  }

  const w = width || source.width;
  const h = height || source.height;

  const canvas = applyGrainTexture({
    source,
    settings,
    width: w,
    height: h,
  });

  return new Promise<Blob>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (b) => {
          resolve(b || blob);
        },
        'image/jpeg',
        0.94
      );
    } else {
      resolve(blob);
    }
  });
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}
