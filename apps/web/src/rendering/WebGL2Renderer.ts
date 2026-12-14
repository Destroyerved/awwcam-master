import { baseFragmentShader } from './shaders/base.frag';
import { baseVertexShader } from './shaders/base.vert';
import {
  calculateScaledDimensions,
  calculatePreviewDimensions,
  computeCropCoverScale,
  getClampedDevicePixelRatio,
  DEFAULT_MAX_EDGE,
} from './resolution';
import {
  DEFAULT_PHOTO_MODE_ID,
  getPhotoModeById,
  PhotoModeDefinition,
} from '../photoModes';
import { TrackedBlob } from '../photoModes/blobTracker';
import { getDigicamById } from '../digicams/registry';
import type { DigicamSettings } from '../stores/digicamStore';
import type { DigicamProfile, FilmLook } from '../digicams/types';

/** Light leak origins in texture space, indexed by FilmLook.leakCorner (the quad maps v = 0 to the top edge). */
const FILM_LEAK_ORIGINS: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.0], // top-left
  [1.0, 0.0], // top-right
  [1.0, 1.0], // bottom-right
  [0.0, 1.0], // bottom-left
];

export interface RendererOptions {
  /** Set true for capture-mode renderers that need readback via toBlob/toDataURL */
  preserveDrawingBuffer?: boolean;
  /** Override the default 2560px longest-edge cap. Set to Infinity for full-res capture. */
  maxEdge?: number;
}

export interface PhotoModeParameters {
  phosphorColor?: [number, number, number];
  isMonochromePhosphor?: boolean;
  crtIntensity?: number;
  crtBarrelDistortion?: number;
  crtScanlineStrength?: number;
  crtScanlineDensity?: number;
  crtAberration?: number;
  crtBloom?: number;
  crtJitter?: number;
  scanlineDensity?: number;
  enableBloom?: boolean;
  enableAberration?: boolean;
  // 1-BIT fine options
  oneBitIntensity?: number;
  oneBitThreshold?: number;
  oneBitContrast?: number;
  oneBitDitherSize?: number;
  oneBitMatrixType?: number;
  oneBitInkColor?: [number, number, number];
  oneBitPaperColor?: [number, number, number];

  noiseSeed?: number;
  depthRampColors?: number[];
  depthStrength?: number;
  depthEdge?: number;
  depthInvert?: number;
  depthContourDensity?: number;
  trackedBlobs?: TrackedBlob[];
  datamoshIntensity?: number;
  datamoshMotion?: number;
  datamoshBands?: number;
  datamoshChannels?: number;
  datamoshPersistence?: number;
  glitchSeed?: number;
  nvColor?: [number, number, number];
  nvGain?: number;
  nvNoise?: number;
  nvBloom?: number;
  nvGoggleMask?: number;
  nvHexGrid?: number;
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
  ditherMode: number; // 0.0 for none, 1.0 for bayer4x4, 2.0 for bayer8x8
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
  // Custom Color Treatment parameters (Monochrome & Duotone)
  colorTreatmentType?: number; // 0.0 = none, 1.0 = monochrome, 2.0 = duotone
  monoColor?: [number, number, number];
  monoHasTint?: number;
  monoStrength?: number;
  monoContrast?: number;
  monoBlackPoint?: number;
  monoWhitePoint?: number;
  duoShadowColor?: [number, number, number];
  duoHighlightColor?: [number, number, number];
  duoStrength?: number;
  duoMidpoint?: number;
  duoContrast?: number;
  duoBlackPoint?: number;
  duoWhitePoint?: number;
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
  ditherMode: 0.0,
  shadowColor: [0.0, 0.0, 0.0],
  midtoneColor: [0.5, 0.5, 0.5],
  highlightColor: [1.0, 1.0, 1.0],
  tintIntensity: 0.0,
  shadowTintColor: [0.0, 0.0, 0.0],
  midtoneTintColor: [0.5, 0.5, 0.5],
  highlightTintColor: [1.0, 1.0, 1.0],
  paletteStrength: 0.0,
  colorTreatmentType: 0.0,
  monoColor: [0.0, 0.0, 0.0],
  monoHasTint: 0.0,
  monoStrength: 1.0,
  monoContrast: 1.0,
  monoBlackPoint: 0.0,
  monoWhitePoint: 1.0,
  duoShadowColor: [0.1, 0.09, 0.16],
  duoHighlightColor: [0.96, 0.91, 0.82],
  duoStrength: 1.0,
  duoMidpoint: 0.5,
  duoContrast: 1.0,
  duoBlackPoint: 0.0,
  duoWhitePoint: 1.0,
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
  ditherMode: 0.0,
  shadowColor: [0.0, 0.0, 0.0],
  midtoneColor: [0.5, 0.5, 0.5],
  highlightColor: [1.0, 1.0, 1.0],
  tintIntensity: 0.0,
  shadowTintColor: [0.0, 0.0, 0.0],
  midtoneTintColor: [0.5, 0.5, 0.5],
  highlightTintColor: [1.0, 1.0, 1.0],
  paletteStrength: 0.0,
  colorTreatmentType: 0.0,
  monoColor: [0.0, 0.0, 0.0],
  monoHasTint: 0.0,
  monoStrength: 1.0,
  monoContrast: 1.0,
  monoBlackPoint: 0.0,
  monoWhitePoint: 1.0,
  duoShadowColor: [0.1, 0.09, 0.16],
  duoHighlightColor: [0.96, 0.91, 0.82],
  duoStrength: 1.0,
  duoMidpoint: 0.5,
  duoContrast: 1.0,
  duoBlackPoint: 0.0,
  duoWhitePoint: 1.0,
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

interface ProgramInfo {
  program: WebGLProgram;
  fragShader: WebGLShader;
  uniformLocations: Map<string, WebGLUniformLocation | null>;
}

export class WebGL2Renderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private vertShader: WebGLShader | null = null;
  private vbo: WebGLBuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private videoTexture: WebGLTexture | null = null;

  // Multi-program Shader Cache
  private baseProgramInfo: ProgramInfo | null = null;
  private activeProgramInfo: ProgramInfo | null = null;
  private programCache = new Map<string, ProgramInfo>();
  private activePhotoModeId: string = DEFAULT_PHOTO_MODE_ID;
  private activeDigicamId: string | null = 'ccd-03';
  private activeDigicamOverride: DigicamProfile | null = null;
  private digicamSettings: Partial<DigicamSettings> | null = null;

  // Intermediate Framebuffer & Texture for Multi-Pass Pipelining (Base Pass -> Photo Mode Pass)
  private intermediateFbo: WebGLFramebuffer | null = null;
  private intermediateTexture: WebGLTexture | null = null;
  private intermediateAllocatedWidth = 0;
  private intermediateAllocatedHeight = 0;

  // Previous-Frame Ping-Pong Framebuffer / Textures for temporal shaders (Datamosh, feedback)
  private pingPongTextures: [WebGLTexture | null, WebGLTexture | null] = [null, null];
  private pingPongIndex = 0;
  private pingPongAllocatedWidth = 0;
  private pingPongAllocatedHeight = 0;

  // Photo Mode custom parameters (e.g. CRT phosphor color, bloom, scanline density)
  private photoModeParams: PhotoModeParameters = {
    phosphorColor: [0.96, 0.98, 1.0],
    scanlineDensity: 1.0,
    enableBloom: true,
    enableAberration: true,
    noiseSeed: 0,
  };

