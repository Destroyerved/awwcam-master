import { baseFragmentShader } from './shaders/base.frag';
import { baseVertexShader } from './shaders/base.vert';
import {
  calculateScaledDimensions,
  getClampedDevicePixelRatio,
  DEFAULT_MAX_EDGE,
} from './resolution';

export interface RendererOptions {
  /** Set true for capture-mode renderers that need readback via toBlob/toDataURL */
  preserveDrawingBuffer?: boolean;
  /** Override the default 2560px longest-edge cap. Set to Infinity for full-res capture. */
  maxEdge?: number;
}

export interface ToneParameters {
  intensity: number;
  exposure: number;
  blackPoint: number;
  whitePoint: number;
  gamma: number;
  contrast: number;
  shadows: number;
  highlights: number;
  blacksTrim: number;
  whitesTrim: number;
  vignetteStrength: number;
  grainAmount: number;
  grainSize: number;
  sharpness: number;
  monochrome: number; // 0.0 for full color pass-through (ORIGINAL), 1.0 for monochrome/toned
  // Darkroom Duotone Tone parameters (used when monochrome > 0)
  shadowColor: [number, number, number];
  midtoneColor: [number, number, number];
  highlightColor: [number, number, number];
  tintIntensity: number;
  // 3-Way Color Balance Palette parameters (applied to color images)
  shadowTintColor: [number, number, number];
  midtoneTintColor: [number, number, number];
  highlightTintColor: [number, number, number];
  paletteStrength: number;
}

export const NONE_PRESET: ToneParameters = {
  intensity: 1.0,
  blackPoint: 0.0,
  whitePoint: 1.0,
  gamma: 1.0,
  contrast: 1.0,
  exposure: 0.0,
  shadows: 0.0,
  highlights: 0.0,
  blacksTrim: 0.0,
  whitesTrim: 0.0,
  vignetteStrength: 0.0,
  grainAmount: 0.0,
  grainSize: 1.0,
  sharpness: 0.0,
  monochrome: 0.0,
  shadowColor: [0.0, 0.0, 0.0],
  midtoneColor: [0.5, 0.5, 0.5],
  highlightColor: [1.0, 1.0, 1.0],
  tintIntensity: 0.0,
  shadowTintColor: [0.0, 0.0, 0.0],
  midtoneTintColor: [0.5, 0.5, 0.5],
  highlightTintColor: [1.0, 1.0, 1.0],
  paletteStrength: 0.0,
};

export const CLASSIC_PRESET: ToneParameters = {
  intensity: 1.0,
  blackPoint: 0.03,
  whitePoint: 0.97,
  gamma: 1.0,
  contrast: 1.05,
  exposure: 0.0,
  shadows: 0.0,
  highlights: 0.0,
  blacksTrim: 0.0,
  whitesTrim: 0.0,
  vignetteStrength: 0.05,
  grainAmount: 0.02,
  grainSize: 1.0,
  sharpness: 0.0,
  monochrome: 1.0,
  shadowColor: [0.0, 0.0, 0.0],
  midtoneColor: [0.5, 0.5, 0.5],
  highlightColor: [1.0, 1.0, 1.0],
  tintIntensity: 0.0,
  shadowTintColor: [0.0, 0.0, 0.0],
  midtoneTintColor: [0.5, 0.5, 0.5],
  highlightTintColor: [1.0, 1.0, 1.0],
  paletteStrength: 0.0,
};

export type RenderSource =
  | HTMLVideoElement
  | HTMLImageElement
  | HTMLCanvasElement
  | ImageBitmap
  | OffscreenCanvas;

export function getRenderSourceDimensions(source: RenderSource): {
  width: number;
  height: number;
  ready: boolean;
} {
  if (!source) return { width: 0, height: 0, ready: false };

  // 1. Video element or mock video object
  if (
    (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) ||
    ('videoWidth' in source && 'videoHeight' in source)
  ) {
    const video = source as HTMLVideoElement;
    const readyState =
      typeof video.readyState === 'number'
        ? video.readyState
        : typeof HTMLMediaElement !== 'undefined'
        ? HTMLMediaElement.HAVE_CURRENT_DATA
        : 2;
    const minReady = typeof HTMLMediaElement !== 'undefined' ? HTMLMediaElement.HAVE_CURRENT_DATA : 2;
    return {
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
      ready:
        readyState >= minReady &&
        (video.videoWidth || 0) > 0 &&
        (video.videoHeight || 0) > 0,
    };
  }

  // 2. Image element or mock image
  if (
    (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) ||
    ('naturalWidth' in source || 'naturalHeight' in source)
  ) {
    const img = source as HTMLImageElement;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    const complete = typeof img.complete === 'boolean' ? img.complete : true;
    return {
      width: w,
      height: h,
      ready: complete && w > 0 && h > 0,
    };
  }

  // 3. Canvas / ImageBitmap / OffscreenCanvas or mock canvas
  if ('width' in source && 'height' in source) {
    return {
      width: source.width || 0,
      height: source.height || 0,
      ready: (source.width || 0) > 0 && (source.height || 0) > 0,
    };
  }

  return { width: 0, height: 0, ready: false };
}