  // Tone parameter interpolation state
  private currentToneParams: ToneParameters = { ...NONE_PRESET };
  private startToneParams: ToneParameters = { ...NONE_PRESET };
  private targetToneParams: ToneParameters = { ...NONE_PRESET };
  private isTransitioning = false;
  private transitionStartTime = 0;
  private transitionDurationMs = 150;

  // Grain seed & time clock
  private startTime = performance.now();
  private grainSeed = 1.0;
  /** Digital zoom factor (1 = none): samples a smaller centered part of the camera frame */
  private digitalZoom = 1;
  private lastGrainTime = 0;
  private readonly grainIntervalMs = 1000 / 14;

  // Datamosh discrete glitch tick clock (280ms)
  private glitchSeed = 1.0;
  private lastGlitchTime = 0;
  private readonly glitchIntervalMs = 280;

  // Performance: dirty-flag uniform uploads
  private uniformsDirty = true;
  private programBound = false;

  public get isDirty(): boolean {
    return this.uniformsDirty || !this.programBound;
  }

  // Performance: cached source & container dimensions to avoid per-frame recalculation
  private cachedSrcWidth = 0;
  private cachedSrcHeight = 0;
  private cachedContainerWidth = 0;
  private cachedContainerHeight = 0;
  private cachedDpr = 0;
  private cachedOutWidth = 0;
  private cachedOutHeight = 0;
  private cachedScaleX = 1.0;
  private cachedScaleY = 1.0;
  private cachedOffsetX = 0.0;
  private cachedOffsetY = 0.0;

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

  private createProgramFromShaders(vertShader: WebGLShader, fragShader: WebGLShader): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram();
    if (!program) {
      throw new Error('Failed to create WebGL program.');
    }

    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    const success = gl.getProgramParameter(program, gl.LINK_STATUS);
    if (!success) {
      const info = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error(`Program link failed: ${info}`);
    }

    return program;
  }

  private initPipeline(): void {
    const gl = this.gl;

    // 1. Compile Shared Vertex Shader
    this.vertShader = this.compileShader(baseVertexShader, gl.VERTEX_SHADER);

    // 2. Compile Base Fragment Shader & Link Default Tone Program
    const baseFragShader = this.compileShader(baseFragmentShader, gl.FRAGMENT_SHADER);
    const baseProg = this.createProgramFromShaders(this.vertShader, baseFragShader);

    this.baseProgramInfo = {
      program: baseProg,
      fragShader: baseFragShader,
      uniformLocations: new Map(),
    };
    this.activeProgramInfo = this.baseProgramInfo;
    this.programCache.set('none', this.baseProgramInfo);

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

    const aPosLoc = gl.getAttribLocation(baseProg, 'a_position');
    const aTexLoc = gl.getAttribLocation(baseProg, 'a_texCoord');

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

    // 4. Video Source Texture (Texture Unit 0)
    this.videoTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  private getUniformLocation(
    info: ProgramInfo | null,
    name: string
  ): WebGLUniformLocation | null {
    if (!info || !this.gl) return null;
    if (info.uniformLocations.has(name)) {
      return info.uniformLocations.get(name) ?? null;
    }
    const loc = this.gl.getUniformLocation(info.program, name);
    info.uniformLocations.set(name, loc);
    return loc;
  }

  private compileAndLinkPhotoMode(_id: string, fragmentShaderSource: string): ProgramInfo {
    if (!this.vertShader) {
      throw new Error('Vertex shader not initialized');
    }
    const gl = this.gl;
    const fragShader = this.compileShader(fragmentShaderSource, gl.FRAGMENT_SHADER);
    const program = this.createProgramFromShaders(this.vertShader, fragShader);

    return {
      program,
      fragShader,
      uniformLocations: new Map(),
    };
  }

  /**
   * Sets the active Photo Mode, compiling and caching custom shader programs as needed.
   * If photoMode is 'none', falls back to the standard tone shader program.
   */
  public setPhotoMode(id: string): void {
    const mode: PhotoModeDefinition = getPhotoModeById(id);
    if (this.activePhotoModeId === mode.id) return;

    this.activePhotoModeId = mode.id;

    if (mode.id === 'none' || !mode.fragmentShader) {
      this.activeProgramInfo = this.baseProgramInfo;
    } else {
      let programInfo: ProgramInfo | null = this.programCache.get(mode.id) ?? null;
      if (!programInfo) {
        try {
          const compiled = this.compileAndLinkPhotoMode(mode.id, mode.fragmentShader);
          this.programCache.set(mode.id, compiled);
          programInfo = compiled;
        } catch (err) {
          console.warn(`[WebGL2Renderer] Failed to compile Photo Mode "${mode.id}", falling back to base shader:`, err);
          programInfo = this.baseProgramInfo;
        }
      }
      this.activeProgramInfo = programInfo;
    }

    this.programBound = false;
    this.uniformsDirty = true;
  }

  public getPhotoMode(): string {
    return this.activePhotoModeId;
  }

  public clearPhotoMode(): void {
    this.setPhotoMode('none');
  }

  public setPhotoModeControl(id: string, value: any): void {
    this.setPhotoModeParameters({ [id]: value } as Partial<PhotoModeParameters>);
  }

  /** Binds the analog film stage; profiles without `film` get every effect switched off. */
  private applyFilmUniforms(
    info: ProgramInfo,
    profile: DigicamProfile,
    custom?: Partial<DigicamSettings> | null
  ): void {
    const gl = this.gl;
    if (!gl) return;
    const film: FilmLook | undefined = profile.film;
    const set1 = (name: string, value: number) => {
      const loc = this.getUniformLocation(info, name);
      if (loc) gl.uniform1f(loc, value);
    };
    const set3 = (name: string, value: readonly [number, number, number]) => {
      const loc = this.getUniformLocation(info, name);
      if (loc) gl.uniform3f(loc, value[0], value[1], value[2]);
    };

    const bloomStrength =
      custom?.bloomStrength !== undefined
        ? custom.bloomStrength
        : film?.bloom ?? (profile.category === 'film' ? profile.bloom?.strength ?? 0 : 0);
    const filmStrength =
      custom?.filmStrength !== undefined
        ? custom.filmStrength
        : profile.defaultStrength ?? 1.0;

    set1('u_filmFade', film?.fade ?? 0);
    set1('u_filmHalation', film?.halation ?? 0);
    set1('u_filmHalationThreshold', film?.halationThreshold ?? profile.halation?.threshold ?? 0.72);
    set3('u_filmHalationColor', film?.halationColor ?? profile.halation?.color ?? [1.0, 0.32, 0.12]);
    set1('u_filmBloom', bloomStrength);
    set1('u_filmBloomThreshold', film?.bloomThreshold ?? profile.bloom?.threshold ?? 0.75);
    set1('u_filmStrength', filmStrength);
    set1('u_filmMonochrome', film?.monochrome || profile.monochrome ? 1.0 : 0.0);

    const tc = film?.toneCurve ?? profile.toneCurve;
    set1('u_filmToneBlackPoint', tc?.blackPoint ?? 0.0);
    set1('u_filmToneWhitePoint', tc?.whitePoint ?? 1.0);
    set1('u_filmToneGamma', tc?.gamma ?? 1.0);
    set1('u_filmToneShadows', tc?.shadows ?? 0.0);
    set1('u_filmToneMidtones', tc?.midtones ?? 0.0);
    set1('u_filmToneHighlights', tc?.highlights ?? 0.0);

    set1('u_filmLightLeak', film?.lightLeak ?? 0);
    set1('u_filmVignette', film?.vignette ?? 0);
    set3('u_filmLeakColor', film?.leakColor ?? [1, 0.4, 0.1]);
    set3('u_filmShadowTint', film?.shadowTint ?? [0, 0, 0]);
    set3('u_filmHighlightTint', film?.highlightTint ?? [0, 0, 0]);

    const origin = FILM_LEAK_ORIGINS[film?.leakCorner ?? 0];
    const originLoc = this.getUniformLocation(info, 'u_filmLeakOrigin');
    if (originLoc) gl.uniform2f(originLoc, origin[0], origin[1]);
  }

  public setDigicamProfile(
    id: string | null,
    settings?: Partial<DigicamSettings>,
    profileOverride?: DigicamProfile | null
  ): void {
    let changed = false;
    if (this.activeDigicamId !== id) {
      this.activeDigicamId = id;
      changed = true;
    }
    if (profileOverride !== undefined && this.activeDigicamOverride !== profileOverride) {
      this.activeDigicamOverride = profileOverride;
      changed = true;
    } else if (profileOverride === undefined && id !== this.activeDigicamOverride?.id) {
      this.activeDigicamOverride = null;
    }
    if (settings) {
      this.digicamSettings = { ...this.digicamSettings, ...settings };
      changed = true;
    }
    if (changed) {
      this.uniformsDirty = true;
    }
  }

  public setDigicamSettings(settings: Partial<DigicamSettings>): void {
    this.digicamSettings = { ...this.digicamSettings, ...settings };
    this.uniformsDirty = true;
  }

  public getDigicamProfile(): string | null {
    return this.activeDigicamId;
  }

  public setPhotoModeParameters(params: Partial<PhotoModeParameters>): void {
    this.photoModeParams = {
      ...this.photoModeParams,
      ...params,
    };
    this.uniformsDirty = true;
  }

  public getPhotoModeParameters(): PhotoModeParameters {
    return { ...this.photoModeParams };
  }

  public renderPhotoMode(source: RenderSource): void {
    this.render(source);
  }

  public capturePhotoMode(source: RenderSource, targetWidth: number, targetHeight: number): void {
    this.renderAtResolution(source, targetWidth, targetHeight);
  }

  private ensureIntermediateFbo(width: number, height: number): boolean {
    const gl = this.gl;
    if (
      !gl ||
      typeof gl.createFramebuffer !== 'function' ||
      typeof gl.bindFramebuffer !== 'function' ||
      typeof gl.framebufferTexture2D !== 'function'
    ) {
      return false;
    }

    if (
      !this.intermediateFbo ||
      !this.intermediateTexture ||
      this.intermediateAllocatedWidth !== width ||
      this.intermediateAllocatedHeight !== height
    ) {
      if (this.intermediateTexture) {
        gl.deleteTexture(this.intermediateTexture);
        this.intermediateTexture = null;
      }
      if (!this.intermediateFbo) {
        this.intermediateFbo = gl.createFramebuffer();
      }

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        width,
        height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.intermediateFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      const completeConst = gl.FRAMEBUFFER_COMPLETE ?? 36053;
      const status = gl.checkFramebufferStatus ? gl.checkFramebufferStatus(gl.FRAMEBUFFER) : completeConst;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);

      if (status !== completeConst && status !== undefined && status !== 0) {
        console.warn('[WebGL2Renderer] Intermediate framebuffer incomplete:', status);
        return false;
      }

      this.intermediateTexture = tex;
      this.intermediateAllocatedWidth = width;
      this.intermediateAllocatedHeight = height;
    }

    return true;
  }

  private ensurePingPongTextures(width: number, height: number): void {
    const gl = this.gl;
    if (
      !this.pingPongTextures[0] ||
      !this.pingPongTextures[1] ||
      this.pingPongAllocatedWidth !== width ||
      this.pingPongAllocatedHeight !== height
    ) {
      for (let i = 0; i < 2; i++) {
        if (this.pingPongTextures[i]) {
          gl.deleteTexture(this.pingPongTextures[i]);
        }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          width,
          height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null
        );
        this.pingPongTextures[i] = tex;
      }
      gl.bindTexture(gl.TEXTURE_2D, null);
      this.pingPongAllocatedWidth = width;
      this.pingPongAllocatedHeight = height;
      this.pingPongIndex = 0;
    }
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

  private uploadBaseUniforms(
    info: ProgramInfo,
    width: number,
    height: number,
    now: number,
    uvScale: [number, number] = [1.0, 1.0],
    uvOffset: [number, number] = [0.0, 0.0]
  ): void {
    const gl = this.gl;
    if (!info || !gl) return;

    const uTexelSizeLoc = this.getUniformLocation(info, 'u_texelSize');
    const uResolutionLoc = this.getUniformLocation(info, 'u_resolution');
    const uTimeLoc = this.getUniformLocation(info, 'u_time');
    const uGrainSeedLoc = this.getUniformLocation(info, 'u_grainSeed');
    const uNoiseSeedLoc = this.getUniformLocation(info, 'u_noiseSeed');
    const uUvScaleLoc = this.getUniformLocation(info, 'u_uvScale');
    const uUvOffsetLoc = this.getUniformLocation(info, 'u_uvOffset');

    if (uTexelSizeLoc) gl.uniform2f(uTexelSizeLoc, 1.0 / width, 1.0 / height);
    if (uResolutionLoc) gl.uniform2f(uResolutionLoc, width, height);
    if (uTimeLoc) gl.uniform1f(uTimeLoc, (now - this.startTime) / 1000.0);
    if (uGrainSeedLoc) gl.uniform1f(uGrainSeedLoc, this.grainSeed);
    if (uNoiseSeedLoc) gl.uniform1f(uNoiseSeedLoc, this.grainSeed + (this.photoModeParams.noiseSeed ?? 0));
    if (uUvScaleLoc) gl.uniform2f(uUvScaleLoc, uvScale[0], uvScale[1]);
    if (uUvOffsetLoc) gl.uniform2f(uUvOffsetLoc, uvOffset[0], uvOffset[1]);

    // Digicam Uniforms
    const uDigicamEnableLoc = this.getUniformLocation(info, 'u_digicamEnable');
    if (uDigicamEnableLoc) {
      if (this.activeDigicamId && this.activeDigicamId !== 'none') {
        const digicam =
          this.activeDigicamOverride && this.activeDigicamOverride.id === this.activeDigicamId
            ? this.activeDigicamOverride
            : getDigicamById(this.activeDigicamId);
        gl.uniform1f(uDigicamEnableLoc, 1.0);

        const custom = this.digicamSettings;
        const colorMult = custom?.color ?? 1.0;
        const saturation = digicam.saturation * colorMult;
        const contrast = digicam.contrast * (custom?.exposureResponse ?? 1.0);
        const sharpening = custom?.sharpness !== undefined ? custom.sharpness : digicam.sharpening;
        const noise = custom?.noise !== undefined ? custom.noise : digicam.noise;
        const flash = custom?.flashSimulation !== undefined ? custom.flashSimulation : digicam.flashProfile;
        const jpeg = custom?.jpegStrength !== undefined ? custom.jpegStrength : digicam.jpegStrength;
        const lensDist = custom?.lensDistortion !== undefined ? custom.lensDistortion : (digicam.lensDistortion ?? 0.0);
        const chromAberr = custom?.chromaticAberration !== undefined ? custom.chromaticAberration : (digicam.chromaticAberration ?? 0.0);

        // Transpose row-major 3x3 matrix from profile catalog into column-major order for GLSL mat3
        const m = digicam.colorMatrix;
        const colMajorMatrix = new Float32Array([
          m[0], m[3], m[6],
          m[1], m[4], m[7],
          m[2], m[5], m[8],
        ]);
        const uDigicamColorMatrixLoc = this.getUniformLocation(info, 'u_digicamColorMatrix');
        if (uDigicamColorMatrixLoc) gl.uniformMatrix3fv(uDigicamColorMatrixLoc, false, colMajorMatrix);

        const uDigicamWhiteBalanceLoc = this.getUniformLocation(info, 'u_digicamWhiteBalance');
        if (uDigicamWhiteBalanceLoc) gl.uniform3f(uDigicamWhiteBalanceLoc, digicam.whiteBalance[0], digicam.whiteBalance[1], digicam.whiteBalance[2]);

        const uDigicamContrastLoc = this.getUniformLocation(info, 'u_digicamContrast');
        if (uDigicamContrastLoc) gl.uniform1f(uDigicamContrastLoc, contrast);

        const uDigicamSaturationLoc = this.getUniformLocation(info, 'u_digicamSaturation');
        if (uDigicamSaturationLoc) gl.uniform1f(uDigicamSaturationLoc, saturation);

        const uDigicamHighlightClipLoc = this.getUniformLocation(info, 'u_digicamHighlightClip');
        if (uDigicamHighlightClipLoc) gl.uniform1f(uDigicamHighlightClipLoc, digicam.highlightResponse);

        const uDigicamShadowClipLoc = this.getUniformLocation(info, 'u_digicamShadowClip');
        if (uDigicamShadowClipLoc) gl.uniform1f(uDigicamShadowClipLoc, digicam.shadowResponse);

        const uDigicamSharpeningLoc = this.getUniformLocation(info, 'u_digicamSharpening');
        if (uDigicamSharpeningLoc) gl.uniform1f(uDigicamSharpeningLoc, sharpening);

        const uDigicamNoiseLoc = this.getUniformLocation(info, 'u_digicamNoise');
        if (uDigicamNoiseLoc) gl.uniform1f(uDigicamNoiseLoc, noise);

        const uDigicamJpegStrengthLoc = this.getUniformLocation(info, 'u_digicamJpegStrength');
        if (uDigicamJpegStrengthLoc) gl.uniform1f(uDigicamJpegStrengthLoc, jpeg);

        const uDigicamFlashLoc = this.getUniformLocation(info, 'u_digicamFlash');
        if (uDigicamFlashLoc) gl.uniform1f(uDigicamFlashLoc, flash);

        const uDigicamLensDistortionLoc = this.getUniformLocation(info, 'u_digicamLensDistortion');
        if (uDigicamLensDistortionLoc) gl.uniform1f(uDigicamLensDistortionLoc, lensDist);

        const uDigicamChromaticAberrationLoc = this.getUniformLocation(info, 'u_digicamChromaticAberration');
        if (uDigicamChromaticAberrationLoc) gl.uniform1f(uDigicamChromaticAberrationLoc, chromAberr);

        this.applyFilmUniforms(info, digicam, custom);
      } else {
        gl.uniform1f(uDigicamEnableLoc, 0.0);
      }
    }

    // Tone & Look & Palette Uniforms
    const p = this.currentToneParams;
    const uIntensityLoc = this.getUniformLocation(info, 'u_intensity');
    const uExposureLoc = this.getUniformLocation(info, 'u_exposure');
    const uBlackPointLoc = this.getUniformLocation(info, 'u_blackPoint');
    const uWhitePointLoc = this.getUniformLocation(info, 'u_whitePoint');
    const uGammaLoc = this.getUniformLocation(info, 'u_gamma');
    const uContrastLoc = this.getUniformLocation(info, 'u_contrast');
    const uShadowsLoc = this.getUniformLocation(info, 'u_shadows');
    const uHighlightsLoc = this.getUniformLocation(info, 'u_highlights');
    const uBlacksTrimLoc = this.getUniformLocation(info, 'u_blacksTrim');
    const uWhitesTrimLoc = this.getUniformLocation(info, 'u_whitesTrim');
    const uVignetteStrengthLoc = this.getUniformLocation(info, 'u_vignetteStrength');
    const uGrainAmountLoc = this.getUniformLocation(info, 'u_grainAmount');
    const uGrainSizeLoc = this.getUniformLocation(info, 'u_grainSize');
    const uSharpnessLoc = this.getUniformLocation(info, 'u_sharpness');
    const uMonochromeLoc = this.getUniformLocation(info, 'u_monochrome');
    const uDitherModeLoc = this.getUniformLocation(info, 'u_ditherMode');

    if (uIntensityLoc) gl.uniform1f(uIntensityLoc, p.intensity);
    if (uExposureLoc) gl.uniform1f(uExposureLoc, p.exposure);
    if (uBlackPointLoc) gl.uniform1f(uBlackPointLoc, p.blackPoint);
    if (uWhitePointLoc) gl.uniform1f(uWhitePointLoc, p.whitePoint);
    if (uGammaLoc) gl.uniform1f(uGammaLoc, p.gamma);
    if (uContrastLoc) gl.uniform1f(uContrastLoc, p.contrast);
    if (uShadowsLoc) gl.uniform1f(uShadowsLoc, p.shadows);
    if (uHighlightsLoc) gl.uniform1f(uHighlightsLoc, p.highlights);
    if (uBlacksTrimLoc) gl.uniform1f(uBlacksTrimLoc, p.blacksTrim);
    if (uWhitesTrimLoc) gl.uniform1f(uWhitesTrimLoc, p.whitesTrim);
    if (uVignetteStrengthLoc) gl.uniform1f(uVignetteStrengthLoc, p.vignetteStrength);
    if (uGrainAmountLoc) gl.uniform1f(uGrainAmountLoc, p.grainAmount);
    if (uGrainSizeLoc) gl.uniform1f(uGrainSizeLoc, p.grainSize);
    if (uSharpnessLoc) gl.uniform1f(uSharpnessLoc, p.sharpness);
    if (uMonochromeLoc) gl.uniform1f(uMonochromeLoc, p.monochrome);
    if (uDitherModeLoc) gl.uniform1f(uDitherModeLoc, p.ditherMode);

    const uShadowColorLoc = this.getUniformLocation(info, 'u_shadowColor');
    const uMidtoneColorLoc = this.getUniformLocation(info, 'u_midtoneColor');
    const uHighlightColorLoc = this.getUniformLocation(info, 'u_highlightColor');
    const uTintIntensityLoc = this.getUniformLocation(info, 'u_tintIntensity');

    if (uShadowColorLoc) gl.uniform3f(uShadowColorLoc, p.shadowColor[0], p.shadowColor[1], p.shadowColor[2]);
    if (uMidtoneColorLoc) gl.uniform3f(uMidtoneColorLoc, p.midtoneColor[0], p.midtoneColor[1], p.midtoneColor[2]);
    if (uHighlightColorLoc) gl.uniform3f(uHighlightColorLoc, p.highlightColor[0], p.highlightColor[1], p.highlightColor[2]);
    if (uTintIntensityLoc) gl.uniform1f(uTintIntensityLoc, p.tintIntensity);

    const uShadowTintColorLoc = this.getUniformLocation(info, 'u_shadowTintColor');
    const uMidtoneTintColorLoc = this.getUniformLocation(info, 'u_midtoneTintColor');
    const uHighlightTintColorLoc = this.getUniformLocation(info, 'u_highlightTintColor');
    const uPaletteStrengthLoc = this.getUniformLocation(info, 'u_paletteStrength');

    if (uShadowTintColorLoc) gl.uniform3f(uShadowTintColorLoc, p.shadowTintColor[0], p.shadowTintColor[1], p.shadowTintColor[2]);
    if (uMidtoneTintColorLoc) gl.uniform3f(uMidtoneTintColorLoc, p.midtoneTintColor[0], p.midtoneTintColor[1], p.midtoneTintColor[2]);
    if (uHighlightTintColorLoc) gl.uniform3f(uHighlightTintColorLoc, p.highlightTintColor[0], p.highlightTintColor[1], p.highlightTintColor[2]);
    if (uPaletteStrengthLoc) gl.uniform1f(uPaletteStrengthLoc, p.paletteStrength);

    // Color Treatment Uniforms
    const uColorTreatmentTypeLoc = this.getUniformLocation(info, 'u_colorTreatmentType');
    const uMonoColorLoc = this.getUniformLocation(info, 'u_monoColor');
    const uMonoHasTintLoc = this.getUniformLocation(info, 'u_monoHasTint');
    const uMonoStrengthLoc = this.getUniformLocation(info, 'u_monoStrength');
    const uMonoContrastLoc = this.getUniformLocation(info, 'u_monoContrast');
    const uMonoBlackPointLoc = this.getUniformLocation(info, 'u_monoBlackPoint');
    const uMonoWhitePointLoc = this.getUniformLocation(info, 'u_monoWhitePoint');

    const uDuoShadowColorLoc = this.getUniformLocation(info, 'u_duoShadowColor');
    const uDuoHighlightColorLoc = this.getUniformLocation(info, 'u_duoHighlightColor');
    const uDuoStrengthLoc = this.getUniformLocation(info, 'u_duoStrength');
    const uDuoMidpointLoc = this.getUniformLocation(info, 'u_duoMidpoint');
    const uDuoContrastLoc = this.getUniformLocation(info, 'u_duoContrast');
    const uDuoBlackPointLoc = this.getUniformLocation(info, 'u_duoBlackPoint');
    const uDuoWhitePointLoc = this.getUniformLocation(info, 'u_duoWhitePoint');

    if (uColorTreatmentTypeLoc) gl.uniform1f(uColorTreatmentTypeLoc, p.colorTreatmentType ?? 0.0);
    if (uMonoColorLoc) {
      const mc = p.monoColor ?? [0.0, 0.0, 0.0];
      gl.uniform3f(uMonoColorLoc, mc[0], mc[1], mc[2]);
    }
    if (uMonoHasTintLoc) gl.uniform1f(uMonoHasTintLoc, p.monoHasTint ?? 0.0);
    if (uMonoStrengthLoc) gl.uniform1f(uMonoStrengthLoc, p.monoStrength ?? 1.0);
    if (uMonoContrastLoc) gl.uniform1f(uMonoContrastLoc, p.monoContrast ?? 1.0);
    if (uMonoBlackPointLoc) gl.uniform1f(uMonoBlackPointLoc, p.monoBlackPoint ?? 0.0);
    if (uMonoWhitePointLoc) gl.uniform1f(uMonoWhitePointLoc, p.monoWhitePoint ?? 1.0);

    if (uDuoShadowColorLoc) {
      const dsc = p.duoShadowColor ?? [0.1, 0.09, 0.16];
      gl.uniform3f(uDuoShadowColorLoc, dsc[0], dsc[1], dsc[2]);
    }
    if (uDuoHighlightColorLoc) {
      const dhc = p.duoHighlightColor ?? [0.96, 0.91, 0.82];
      gl.uniform3f(uDuoHighlightColorLoc, dhc[0], dhc[1], dhc[2]);
    }
    if (uDuoStrengthLoc) gl.uniform1f(uDuoStrengthLoc, p.duoStrength ?? 1.0);
    if (uDuoMidpointLoc) gl.uniform1f(uDuoMidpointLoc, p.duoMidpoint ?? 0.5);
    if (uDuoContrastLoc) gl.uniform1f(uDuoContrastLoc, p.duoContrast ?? 1.0);
    if (uDuoBlackPointLoc) gl.uniform1f(uDuoBlackPointLoc, p.duoBlackPoint ?? 0.0);
    if (uDuoWhitePointLoc) gl.uniform1f(uDuoWhitePointLoc, p.duoWhitePoint ?? 1.0);
  }

  private uploadPhotoModeUniforms(
    info: ProgramInfo,
    width: number,
    height: number,
    now: number,
    uvScale: [number, number] = [1.0, 1.0],
    uvOffset: [number, number] = [0.0, 0.0]
  ): void {
    const gl = this.gl;
    if (!info || !gl) return;

    const uTexelSizeLoc = this.getUniformLocation(info, 'u_texelSize');
    const uResolutionLoc = this.getUniformLocation(info, 'u_resolution');
    const uTimeLoc = this.getUniformLocation(info, 'u_time');
    const uGrainSeedLoc = this.getUniformLocation(info, 'u_grainSeed');
    const uNoiseSeedLoc = this.getUniformLocation(info, 'u_noiseSeed');
    const uUvScaleLoc = this.getUniformLocation(info, 'u_uvScale');
    const uUvOffsetLoc = this.getUniformLocation(info, 'u_uvOffset');
    const uIntensityLoc = this.getUniformLocation(info, 'u_intensity');

    if (uTexelSizeLoc) gl.uniform2f(uTexelSizeLoc, 1.0 / width, 1.0 / height);
    if (uResolutionLoc) gl.uniform2f(uResolutionLoc, width, height);
    if (uTimeLoc) gl.uniform1f(uTimeLoc, (now - this.startTime) / 1000.0);
    if (uGrainSeedLoc) gl.uniform1f(uGrainSeedLoc, this.grainSeed);
    if (uNoiseSeedLoc) gl.uniform1f(uNoiseSeedLoc, this.grainSeed + (this.photoModeParams.noiseSeed ?? 0));
    if (uUvScaleLoc) gl.uniform2f(uUvScaleLoc, uvScale[0], uvScale[1]);
    if (uUvOffsetLoc) gl.uniform2f(uUvOffsetLoc, uvOffset[0], uvOffset[1]);
    if (uIntensityLoc) gl.uniform1f(uIntensityLoc, this.currentToneParams.intensity);

    // CRT specific uniforms
    const uCrtIntensityLoc = this.getUniformLocation(info, 'u_crtIntensity');
    const uCrtBarrelDistortionLoc = this.getUniformLocation(info, 'u_crtBarrelDistortion');
    const uCrtScanlineStrengthLoc = this.getUniformLocation(info, 'u_crtScanlineStrength');
    const uCrtScanlineDensityLoc = this.getUniformLocation(info, 'u_crtScanlineDensity');
    const uCrtAberrationLoc = this.getUniformLocation(info, 'u_crtAberration');
    const uCrtBloomLoc = this.getUniformLocation(info, 'u_crtBloom');
    const uCrtJitterLoc = this.getUniformLocation(info, 'u_crtJitter');
    const uPhosphorColorLoc = this.getUniformLocation(info, 'u_phosphorColor');
    const uIsMonochromePhosphorLoc = this.getUniformLocation(info, 'u_isMonochromePhosphor');
    const uScanlineDensityLoc = this.getUniformLocation(info, 'u_scanlineDensity');
    const uEnableBloomLoc = this.getUniformLocation(info, 'u_enableBloom');
    const uEnableAberrationLoc = this.getUniformLocation(info, 'u_enableAberration');

    if (uCrtIntensityLoc) gl.uniform1f(uCrtIntensityLoc, this.photoModeParams.crtIntensity ?? 1.0);
    if (uCrtBarrelDistortionLoc) gl.uniform1f(uCrtBarrelDistortionLoc, this.photoModeParams.crtBarrelDistortion ?? 0.08);
    if (uCrtScanlineStrengthLoc) gl.uniform1f(uCrtScanlineStrengthLoc, this.photoModeParams.crtScanlineStrength ?? 0.40);
    if (uCrtScanlineDensityLoc) gl.uniform1f(uCrtScanlineDensityLoc, this.photoModeParams.crtScanlineDensity ?? (this.photoModeParams.scanlineDensity ?? 1.0));
    if (uCrtAberrationLoc) gl.uniform1f(uCrtAberrationLoc, this.photoModeParams.crtAberration ?? (this.photoModeParams.enableAberration === false ? 0.0 : 0.005));
    if (uCrtBloomLoc) gl.uniform1f(uCrtBloomLoc, this.photoModeParams.crtBloom ?? (this.photoModeParams.enableBloom === false ? 0.0 : 0.30));
    if (uCrtJitterLoc) gl.uniform1f(uCrtJitterLoc, this.photoModeParams.crtJitter ?? 0.01);

    if (uPhosphorColorLoc) {
      const col = this.photoModeParams.phosphorColor ?? [0.96, 0.98, 1.0];
      gl.uniform3f(uPhosphorColorLoc, col[0], col[1], col[2]);
    }
    if (uIsMonochromePhosphorLoc) {
      gl.uniform1f(uIsMonochromePhosphorLoc, this.photoModeParams.isMonochromePhosphor !== false ? 1.0 : 0.0);
    }
    if (uScanlineDensityLoc) {
      gl.uniform1f(uScanlineDensityLoc, this.photoModeParams.scanlineDensity ?? (this.photoModeParams.crtScanlineDensity ?? 1.0));
    }
    if (uEnableBloomLoc) {
      gl.uniform1f(uEnableBloomLoc, this.photoModeParams.enableBloom !== false ? 1.0 : 0.0);
    }
    if (uEnableAberrationLoc) {
      gl.uniform1f(uEnableAberrationLoc, this.photoModeParams.enableAberration !== false ? 1.0 : 0.0);
    }

    // 1-BIT uniforms
    const uOneBitIntensityLoc = this.getUniformLocation(info, 'u_oneBitIntensity');
    const uOneBitThresholdLoc = this.getUniformLocation(info, 'u_oneBitThreshold');
    const uOneBitContrastLoc = this.getUniformLocation(info, 'u_oneBitContrast');
    const uOneBitDitherSizeLoc = this.getUniformLocation(info, 'u_oneBitDitherSize');
    const uOneBitMatrixTypeLoc = this.getUniformLocation(info, 'u_oneBitMatrixType');
    const uOneBitInkColorLoc = this.getUniformLocation(info, 'u_oneBitInkColor');
    const uOneBitPaperColorLoc = this.getUniformLocation(info, 'u_oneBitPaperColor');

    if (uOneBitIntensityLoc) gl.uniform1f(uOneBitIntensityLoc, this.photoModeParams.oneBitIntensity ?? 1.0);
    if (uOneBitThresholdLoc) gl.uniform1f(uOneBitThresholdLoc, this.photoModeParams.oneBitThreshold ?? 0.50);
    if (uOneBitContrastLoc) gl.uniform1f(uOneBitContrastLoc, this.photoModeParams.oneBitContrast ?? 1.20);
    if (uOneBitDitherSizeLoc) gl.uniform1f(uOneBitDitherSizeLoc, this.photoModeParams.oneBitDitherSize ?? 2.0);
    if (uOneBitMatrixTypeLoc) gl.uniform1f(uOneBitMatrixTypeLoc, this.photoModeParams.oneBitMatrixType ?? 2.0);
    if (uOneBitInkColorLoc) {
      const ink = this.photoModeParams.oneBitInkColor ?? [0.04, 0.04, 0.04];
      gl.uniform3f(uOneBitInkColorLoc, ink[0], ink[1], ink[2]);
    }
    if (uOneBitPaperColorLoc) {
      const paper = this.photoModeParams.oneBitPaperColor ?? [0.96, 0.96, 0.94];
      gl.uniform3f(uOneBitPaperColorLoc, paper[0], paper[1], paper[2]);
    }

    // Depth Map uniforms
    const uDepthRampColorsLoc =
      this.getUniformLocation(info, 'u_depthRampColors[0]') ??
      this.getUniformLocation(info, 'u_depthRampColors');
    if (uDepthRampColorsLoc) {
      const defaultFloats = [
        0.18, 0.08, 0.45,
        0.12, 0.45, 0.95,
        0.15, 0.85, 0.35,
        0.98, 0.82, 0.12,
        0.95, 0.15, 0.10,
      ];
      const rampData =
        this.photoModeParams.depthRampColors && this.photoModeParams.depthRampColors.length === 15
          ? this.photoModeParams.depthRampColors
          : defaultFloats;
      gl.uniform3fv(uDepthRampColorsLoc, new Float32Array(rampData));
    }

    // Datamosh Photo Mode uniforms
    const uGlitchIntensityLoc = this.getUniformLocation(info, 'u_glitchIntensity');
    const uGlitchSeedLoc = this.getUniformLocation(info, 'u_glitchSeed');

    if (uGlitchIntensityLoc) {
      gl.uniform1f(uGlitchIntensityLoc, this.photoModeParams.datamoshIntensity ?? 0.50);
    }
    if (uGlitchSeedLoc) {
      gl.uniform1f(uGlitchSeedLoc, this.photoModeParams.glitchSeed ?? this.glitchSeed);
    }

    // Night Vision Photo Mode uniforms
    const uNvColorLoc = this.getUniformLocation(info, 'u_nvColor');
    const uNvGainLoc = this.getUniformLocation(info, 'u_nvGain');
    const uNvNoiseLoc = this.getUniformLocation(info, 'u_nvNoise');
    const uNvBloomLoc = this.getUniformLocation(info, 'u_nvBloom');
    const uNvGoggleMaskLoc = this.getUniformLocation(info, 'u_nvGoggleMask');
    const uNvHexGridLoc = this.getUniformLocation(info, 'u_nvHexGrid');

    if (uNvColorLoc) {
      const col =
        this.photoModeParams.nvColor ??
        this.photoModeParams.phosphorColor ?? [0.45, 1.0, 0.28];
      gl.uniform3f(uNvColorLoc, col[0], col[1], col[2]);
    }
    if (uNvGainLoc) {
      gl.uniform1f(uNvGainLoc, this.photoModeParams.nvGain ?? 0.75);
    }
    if (uNvNoiseLoc) {
      gl.uniform1f(uNvNoiseLoc, this.photoModeParams.nvNoise ?? 0.18);
    }
    if (uNvBloomLoc) {
      gl.uniform1f(
        uNvBloomLoc,
        this.photoModeParams.nvBloom !== undefined ? this.photoModeParams.nvBloom : 1.0
      );
    }
    if (uNvGoggleMaskLoc) {
      gl.uniform1f(
        uNvGoggleMaskLoc,
        this.photoModeParams.nvGoggleMask !== undefined
          ? this.photoModeParams.nvGoggleMask
          : 1.0
      );
    }
    if (uNvHexGridLoc) {
      gl.uniform1f(
        uNvHexGridLoc,
        this.photoModeParams.nvHexGrid !== undefined
          ? this.photoModeParams.nvHexGrid
          : 1.0
      );
    }
  }

  /**
   * Zooms into the center of the camera frame for both the live preview and captures. Used when the
   * camera has no zoom control of its own; effects such as vignettes stay anchored to the frame.
   */
  public setDigitalZoom(zoom: number): void {
    this.digitalZoom = Number.isFinite(zoom) && zoom >= 1 ? zoom : 1;
  }

  public getDigitalZoom(): number {
    return this.digitalZoom;
  }

  public render(source: RenderSource, containerWidth?: number, containerHeight?: number): void {
    if (this.isDestroyed || !this.activeProgramInfo || !this.gl) return;

    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const gl = this.gl;
    const now = performance.now();

    // 1. Interpolate uniforms over transition period
    if (this.isTransitioning) {
      const elapsed = now - this.transitionStartTime;
      const rawProgress = Math.min(Math.max(elapsed / this.transitionDurationMs, 0.0), 1.0);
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
        ditherMode: t < 0.5 ? s.ditherMode : target.ditherMode,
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

      this.uniformsDirty = true;

      if (rawProgress >= 1.0) {
        this.isTransitioning = false;
        this.currentToneParams = { ...this.targetToneParams };
      }
    }

    // 2. Update grain seed at ~14 Hz and datamosh glitch seed at ~3.5 Hz
    if (now - this.lastGrainTime >= this.grainIntervalMs) {
      this.lastGrainTime = now;
      this.grainSeed = (this.grainSeed + 0.173 + Math.random() * 0.5) % 100.0;
      this.uniformsDirty = true;
    }

    if (now - this.lastGlitchTime >= this.glitchIntervalMs) {
      this.lastGlitchTime = now;
      this.glitchSeed = (this.glitchSeed + 0.381 + Math.random() * 0.5) % 100.0;
      this.uniformsDirty = true;
    }

    // 3. Determine viewport CSS dimensions and calculate High-DPI physical render buffer
    const currentDpr = getClampedDevicePixelRatio();
    const cssW =
      typeof containerWidth === 'number' && containerWidth > 0
        ? containerWidth
        : this.canvas.clientWidth > 0
        ? this.canvas.clientWidth
        : (this.canvas.parentElement?.clientWidth || 0);
    const cssH =
      typeof containerHeight === 'number' && containerHeight > 0
        ? containerHeight
        : this.canvas.clientHeight > 0
        ? this.canvas.clientHeight
        : (this.canvas.parentElement?.clientHeight || 0);

    let width: number;
    let height: number;
    let dimensionsChanged = false;

    if (
      srcWidth !== this.cachedSrcWidth ||
      srcHeight !== this.cachedSrcHeight ||
      cssW !== this.cachedContainerWidth ||
      cssH !== this.cachedContainerHeight ||
      currentDpr !== this.cachedDpr
    ) {
      if (cssW > 0 && cssH > 0) {
        const scaled = calculatePreviewDimensions(cssW, cssH, currentDpr, this.maxEdge);
        width = scaled.physicalWidth;
        height = scaled.physicalHeight;
      } else {
        const scaled = calculateScaledDimensions(srcWidth, srcHeight, currentDpr, this.maxEdge);
        width = scaled.physicalWidth;
        height = scaled.physicalHeight;
      }

      const cover = computeCropCoverScale(srcWidth, srcHeight, width, height);
      this.cachedScaleX = cover.scaleX;
      this.cachedScaleY = cover.scaleY;
      this.cachedOffsetX = cover.offsetX;
      this.cachedOffsetY = cover.offsetY;

      this.cachedSrcWidth = srcWidth;
      this.cachedSrcHeight = srcHeight;
      this.cachedContainerWidth = cssW;
      this.cachedContainerHeight = cssH;
      this.cachedDpr = currentDpr;
      this.cachedOutWidth = width;
      this.cachedOutHeight = height;
      dimensionsChanged = true;
      this.uniformsDirty = true;
    } else {
      width = this.cachedOutWidth;
      height = this.cachedOutHeight;
    }

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.uniformsDirty = true;
    }

    gl.viewport(0, 0, width, height);

    // 4. Determine Multi-Pass Execution vs Single Pass
    const currentMode = getPhotoModeById(this.activePhotoModeId);
    const requiresPrev = currentMode.requiresPreviousFrame === true;
    const isMultiPass =
      this.activePhotoModeId !== 'none' &&
      this.activeProgramInfo !== null &&
      this.activeProgramInfo !== this.baseProgramInfo &&
      Boolean(currentMode.fragmentShader);

    const fboReady = isMultiPass ? this.ensureIntermediateFbo(width, height) : false;

    // --- PASS 1: Base Pass (Camera Input -> Digicam Simulation -> LOOK -> PALETTE -> TONE) ---
    const pass1Fbo = fboReady ? this.intermediateFbo : null;
    if (typeof gl.bindFramebuffer === 'function') {
      gl.bindFramebuffer(gl.FRAMEBUFFER, pass1Fbo);
    }
    gl.viewport(0, 0, width, height);

    const pass1Program = (fboReady || !isMultiPass) ? this.baseProgramInfo! : this.activeProgramInfo!;
    gl.useProgram(pass1Program.program);

    const pass1UvScale: [number, number] = [
      this.cachedScaleX / this.digitalZoom,
      this.cachedScaleY / this.digitalZoom,
    ];
    const pass1UvOffset: [number, number] = [this.cachedOffsetX, this.cachedOffsetY];

    if (fboReady || !isMultiPass) {
      this.uploadBaseUniforms(
        pass1Program,
        width,
        height,
        now,
        pass1UvScale,
        pass1UvOffset
      );
    } else {
      this.uploadPhotoModeUniforms(pass1Program, width, height, now, pass1UvScale, pass1UvOffset);
    }

    // Upload source frame to videoTexture (Texture Unit 0)
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);

    if (srcWidth === this.lastTexWidth && srcHeight === this.lastTexHeight && !dimensionsChanged) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      this.lastTexWidth = srcWidth;
      this.lastTexHeight = srcHeight;
    }

    const uVideoLoc = this.getUniformLocation(pass1Program, 'u_videoTexture');
    if (uVideoLoc) gl.uniform1i(uVideoLoc, 0);

    // Draw full-screen textured quad for Pass 1
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // --- PASS 2: Photo Mode Pass (Pass 1 Output -> PHOTO MODE -> Canvas/Screen) ---
    if (fboReady && this.activeProgramInfo && this.activeProgramInfo !== this.baseProgramInfo) {
      if (typeof gl.bindFramebuffer === 'function') {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, width, height);

      gl.useProgram(this.activeProgramInfo.program);
      // FBO textures and copyTexSubImage2D store image top at v=1.0; negate Y on the inverted quad to draw upright.
      this.uploadPhotoModeUniforms(this.activeProgramInfo, width, height, now, [1.0, -1.0], [0.0, 0.0]);

      if (requiresPrev) {
        this.ensurePingPongTextures(width, height);
        const prevTex = this.pingPongTextures[1 - this.pingPongIndex];
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, prevTex);
        const uPrevLoc = this.getUniformLocation(this.activeProgramInfo, 'u_previousFrameTexture');
        if (uPrevLoc) gl.uniform1i(uPrevLoc, 1);
      }

      // Bind intermediate FBO texture as input videoTexture (Texture Unit 0)
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.intermediateTexture);
      const uPass2VideoLoc = this.getUniformLocation(this.activeProgramInfo, 'u_videoTexture');
      if (uPass2VideoLoc) gl.uniform1i(uPass2VideoLoc, 0);

      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);

      // Copy rendered output to ping-pong write texture for subsequent frame feedback
      if (requiresPrev) {
        const writeTex = this.pingPongTextures[this.pingPongIndex];
        gl.bindTexture(gl.TEXTURE_2D, writeTex);
        if (typeof gl.copyTexSubImage2D === 'function') {
          gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        this.pingPongIndex = 1 - this.pingPongIndex;
      }
    }
  }

  /**
   * Renders a single frame at a specific canvas resolution, bypassing the maxEdge cap.
   * Used by the capture and editing pipelines for full-resolution output.
   */
  public renderAtResolution(source: RenderSource, targetWidth: number, targetHeight: number): void {
    if (this.isDestroyed || !this.activeProgramInfo || !this.gl) return;
    const { ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const gl = this.gl;
    const now = performance.now();

    if (this.isTransitioning) {
      this.currentToneParams = { ...this.targetToneParams };
      this.isTransitioning = false;
    }

    if (now - this.lastGrainTime >= this.grainIntervalMs) {
      this.lastGrainTime = now;
      this.grainSeed = (this.grainSeed + 0.173 + Math.random() * 0.5) % 100.0;
    }

    if (now - this.lastGlitchTime >= this.glitchIntervalMs) {
      this.lastGlitchTime = now;
      this.glitchSeed = (this.glitchSeed + 0.381 + Math.random() * 0.5) % 100.0;
    }

    const width = targetWidth;
    const height = targetHeight;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const currentMode = getPhotoModeById(this.activePhotoModeId);
    const requiresPrev = currentMode.requiresPreviousFrame === true;
    const isMultiPass =
      this.activePhotoModeId !== 'none' &&
      this.activeProgramInfo !== null &&
      this.activeProgramInfo !== this.baseProgramInfo &&
      Boolean(currentMode.fragmentShader);

    const fboReady = isMultiPass ? this.ensureIntermediateFbo(width, height) : false;

    // --- PASS 1: Base Pass at Target Resolution ---
    const pass1Fbo = fboReady ? this.intermediateFbo : null;
    if (typeof gl.bindFramebuffer === 'function') {
      gl.bindFramebuffer(gl.FRAMEBUFFER, pass1Fbo);
    }
    gl.viewport(0, 0, width, height);

    const pass1Program = (fboReady || !isMultiPass) ? this.baseProgramInfo! : this.activeProgramInfo!;
    gl.useProgram(pass1Program.program);

    const pass1UvScale: [number, number] = [1.0 / this.digitalZoom, 1.0 / this.digitalZoom];
    const pass1UvOffset: [number, number] = [0.0, 0.0];

    if (fboReady || !isMultiPass) {
      this.uploadBaseUniforms(
        pass1Program,
        width,
        height,
        now,
        pass1UvScale,
        pass1UvOffset
      );
    } else {
      this.uploadPhotoModeUniforms(pass1Program, width, height, now, pass1UvScale, pass1UvOffset);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    const uVideoLoc = this.getUniformLocation(pass1Program, 'u_videoTexture');
    if (uVideoLoc) gl.uniform1i(uVideoLoc, 0);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // --- PASS 2: Photo Mode Pass at Target Resolution ---
    if (fboReady && this.activeProgramInfo && this.activeProgramInfo !== this.baseProgramInfo) {
      if (typeof gl.bindFramebuffer === 'function') {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, width, height);

      gl.useProgram(this.activeProgramInfo.program);
      // FBO textures and copyTexSubImage2D store image top at v=1.0; negate Y on the inverted quad to draw upright.
      this.uploadPhotoModeUniforms(this.activeProgramInfo, width, height, now, [1.0, -1.0], [0.0, 0.0]);

      if (requiresPrev) {
        this.ensurePingPongTextures(width, height);
        const prevTex = this.pingPongTextures[1 - this.pingPongIndex];
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, prevTex);
        const uPrevLoc = this.getUniformLocation(this.activeProgramInfo, 'u_previousFrameTexture');
        if (uPrevLoc) gl.uniform1i(uPrevLoc, 1);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.intermediateTexture);
      const uPass2VideoLoc = this.getUniformLocation(this.activeProgramInfo, 'u_videoTexture');
      if (uPass2VideoLoc) gl.uniform1i(uPass2VideoLoc, 0);

      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);

      if (requiresPrev) {
        const writeTex = this.pingPongTextures[this.pingPongIndex];
        gl.bindTexture(gl.TEXTURE_2D, writeTex);
        if (typeof gl.copyTexSubImage2D === 'function') {
          gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
        this.pingPongIndex = 1 - this.pingPongIndex;
      }
    }
  }

  public invalidateDimensions(): void {
    this.cachedContainerWidth = 0;
    this.cachedContainerHeight = 0;
    this.cachedSrcWidth = 0;
    this.cachedSrcHeight = 0;
    this.cachedDpr = 0;
    this.cachedOutWidth = 0;
    this.cachedOutHeight = 0;
    this.cachedScaleX = 1.0;
    this.cachedScaleY = 1.0;
    this.cachedOffsetX = 0.0;
    this.cachedOffsetY = 0.0;
    this.uniformsDirty = true;
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.programBound = false;

    const gl = this.gl;
    if (gl) {
      if (this.intermediateFbo && typeof gl.deleteFramebuffer === 'function') {
        gl.deleteFramebuffer(this.intermediateFbo);
        this.intermediateFbo = null;
      }
      if (this.intermediateTexture) {
        gl.deleteTexture(this.intermediateTexture);
        this.intermediateTexture = null;
      }
      if (this.videoTexture) {
        gl.deleteTexture(this.videoTexture);
        this.videoTexture = null;
      }
      for (let i = 0; i < 2; i++) {
        if (this.pingPongTextures[i]) {
          gl.deleteTexture(this.pingPongTextures[i]);
          this.pingPongTextures[i] = null;
        }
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
      for (const [, info] of this.programCache) {
        if (info.fragShader) {
          gl.deleteShader(info.fragShader);
        }
        if (info.program) {
          gl.deleteProgram(info.program);
        }
      }
      this.programCache.clear();
      this.baseProgramInfo = null;
      this.activeProgramInfo = null;
    }
  }
}