export class WebGL2Renderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram | null = null;
  private vertShader: WebGLShader | null = null;
  private fragShader: WebGLShader | null = null;
  private vbo: WebGLBuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private videoTexture: WebGLTexture | null = null;

  // Uniform locations
  private uVideoTextureLoc: WebGLUniformLocation | null = null;
  private uTexelSizeLoc: WebGLUniformLocation | null = null;
  private uResolutionLoc: WebGLUniformLocation | null = null;
  private uIntensityLoc: WebGLUniformLocation | null = null;
  private uExposureLoc: WebGLUniformLocation | null = null;
  private uBlackPointLoc: WebGLUniformLocation | null = null;
  private uWhitePointLoc: WebGLUniformLocation | null = null;
  private uGammaLoc: WebGLUniformLocation | null = null;
  private uContrastLoc: WebGLUniformLocation | null = null;
  private uShadowsLoc: WebGLUniformLocation | null = null;
  private uHighlightsLoc: WebGLUniformLocation | null = null;
  private uBlacksTrimLoc: WebGLUniformLocation | null = null;
  private uWhitesTrimLoc: WebGLUniformLocation | null = null;
  private uVignetteStrengthLoc: WebGLUniformLocation | null = null;
  private uGrainAmountLoc: WebGLUniformLocation | null = null;
  private uGrainSeedLoc: WebGLUniformLocation | null = null;
  private uGrainSizeLoc: WebGLUniformLocation | null = null;
  private uSharpnessLoc: WebGLUniformLocation | null = null;
  private uShadowColorLoc: WebGLUniformLocation | null = null;
  private uMidtoneColorLoc: WebGLUniformLocation | null = null;
  private uHighlightColorLoc: WebGLUniformLocation | null = null;
  private uTintIntensityLoc: WebGLUniformLocation | null = null;
  private uShadowTintColorLoc: WebGLUniformLocation | null = null;
  private uMidtoneTintColorLoc: WebGLUniformLocation | null = null;
  private uHighlightTintColorLoc: WebGLUniformLocation | null = null;
  private uPaletteStrengthLoc: WebGLUniformLocation | null = null;
  private uMonochromeLoc: WebGLUniformLocation | null = null;

  // Tone parameter interpolation state
  private currentToneParams: ToneParameters = { ...NONE_PRESET };
  private startToneParams: ToneParameters = { ...NONE_PRESET };
  private targetToneParams: ToneParameters = { ...NONE_PRESET };
  private isTransitioning = false;
  private transitionStartTime = 0;
  private transitionDurationMs = 150;

  // Grain seed clock (updates at ~14 Hz = ~71ms interval)
  private grainSeed = 1.0;
  private lastGrainTime = 0;
  private readonly grainIntervalMs = 1000 / 14;

  // Performance: dirty-flag uniform uploads
  private uniformsDirty = true;
  private programBound = false;

  // Performance: cached source dimensions to avoid per-frame recalculation
  private cachedSrcWidth = 0;
  private cachedSrcHeight = 0;
  private cachedDpr = 0;
  private cachedOutWidth = 0;
  private cachedOutHeight = 0;

  // Performance: track texture dimensions for texSubImage2D optimization
  private lastTexWidth = 0;
  private lastTexHeight = 0;

  private isDestroyed = false;
  private maxEdge: number;

  constructor(
    canvas: HTMLCanvasElement,
    initialParams: ToneParameters = NONE_PRESET,
    options: RendererOptions = {}
  ) {
    this.canvas = canvas;
    this.maxEdge = options.maxEdge ?? DEFAULT_MAX_EDGE;
    this.currentToneParams = { ...initialParams };
    this.startToneParams = { ...initialParams };
    this.targetToneParams = { ...initialParams };

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      desynchronized: !options.preserveDrawingBuffer,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      throw new Error('WebGL2 is not supported or could not be initialized.');
    }

    this.gl = gl;
    this.initPipeline();
  }

  private compileShader(source: string, type: number): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error(`Failed to create shader of type ${type}`);
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    const success = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
    if (!success) {
      const info = gl.getShaderInfoLog(shader) || 'Unknown compilation error';
      gl.deleteShader(shader);
      throw new Error(`Shader compilation failed: ${info}`);
    }

    return shader;
  }

  private initPipeline(): void {
    const gl = this.gl;

    // 1. Compile Shaders
    this.vertShader = this.compileShader(baseVertexShader, gl.VERTEX_SHADER);
    this.fragShader = this.compileShader(baseFragmentShader, gl.FRAGMENT_SHADER);

    // 2. Link Program
    const program = gl.createProgram();
    if (!program) {
      throw new Error('Failed to create WebGL program.');
    }

    gl.attachShader(program, this.vertShader);
    gl.attachShader(program, this.fragShader);
    gl.linkProgram(program);

    const success = gl.getProgramParameter(program, gl.LINK_STATUS);
    if (!success) {
      const info = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error(`Program link failed: ${info}`);
    }

    this.program = program;

    // Retrieve uniform locations
    this.uVideoTextureLoc = gl.getUniformLocation(program, 'u_videoTexture');
    this.uTexelSizeLoc = gl.getUniformLocation(program, 'u_texelSize');
    this.uResolutionLoc = gl.getUniformLocation(program, 'u_resolution');
    this.uIntensityLoc = gl.getUniformLocation(program, 'u_intensity');
    this.uExposureLoc = gl.getUniformLocation(program, 'u_exposure');
    this.uBlackPointLoc = gl.getUniformLocation(program, 'u_blackPoint');
    this.uWhitePointLoc = gl.getUniformLocation(program, 'u_whitePoint');
    this.uGammaLoc = gl.getUniformLocation(program, 'u_gamma');
    this.uContrastLoc = gl.getUniformLocation(program, 'u_contrast');
    this.uShadowsLoc = gl.getUniformLocation(program, 'u_shadows');
    this.uHighlightsLoc = gl.getUniformLocation(program, 'u_highlights');
    this.uBlacksTrimLoc = gl.getUniformLocation(program, 'u_blacksTrim');
    this.uWhitesTrimLoc = gl.getUniformLocation(program, 'u_whitesTrim');
    this.uVignetteStrengthLoc = gl.getUniformLocation(program, 'u_vignetteStrength');
    this.uGrainAmountLoc = gl.getUniformLocation(program, 'u_grainAmount');
    this.uGrainSeedLoc = gl.getUniformLocation(program, 'u_grainSeed');
    this.uGrainSizeLoc = gl.getUniformLocation(program, 'u_grainSize');
    this.uSharpnessLoc = gl.getUniformLocation(program, 'u_sharpness');
    this.uShadowColorLoc = gl.getUniformLocation(program, 'u_shadowColor');
    this.uMidtoneColorLoc = gl.getUniformLocation(program, 'u_midtoneColor');
    this.uHighlightColorLoc = gl.getUniformLocation(program, 'u_highlightColor');
    this.uTintIntensityLoc = gl.getUniformLocation(program, 'u_tintIntensity');
    this.uShadowTintColorLoc = gl.getUniformLocation(program, 'u_shadowTintColor');
    this.uMidtoneTintColorLoc = gl.getUniformLocation(program, 'u_midtoneTintColor');
    this.uHighlightTintColorLoc = gl.getUniformLocation(program, 'u_highlightTintColor');
    this.uPaletteStrengthLoc = gl.getUniformLocation(program, 'u_paletteStrength');
    this.uMonochromeLoc = gl.getUniformLocation(program, 'u_monochrome');

    // 3. Geometry Buffers & VAO
    const quadData = new Float32Array([
      // pos.x, pos.y, tex.u, tex.v
      -1.0, -1.0, 0.0, 1.0,
       1.0, -1.0, 1.0, 1.0,
      -1.0,  1.0, 0.0, 0.0,
      -1.0,  1.0, 0.0, 0.0,
       1.0, -1.0, 1.0, 1.0,
       1.0,  1.0, 1.0, 0.0,
    ]);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const aPosLoc = gl.getAttribLocation(program, 'a_position');
    const aTexLoc = gl.getAttribLocation(program, 'a_texCoord');

    const stride = 4 * Float32Array.BYTES_PER_ELEMENT;

    if (aPosLoc >= 0) {
      gl.enableVertexAttribArray(aPosLoc);
      gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, stride, 0);
    }

    if (aTexLoc >= 0) {
      gl.enableVertexAttribArray(aTexLoc);
      gl.vertexAttribPointer(
        aTexLoc,
        2,
        gl.FLOAT,
        false,
        stride,
        2 * Float32Array.BYTES_PER_ELEMENT
      );
    }

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    // 4. Video Texture
    this.videoTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * Sets target tone parameters with smooth transition (default 150ms).
   */
  public setToneParameters(params: Partial<ToneParameters>, durationMs = 150): void {
    this.targetToneParams = {
      ...this.targetToneParams,
      ...params,
    };

    if (durationMs <= 0) {
      this.currentToneParams = { ...this.targetToneParams };
      this.startToneParams = { ...this.targetToneParams };
      this.isTransitioning = false;
      this.uniformsDirty = true;
      return;
    }

    // Rebase transition smoothly from the current interpolated state
    this.startToneParams = { ...this.currentToneParams };
    this.transitionStartTime = performance.now();
    this.transitionDurationMs = durationMs;
    this.isTransitioning = true;
    this.uniformsDirty = true;
  }

  public getToneParameters(): ToneParameters {
    return { ...this.currentToneParams };
  }

  public getTargetToneParameters(): ToneParameters {
    return { ...this.targetToneParams };
  }

  public render(source: RenderSource): void {
    if (this.isDestroyed || !this.program || !this.gl) return;

    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const gl = this.gl;
    const now = performance.now();

    // 1. Interpolate uniforms over transition period
    if (this.isTransitioning) {
      const elapsed = now - this.transitionStartTime;
      const rawProgress = Math.min(Math.max(elapsed / this.transitionDurationMs, 0.0), 1.0);
      // Smooth cubic ease-out
      const t = 1.0 - Math.pow(1.0 - rawProgress, 3.0);

      const s = this.startToneParams;
      const target = this.targetToneParams;

      this.currentToneParams = {
        intensity: s.intensity + (target.intensity - s.intensity) * t,
        exposure: s.exposure + (target.exposure - s.exposure) * t,
        blackPoint: s.blackPoint + (target.blackPoint - s.blackPoint) * t,
        whitePoint: s.whitePoint + (target.whitePoint - s.whitePoint) * t,
        gamma: s.gamma + (target.gamma - s.gamma) * t,
        contrast: s.contrast + (target.contrast - s.contrast) * t,
        shadows: s.shadows + (target.shadows - s.shadows) * t,
        highlights: s.highlights + (target.highlights - s.highlights) * t,
        blacksTrim: s.blacksTrim + (target.blacksTrim - s.blacksTrim) * t,
        whitesTrim: s.whitesTrim + (target.whitesTrim - s.whitesTrim) * t,
        vignetteStrength: s.vignetteStrength + (target.vignetteStrength - s.vignetteStrength) * t,
        grainAmount: s.grainAmount + (target.grainAmount - s.grainAmount) * t,
        grainSize: s.grainSize + (target.grainSize - s.grainSize) * t,
        sharpness: s.sharpness + (target.sharpness - s.sharpness) * t,
        monochrome: s.monochrome + (target.monochrome - s.monochrome) * t,
        shadowColor: [
          s.shadowColor[0] + (target.shadowColor[0] - s.shadowColor[0]) * t,
          s.shadowColor[1] + (target.shadowColor[1] - s.shadowColor[1]) * t,
          s.shadowColor[2] + (target.shadowColor[2] - s.shadowColor[2]) * t,
        ],
        midtoneColor: [
          s.midtoneColor[0] + (target.midtoneColor[0] - s.midtoneColor[0]) * t,
          s.midtoneColor[1] + (target.midtoneColor[1] - s.midtoneColor[1]) * t,
          s.midtoneColor[2] + (target.midtoneColor[2] - s.midtoneColor[2]) * t,
        ],
        highlightColor: [
          s.highlightColor[0] + (target.highlightColor[0] - s.highlightColor[0]) * t,
          s.highlightColor[1] + (target.highlightColor[1] - s.highlightColor[1]) * t,
          s.highlightColor[2] + (target.highlightColor[2] - s.highlightColor[2]) * t,
        ],
        tintIntensity: s.tintIntensity + (target.tintIntensity - s.tintIntensity) * t,
        shadowTintColor: [
          s.shadowTintColor[0] + (target.shadowTintColor[0] - s.shadowTintColor[0]) * t,
          s.shadowTintColor[1] + (target.shadowTintColor[1] - s.shadowTintColor[1]) * t,
          s.shadowTintColor[2] + (target.shadowTintColor[2] - s.shadowTintColor[2]) * t,
        ],
        midtoneTintColor: [
          s.midtoneTintColor[0] + (target.midtoneTintColor[0] - s.midtoneTintColor[0]) * t,
          s.midtoneTintColor[1] + (target.midtoneTintColor[1] - s.midtoneTintColor[1]) * t,
          s.midtoneTintColor[2] + (target.midtoneTintColor[2] - s.midtoneTintColor[2]) * t,
        ],
        highlightTintColor: [
          s.highlightTintColor[0] + (target.highlightTintColor[0] - s.highlightTintColor[0]) * t,
          s.highlightTintColor[1] + (target.highlightTintColor[1] - s.highlightTintColor[1]) * t,
          s.highlightTintColor[2] + (target.highlightTintColor[2] - s.highlightTintColor[2]) * t,
        ],
        paletteStrength: s.paletteStrength + (target.paletteStrength - s.paletteStrength) * t,
      };

      // Transition always means uniforms changed
      this.uniformsDirty = true;

      if (rawProgress >= 1.0) {
        this.isTransitioning = false;
        this.currentToneParams = { ...this.targetToneParams };
      }
    }

    // 2. Update grain seed at approximately 12–15 Hz
    if (now - this.lastGrainTime >= this.grainIntervalMs) {
      this.lastGrainTime = now;
      this.grainSeed = (this.grainSeed + 0.173 + Math.random() * 0.5) % 100.0;
      this.uniformsDirty = true;
    }

    // 3. Cap working resolution preserving aspect ratio and scale for High-DPI (cached)
    let width: number;
    let height: number;
    let dimensionsChanged = false;
    const currentDpr = getClampedDevicePixelRatio();

    if (
      srcWidth !== this.cachedSrcWidth ||
      srcHeight !== this.cachedSrcHeight ||
      currentDpr !== this.cachedDpr
    ) {
      const scaled = calculateScaledDimensions(srcWidth, srcHeight, currentDpr, this.maxEdge);
      width = scaled.physicalWidth;
      height = scaled.physicalHeight;

      this.cachedSrcWidth = srcWidth;
      this.cachedSrcHeight = srcHeight;
      this.cachedDpr = currentDpr;
      this.cachedOutWidth = width;
      this.cachedOutHeight = height;
      dimensionsChanged = true;
    } else {
      width = this.cachedOutWidth;
      height = this.cachedOutHeight;
    }

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.uniformsDirty = true;
    }

    // Always update GL viewport to physical pixel buffer
    gl.viewport(0, 0, width, height);

    // 4. Bind Shader Program if needed
    if (!this.programBound) {
      gl.useProgram(this.program);
      this.programBound = true;
      this.uniformsDirty = true; // Force uniform upload after program bind
    }

    // 5. Upload Uniforms only when dirty
    if (this.uniformsDirty) {
      const p = this.currentToneParams;
      if (this.uTexelSizeLoc) gl.uniform2f(this.uTexelSizeLoc, 1.0 / width, 1.0 / height);
      if (this.uResolutionLoc) gl.uniform2f(this.uResolutionLoc, width, height);

      if (this.uIntensityLoc) gl.uniform1f(this.uIntensityLoc, p.intensity);
      if (this.uExposureLoc) gl.uniform1f(this.uExposureLoc, p.exposure);
      if (this.uBlackPointLoc) gl.uniform1f(this.uBlackPointLoc, p.blackPoint);
      if (this.uWhitePointLoc) gl.uniform1f(this.uWhitePointLoc, p.whitePoint);
      if (this.uGammaLoc) gl.uniform1f(this.uGammaLoc, p.gamma);
      if (this.uContrastLoc) gl.uniform1f(this.uContrastLoc, p.contrast);
      if (this.uShadowsLoc) gl.uniform1f(this.uShadowsLoc, p.shadows);
      if (this.uHighlightsLoc) gl.uniform1f(this.uHighlightsLoc, p.highlights);
      if (this.uBlacksTrimLoc) gl.uniform1f(this.uBlacksTrimLoc, p.blacksTrim);
      if (this.uWhitesTrimLoc) gl.uniform1f(this.uWhitesTrimLoc, p.whitesTrim);
      if (this.uVignetteStrengthLoc) gl.uniform1f(this.uVignetteStrengthLoc, p.vignetteStrength);
      if (this.uGrainAmountLoc) gl.uniform1f(this.uGrainAmountLoc, p.grainAmount);
      if (this.uGrainSeedLoc) gl.uniform1f(this.uGrainSeedLoc, this.grainSeed);
      if (this.uGrainSizeLoc) gl.uniform1f(this.uGrainSizeLoc, p.grainSize);
      if (this.uSharpnessLoc) gl.uniform1f(this.uSharpnessLoc, p.sharpness);
      if (this.uMonochromeLoc) gl.uniform1f(this.uMonochromeLoc, p.monochrome);

      if (this.uShadowColorLoc) gl.uniform3f(this.uShadowColorLoc, p.shadowColor[0], p.shadowColor[1], p.shadowColor[2]);
      if (this.uMidtoneColorLoc) gl.uniform3f(this.uMidtoneColorLoc, p.midtoneColor[0], p.midtoneColor[1], p.midtoneColor[2]);
      if (this.uHighlightColorLoc) gl.uniform3f(this.uHighlightColorLoc, p.highlightColor[0], p.highlightColor[1], p.highlightColor[2]);
      if (this.uTintIntensityLoc) gl.uniform1f(this.uTintIntensityLoc, p.tintIntensity);

      if (this.uShadowTintColorLoc) gl.uniform3f(this.uShadowTintColorLoc, p.shadowTintColor[0], p.shadowTintColor[1], p.shadowTintColor[2]);
      if (this.uMidtoneTintColorLoc) gl.uniform3f(this.uMidtoneTintColorLoc, p.midtoneTintColor[0], p.midtoneTintColor[1], p.midtoneTintColor[2]);
      if (this.uHighlightTintColorLoc) gl.uniform3f(this.uHighlightTintColorLoc, p.highlightTintColor[0], p.highlightTintColor[1], p.highlightTintColor[2]);
      if (this.uPaletteStrengthLoc) gl.uniform1f(this.uPaletteStrengthLoc, p.paletteStrength);

      this.uniformsDirty = false;
    }

    // 6. Upload source frame to texture (use texSubImage2D when dimensions match)
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);

    if (srcWidth === this.lastTexWidth && srcHeight === this.lastTexHeight && !dimensionsChanged) {
      // Same-size frame: sub-upload avoids GPU-side texture reallocation
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.lastTexWidth = srcWidth;
      this.lastTexHeight = srcHeight;
    }

    if (this.uVideoTextureLoc) gl.uniform1i(this.uVideoTextureLoc, 0);

    // 7. Draw full-screen textured quad
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  /**
   * Renders a single frame at a specific canvas resolution, bypassing the maxEdge cap.
   * Used by the capture and editing pipelines for full-resolution output.
   */
  public renderAtResolution(source: RenderSource, targetWidth: number, targetHeight: number): void {
    if (this.isDestroyed || !this.program || !this.gl) return;
    const { ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const gl = this.gl;
    const now = performance.now();

    // No interpolation for capture — use current params directly
    if (this.isTransitioning) {
      this.currentToneParams = { ...this.targetToneParams };
      this.isTransitioning = false;
    }

    // Update grain seed
    if (now - this.lastGrainTime >= this.grainIntervalMs) {
      this.lastGrainTime = now;
      this.grainSeed = (this.grainSeed + 0.173 + Math.random() * 0.5) % 100.0;
    }

    const width = targetWidth;
    const height = targetHeight;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);

    gl.useProgram(this.program);

    // Upload uniforms
    const p = this.currentToneParams;
    if (this.uTexelSizeLoc) gl.uniform2f(this.uTexelSizeLoc, 1.0 / width, 1.0 / height);
    if (this.uResolutionLoc) gl.uniform2f(this.uResolutionLoc, width, height);

    if (this.uIntensityLoc) gl.uniform1f(this.uIntensityLoc, p.intensity);
    if (this.uExposureLoc) gl.uniform1f(this.uExposureLoc, p.exposure);
    if (this.uBlackPointLoc) gl.uniform1f(this.uBlackPointLoc, p.blackPoint);
    if (this.uWhitePointLoc) gl.uniform1f(this.uWhitePointLoc, p.whitePoint);
    if (this.uGammaLoc) gl.uniform1f(this.uGammaLoc, p.gamma);
    if (this.uContrastLoc) gl.uniform1f(this.uContrastLoc, p.contrast);
    if (this.uShadowsLoc) gl.uniform1f(this.uShadowsLoc, p.shadows);
    if (this.uHighlightsLoc) gl.uniform1f(this.uHighlightsLoc, p.highlights);
    if (this.uBlacksTrimLoc) gl.uniform1f(this.uBlacksTrimLoc, p.blacksTrim);
    if (this.uWhitesTrimLoc) gl.uniform1f(this.uWhitesTrimLoc, p.whitesTrim);
    if (this.uVignetteStrengthLoc) gl.uniform1f(this.uVignetteStrengthLoc, p.vignetteStrength);
    if (this.uGrainAmountLoc) gl.uniform1f(this.uGrainAmountLoc, p.grainAmount);
    if (this.uGrainSeedLoc) gl.uniform1f(this.uGrainSeedLoc, this.grainSeed);
    if (this.uGrainSizeLoc) gl.uniform1f(this.uGrainSizeLoc, p.grainSize);
    if (this.uSharpnessLoc) gl.uniform1f(this.uSharpnessLoc, p.sharpness);
    if (this.uMonochromeLoc) gl.uniform1f(this.uMonochromeLoc, p.monochrome);

    if (this.uShadowColorLoc) gl.uniform3f(this.uShadowColorLoc, p.shadowColor[0], p.shadowColor[1], p.shadowColor[2]);
    if (this.uMidtoneColorLoc) gl.uniform3f(this.uMidtoneColorLoc, p.midtoneColor[0], p.midtoneColor[1], p.midtoneColor[2]);
    if (this.uHighlightColorLoc) gl.uniform3f(this.uHighlightColorLoc, p.highlightColor[0], p.highlightColor[1], p.highlightColor[2]);
    if (this.uTintIntensityLoc) gl.uniform1f(this.uTintIntensityLoc, p.tintIntensity);

    if (this.uShadowTintColorLoc) gl.uniform3f(this.uShadowTintColorLoc, p.shadowTintColor[0], p.shadowTintColor[1], p.shadowTintColor[2]);
    if (this.uMidtoneTintColorLoc) gl.uniform3f(this.uMidtoneTintColorLoc, p.midtoneTintColor[0], p.midtoneTintColor[1], p.midtoneTintColor[2]);
    if (this.uHighlightTintColorLoc) gl.uniform3f(this.uHighlightTintColorLoc, p.highlightTintColor[0], p.highlightTintColor[1], p.highlightTintColor[2]);
    if (this.uPaletteStrengthLoc) gl.uniform1f(this.uPaletteStrengthLoc, p.paletteStrength);

    // Upload source frame
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (this.uVideoTextureLoc) gl.uniform1i(this.uVideoTextureLoc, 0);

    // Draw
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  /**
   * Forces invalidation of cached dimensions and DPR, triggering re-measurement on the next render.
   */
  public invalidateDimensions(): void {
    this.cachedSrcWidth = 0;
    this.cachedSrcHeight = 0;
    this.cachedDpr = 0;
    this.cachedOutWidth = 0;
    this.cachedOutHeight = 0;
    this.uniformsDirty = true;
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.programBound = false;

    const gl = this.gl;
    if (gl) {
      if (this.videoTexture) {
        gl.deleteTexture(this.videoTexture);
        this.videoTexture = null;
      }
      if (this.vbo) {
        gl.deleteBuffer(this.vbo);
        this.vbo = null;
      }
      if (this.vao) {
        gl.deleteVertexArray(this.vao);
        this.vao = null;
      }
      if (this.vertShader) {
        gl.deleteShader(this.vertShader);
        this.vertShader = null;
      }
      if (this.fragShader) {
        gl.deleteShader(this.fragShader);
        this.fragShader = null;
      }
      if (this.program) {
        gl.deleteProgram(this.program);
        this.program = null;
      }
    }
  }
}
