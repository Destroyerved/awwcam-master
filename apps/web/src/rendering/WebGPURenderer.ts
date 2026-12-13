import {
  calculatePreviewDimensions,
  calculateScaledDimensions,
  computeCropCoverScale,
  DEFAULT_MAX_EDGE,
  getClampedDevicePixelRatio,
} from './resolution';
import {
  getRenderSourceDimensions,
  NONE_PRESET,
  RendererOptions,
  RenderSource,
  ToneParameters,
  WebGL2Renderer,
} from './WebGL2Renderer';
import { Canvas2DFallback } from './Canvas2DFallback';
import { getDigicamById } from '../digicams/registry';
import type { DigicamSettings } from '../stores/digicamStore';
import type { DigicamProfile } from '../digicams/types';

export interface WebGPUCapabilities {
  supported: boolean;
  adapterAvailable: boolean;
  adapterName?: string;
  preferredFormat?: string;
  reason?: string;
}

interface GPUAdapterLike {
  info?: { vendor?: string; architecture?: string; description?: string; device?: string };
  requestAdapterInfo?: () => Promise<{ vendor?: string; architecture?: string; description?: string; device?: string }>;
  requestDevice?: () => Promise<GPUDeviceLike>;
}

interface GPUDeviceLike {
  createShaderModule: (descriptor: { code: string }) => unknown;
  createBuffer: (descriptor: { size: number; usage: number }) => unknown;
  createTexture: (descriptor: {
    size: [number, number, number];
    format: string;
    usage: number;
  }) => { createView: () => unknown; destroy?: () => void };
  createSampler: (descriptor: Record<string, unknown>) => unknown;
  createBindGroupLayout: (descriptor: unknown) => unknown;
  createPipelineLayout: (descriptor: unknown) => unknown;
  createRenderPipeline: (descriptor: unknown) => unknown;
  createBindGroup: (descriptor: unknown) => unknown;
  createCommandEncoder: () => {
    beginRenderPass: (descriptor: unknown) => {
      setPipeline: (pipeline: unknown) => void;
      setBindGroup: (index: number, bindGroup: unknown) => void;
      draw: (vertexCount: number) => void;
      end: () => void;
    };
    finish: () => unknown;
  };
  queue: {
    writeBuffer: (buffer: unknown, offset: number, data: ArrayBufferView) => void;
    copyExternalImageToTexture?: (
      source: { source: unknown },
      destination: { texture: unknown },
      copySize: [number, number]
    ) => void;
    submit: (commandBuffers: unknown[]) => void;
  };
  destroy?: () => void;
}

interface GPUCanvasContextLike {
  configure: (config: { device: unknown; format: string; alphaMode?: string }) => void;
  getCurrentTexture: () => { createView: () => unknown };
}

/**
 * WGSL Vertex & Fragment Shader for the progressive WebGPU film engine.
 * Mirrors the WebGL2 base film pipeline stages: barrel distortion, chromatic aberration,
 * white balance, 3x3 color matrix, tone curve, bloom, halation, fade, light leak, vignette,
 * film strength mix, and exposure/contrast/gamma/monochrome/duotone grading.
 */
export const FILM_WGSL_SHADER = /* wgsl */ `
struct FilmUniforms {
  resolution_texel: vec4<f32>,
  uv_scale_offset: vec4<f32>,
  wb_strength: vec4<f32>,
  matrix_row0: vec4<f32>,
  matrix_row1: vec4<f32>,
  matrix_row2: vec4<f32>,
  digicam_tuning: vec4<f32>,
  digicam_optics: vec4<f32>,
  film_effects: vec4<f32>,
  film_leak_color_origin: vec4<f32>,
  film_leak_origin_extra: vec4<f32>,
  film_shadow_tint: vec4<f32>,
  film_highlight_tint: vec4<f32>,
  tone_params0: vec4<f32>,
  tone_params1: vec4<f32>,
  tone_flags: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: FilmUniforms;
@group(0) @binding(1) var srcSampler: sampler;
@group(0) @binding(2) var srcTex: texture_2d<f32>;

struct VertexOut {
  @builtin(position) position: vec4<f32>,
  @location(0) texCoord: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VertexOut {
  var positions = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>(-1.0,  1.0),
    vec2<f32>( 1.0, -1.0),
    vec2<f32>( 1.0,  1.0)
  );
  var uvs = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 1.0),
    vec2<f32>(1.0, 0.0)
  );
  var out: VertexOut;
  out.position = vec4<f32>(positions[vid], 0.0, 1.0);
  out.texCoord = (uvs[vid] - 0.5) * u.uv_scale_offset.xy + 0.5 + u.uv_scale_offset.zw;
  return out;
}

fn luma709(rgb: vec3<f32>) -> f32 {
  return dot(rgb, vec3<f32>(0.2126, 0.7152, 0.0722));
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
  var tc = clamp(in.texCoord, vec2<f32>(0.0), vec3<f32>(1.0).xy);
  let lensDist = u.digicam_optics.x;
  let ca = u.digicam_optics.y;
  let jpegStr = u.digicam_optics.z;
  let digicamEnabled = u.wb_strength.w > 0.5;

  if (digicamEnabled && lensDist > 0.0001) {
    let cc = tc - 0.5;
    tc = clamp(tc + cc * dot(cc, cc) * (lensDist * 0.8), vec2<f32>(0.0), vec2<f32>(1.0));
  }
  if (digicamEnabled && jpegStr > 0.0001) {
    let gridRes = u.resolution_texel.xy / (1.0 + jpegStr * 3.0);
    tc = floor(tc * gridRes) / gridRes;
  }

  var color: vec4<f32>;
  if (digicamEnabled && ca > 0.0001) {
    let cc = tc - 0.5;
    let dir = normalize(cc + vec2<f32>(0.0001));
    let off = dir * (length(cc) * ca * 2.0);
    let r = textureSample(srcTex, srcSampler, clamp(tc + off, vec2<f32>(0.0), vec2<f32>(1.0))).r;
    let g = textureSample(srcTex, srcSampler, tc).g;
    let b = textureSample(srcTex, srcSampler, clamp(tc - off, vec2<f32>(0.0), vec2<f32>(1.0))).b;
    color = vec4<f32>(r, g, b, 1.0);
  } else {
    color = textureSample(srcTex, srcSampler, tc);
  }

  if (digicamEnabled) {
    let rawSensor = color.rgb;
    var c = color.rgb * u.wb_strength.xyz;
    c = clamp(vec3<f32>(
      dot(u.matrix_row0.xyz, c),
      dot(u.matrix_row1.xyz, c),
      dot(u.matrix_row2.xyz, c)
    ), vec3<f32>(0.0), vec3<f32>(1.0));

    let sat = u.digicam_tuning.y;
    let lum = luma709(c);
    c = mix(vec3<f32>(lum), c, sat);

    let flash = u.digicam_optics.w;
    if (flash > 0.0001) {
      let d = length(in.texCoord - vec2<f32>(0.5));
      c += (1.0 - smoothstep(0.1, 0.7, d)) * flash * 0.4;
      c -= smoothstep(0.4, 0.9, d) * flash * 0.3;
    }

    let contrast = u.digicam_tuning.x;
    c = (c - 0.5) * contrast + 0.5;
    c = clamp(c, vec3<f32>(max(0.0, u.digicam_tuning.w)), vec3<f32>(min(1.0, u.digicam_tuning.z)));

    let hal = u.film_effects.y;
    let bloom = u.film_effects.z;
    if (hal > 0.0001 || bloom > 0.0001) {
      let texel = u.resolution_texel.zw;
      var glow = 0.0;
      for (var i = 0; i < 8; i++) {
        let ang = f32(i) * 0.785398;
        let dir = vec2<f32>(cos(ang), sin(ang));
        let s = textureSample(srcTex, srcSampler, clamp(tc + dir * texel * 10.0, vec2<f32>(0.0), vec2<f32>(1.0))).rgb;
        glow += smoothstep(0.74, 1.0, luma709(s));
      }
      glow /= 8.0;
      c += vec3<f32>(1.0, 0.32, 0.12) * glow * hal * 0.85;
      c += vec3<f32>(glow * bloom * 0.65);
    }

    let filmLum = luma709(c);
    c += u.film_shadow_tint.xyz * (1.0 - smoothstep(0.0, 0.55, filmLum));
    c += u.film_highlight_tint.xyz * smoothstep(0.45, 1.0, filmLum);

    let fade = u.film_effects.x;
    c = c * (1.0 - fade) + fade;

    let leakStrength = u.film_effects.w;
    if (leakStrength > 0.0001) {
      let origin = u.film_leak_origin_extra.xy;
      let fromO = (in.texCoord - origin) * vec2<f32>(1.0, 1.4);
      let leak = clamp(exp(-dot(fromO, fromO) * 5.0), 0.0, 1.0) * leakStrength;
      c = 1.0 - (1.0 - clamp(c, vec3<f32>(0.0), vec3<f32>(1.0))) * (1.0 - u.film_leak_color_origin.xyz * leak);
    }

    let vig = u.film_leak_origin_extra.z;
    if (vig > 0.0001) {
      let edge = smoothstep(0.25, 0.85, length((in.texCoord - 0.5) * vec2<f32>(1.15, 1.0)));
      c *= 1.0 - edge * vig;
    }

    if (u.film_leak_origin_extra.w > 0.5) {
      c = vec3<f32>(luma709(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0))));
    }

    let strength = clamp(u.film_leak_color_origin.w, 0.0, 1.0);
    color = vec4<f32>(clamp(mix(rawSensor, clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), strength), vec3<f32>(0.0), vec3<f32>(1.0)), color.a);
  }

  let baseL = luma709(color.rgb);
  var L = baseL * pow(2.0, u.tone_params0.y);
  let bp = u.tone_params0.z;
  let wp = u.tone_params0.w;
  L = clamp((L - bp) / max(wp - bp, 0.0001), 0.0, 1.0);
  L = pow(L, 1.0 / max(u.tone_params1.x, 0.0001));
  L = clamp((L - 0.5) * u.tone_params1.y + 0.5, 0.0, 1.0);
  L = mix(baseL, L, clamp(u.tone_params0.x, 0.0, 1.0));

  let ratio = select(1.0, L / baseL, baseL > 0.0001);
  let graded = select(vec3<f32>(L), clamp(color.rgb * ratio, vec3<f32>(0.0), vec3<f32>(1.0)), baseL > 0.0001);
  let finalRgb = mix(graded, vec3<f32>(L), clamp(u.tone_flags.x, 0.0, 1.0));
  return vec4<f32>(clamp(finalRgb, vec3<f32>(0.0), vec3<f32>(1.0)), color.a);
}
`;

export async function detectWebGPUSupport(): Promise<WebGPUCapabilities> {
  if (typeof navigator === 'undefined') {
    return { supported: false, adapterAvailable: false, reason: 'Navigator unavailable' };
  }
  const navWithGpu = navigator as Navigator & {
    gpu?: {
      requestAdapter?: (opts?: { powerPreference?: string }) => Promise<GPUAdapterLike | null>;
      getPreferredCanvasFormat?: () => string;
    };
  };

  if (!navWithGpu.gpu || typeof navWithGpu.gpu.requestAdapter !== 'function') {
    return {
      supported: false,
      adapterAvailable: false,
      reason: 'navigator.gpu is unavailable in this browser',
    };
  }

  try {
    const adapter = await navWithGpu.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      return {
        supported: true,
        adapterAvailable: false,
        reason: 'No compatible WebGPU hardware adapter found',
      };
    }

    let info = adapter.info;
    if (!info && typeof adapter.requestAdapterInfo === 'function') {
      try {
        info = await adapter.requestAdapterInfo();
      } catch {
        // Ignore adapterInfo failure
      }
    }

    const adapterName =
      [info?.vendor, info?.description || info?.device, info?.architecture]
        .filter((part): part is string => Boolean(part && part.trim().length > 0))
        .join(' ') || 'WebGPU Adapter';

    return {
      supported: true,
      adapterAvailable: true,
      adapterName,
      preferredFormat: navWithGpu.gpu.getPreferredCanvasFormat?.() ?? 'bgra8unorm',
    };
  } catch (err) {
    return {
      supported: true,
      adapterAvailable: false,
      reason: err instanceof Error ? err.message : 'WebGPU probe failed',
    };
  }
}

export class WebGPURenderer {
  private canvas: HTMLCanvasElement;
  private context: GPUCanvasContextLike;
  private device: GPUDeviceLike;
  private format: string;
  private pipeline: unknown;
  private uniformBuffer: unknown;
  private sampler: unknown;
  private bindGroupLayout: unknown;
  private sourceTexture: { createView: () => unknown; destroy?: () => void } | null = null;
  private sourceTexWidth = 0;
  private sourceTexHeight = 0;
  private bindGroup: unknown = null;

  private toneParams: ToneParameters;
  private activeDigicamId: string | null = 'ccd-03';
  private activeDigicamOverride: DigicamProfile | null = null;
  private digicamSettings: Partial<DigicamSettings> | null = null;
  private activePhotoModeId = 'none';
  private maxEdge: number;
  private isDestroyed = false;

  private constructor(
    canvas: HTMLCanvasElement,
    context: GPUCanvasContextLike,
    device: GPUDeviceLike,
    format: string,
    initialParams: ToneParameters,
    options: RendererOptions
  ) {
    this.canvas = canvas;
    this.context = context;
    this.device = device;
    this.format = format;
    this.toneParams = { ...initialParams };
    this.maxEdge = options.maxEdge ?? DEFAULT_MAX_EDGE;
    this.initPipeline();
  }

  public static async create(
    canvas: HTMLCanvasElement,
    initialParams: ToneParameters = NONE_PRESET,
    options: RendererOptions = {}
  ): Promise<WebGPURenderer> {
    if (typeof navigator === 'undefined') {
      throw new Error('WebGPU is unavailable in non-browser environment.');
    }
    const navWithGpu = navigator as Navigator & {
      gpu?: {
        requestAdapter?: (opts?: { powerPreference?: string }) => Promise<GPUAdapterLike | null>;
        getPreferredCanvasFormat?: () => string;
      };
    };
    if (!navWithGpu.gpu || typeof navWithGpu.gpu.requestAdapter !== 'function') {
      throw new Error('WebGPU API is not supported in this browser.');
    }

    const adapter = await navWithGpu.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter || typeof adapter.requestDevice !== 'function') {
      throw new Error('No WebGPU adapter available.');
    }

    const device = await adapter.requestDevice();
    const ctx = canvas.getContext('webgpu' as unknown as '2d') as unknown as GPUCanvasContextLike | null;
    if (!ctx || typeof ctx.configure !== 'function') {
      device.destroy?.();
      throw new Error('WebGPU canvas context is unavailable.');
    }

    const format = navWithGpu.gpu.getPreferredCanvasFormat?.() ?? 'bgra8unorm';
    ctx.configure({ device, format, alphaMode: 'opaque' });

    return new WebGPURenderer(canvas, ctx, device, format, initialParams, options);
  }

  private initPipeline(): void {
    const shaderModule = this.device.createShaderModule({ code: FILM_WGSL_SHADER });
    const GPUBufferUsageSafe = (globalThis as { GPUBufferUsage?: { UNIFORM: number; COPY_DST: number } }).GPUBufferUsage ?? {
      UNIFORM: 0x40,
      COPY_DST: 0x08,
    };
    const GPUShaderStageSafe = (globalThis as { GPUShaderStage?: { VERTEX: number; FRAGMENT: number } }).GPUShaderStage ?? {
      VERTEX: 0x1,
      FRAGMENT: 0x2,
    };

    this.uniformBuffer = this.device.createBuffer({
      size: 16 * 16, // 16 vec4<f32> = 256 bytes
      usage: GPUBufferUsageSafe.UNIFORM | GPUBufferUsageSafe.COPY_DST,
    });

    this.sampler = this.device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
    });

    this.bindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStageSafe.VERTEX | GPUShaderStageSafe.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStageSafe.FRAGMENT, sampler: { type: 'filtering' } },
        { binding: 2, visibility: GPUShaderStageSafe.FRAGMENT, texture: { sampleType: 'float' } },
      ],
    });

    const pipelineLayout = this.device.createPipelineLayout({
      bindGroupLayouts: [this.bindGroupLayout],
    });

    this.pipeline = this.device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: { module: shaderModule, entryPoint: 'vs_main' },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_main',
        targets: [{ format: this.format }],
      },
      primitive: { topology: 'triangle-list' },
    });
  }

  private ensureSourceTexture(width: number, height: number): void {
    if (this.sourceTexture && this.sourceTexWidth === width && this.sourceTexHeight === height) {
      return;
    }
    this.sourceTexture?.destroy?.();

    const GPUTextureUsageSafe = (
      globalThis as {
        GPUTextureUsage?: { TEXTURE_BINDING: number; COPY_DST: number; RENDER_ATTACHMENT: number };
      }
    ).GPUTextureUsage ?? {
      TEXTURE_BINDING: 0x04,
      COPY_DST: 0x02,
      RENDER_ATTACHMENT: 0x10,
    };

    this.sourceTexture = this.device.createTexture({
      size: [Math.max(1, width), Math.max(1, height), 1],
      format: 'rgba8unorm',
      usage:
        GPUTextureUsageSafe.TEXTURE_BINDING |
        GPUTextureUsageSafe.COPY_DST |
        GPUTextureUsageSafe.RENDER_ATTACHMENT,
    });
    this.sourceTexWidth = width;
    this.sourceTexHeight = height;

    this.bindGroup = this.device.createBindGroup({
      layout: this.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: this.sourceTexture.createView() },
      ],
    });
  }

  public setToneParameters(params: Partial<ToneParameters>, _durationMs = 150): void {
    this.toneParams = { ...this.toneParams, ...params };
  }

  public getToneParameters(): ToneParameters {
    return { ...this.toneParams };
  }

  public getTargetToneParameters(): ToneParameters {
    return { ...this.toneParams };
  }

  public setDigicamProfile(
    id: string | null,
    settings?: Partial<DigicamSettings>,
    profileOverride?: DigicamProfile | null
  ): void {
    this.activeDigicamId = id;
    if (profileOverride !== undefined) {
      this.activeDigicamOverride = profileOverride;
    } else if (id !== this.activeDigicamOverride?.id) {
      this.activeDigicamOverride = null;
    }
    if (settings) {
      this.digicamSettings = { ...this.digicamSettings, ...settings };
    }
  }

  public setDigicamSettings(settings: Partial<DigicamSettings>): void {
    this.digicamSettings = { ...this.digicamSettings, ...settings };
  }

  public getDigicamProfile(): string | null {
    return this.activeDigicamId;
  }

  public setPhotoMode(id: string): void {
    this.activePhotoModeId = id;
  }

  public getPhotoMode(): string {
    return this.activePhotoModeId;
  }

  public clearPhotoMode(): void {
    this.activePhotoModeId = 'none';
  }

  public invalidateDimensions(): void {
    // Dimensions are evaluated directly on render
  }

  private uploadUniformBuffer(
    width: number,
    height: number,
    scaleX: number,
    scaleY: number,
    offsetX: number,
    offsetY: number
  ): void {
    const data = new Float32Array(16 * 4);
    data[0] = width;
    data[1] = height;
    data[2] = 1 / Math.max(1, width);
    data[3] = 1 / Math.max(1, height);

    data[4] = scaleX;
    data[5] = scaleY;
    data[6] = offsetX;
    data[7] = offsetY;

    const digicamEnabled = Boolean(this.activeDigicamId && this.activeDigicamId !== 'none');
    const digicam =
      this.activeDigicamOverride && this.activeDigicamOverride.id === this.activeDigicamId
        ? this.activeDigicamOverride
        : getDigicamById(this.activeDigicamId || 'ccd-03');
    const custom = this.digicamSettings;

    data[8] = digicam.whiteBalance[0];
    data[9] = digicam.whiteBalance[1];
    data[10] = digicam.whiteBalance[2];
    data[11] = digicamEnabled ? 1.0 : 0.0;

    data[12] = digicam.colorMatrix[0];
    data[13] = digicam.colorMatrix[1];
    data[14] = digicam.colorMatrix[2];
    data[15] = 0;

    data[16] = digicam.colorMatrix[3];
    data[17] = digicam.colorMatrix[4];
    data[18] = digicam.colorMatrix[5];
    data[19] = 0;

    data[20] = digicam.colorMatrix[6];
    data[21] = digicam.colorMatrix[7];
    data[22] = digicam.colorMatrix[8];
    data[23] = 0;

    data[24] = digicam.contrast * (custom?.exposureResponse ?? 1.0);
    data[25] = digicam.saturation * (custom?.color ?? 1.0);
    data[26] = digicam.highlightResponse;
    data[27] = digicam.shadowResponse;

    data[28] = custom?.lensDistortion ?? digicam.lensDistortion ?? 0;
    data[29] = custom?.chromaticAberration ?? digicam.chromaticAberration ?? 0;
    data[30] = custom?.jpegStrength ?? digicam.jpegStrength ?? 0;
    data[31] = custom?.flashSimulation ?? digicam.flashProfile ?? 0;

    const film = digicam.film;
    data[32] = film?.fade ?? 0;
    data[33] = film?.halation ?? 0;
    data[34] = custom?.bloomStrength ?? film?.bloom ?? digicam.bloom?.strength ?? 0;
    data[35] = film?.lightLeak ?? 0;

    const leakColor = film?.leakColor ?? [1.0, 0.4, 0.1];
    data[36] = leakColor[0];
    data[37] = leakColor[1];
    data[38] = leakColor[2];
    data[39] = custom?.filmStrength ?? digicam.defaultStrength ?? 1.0;

    const origins: ReadonlyArray<readonly [number, number]> = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const origin = origins[film?.leakCorner ?? 0];
    data[40] = origin[0];
    data[41] = origin[1];
    data[42] = film?.vignette ?? 0;
    data[43] = film?.monochrome || digicam.monochrome ? 1.0 : 0.0;

    const st = film?.shadowTint ?? [0, 0, 0];
    data[44] = st[0];
    data[45] = st[1];
    data[46] = st[2];
    data[47] = 0;

    const ht = film?.highlightTint ?? [0, 0, 0];
    data[48] = ht[0];
    data[49] = ht[1];
    data[50] = ht[2];
    data[51] = 0;

    data[52] = this.toneParams.intensity;
    data[53] = this.toneParams.exposure;
    data[54] = this.toneParams.blackPoint;
    data[55] = this.toneParams.whitePoint;

    data[56] = this.toneParams.gamma;
    data[57] = this.toneParams.contrast;
    data[58] = this.toneParams.shadows;
    data[59] = this.toneParams.highlights;

    data[60] = this.toneParams.monochrome;
    data[61] = this.toneParams.vignetteStrength;
    data[62] = this.toneParams.grainAmount;
    data[63] = this.toneParams.sharpness;

    this.device.queue.writeBuffer(this.uniformBuffer, 0, data);
  }

  public render(source: RenderSource, containerWidth?: number, containerHeight?: number): void {
    if (this.isDestroyed) return;
    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    const dpr = getClampedDevicePixelRatio();
    const cssW =
      typeof containerWidth === 'number' && containerWidth > 0
        ? containerWidth
        : this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 0;
    const cssH =
      typeof containerHeight === 'number' && containerHeight > 0
        ? containerHeight
        : this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 0;

    const scaled =
      cssW > 0 && cssH > 0
        ? calculatePreviewDimensions(cssW, cssH, dpr, this.maxEdge)
        : calculateScaledDimensions(srcWidth, srcHeight, dpr, this.maxEdge);

    const width = scaled.physicalWidth;
    const height = scaled.physicalHeight;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const cover = computeCropCoverScale(srcWidth, srcHeight, width, height);
    this.drawInternal(source, srcWidth, srcHeight, width, height, cover.scaleX, cover.scaleY, cover.offsetX, cover.offsetY);
  }

  public renderAtResolution(source: RenderSource, targetWidth: number, targetHeight: number): void {
    if (this.isDestroyed) return;
    const { width: srcWidth, height: srcHeight, ready } = getRenderSourceDimensions(source);
    if (!ready) return;

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    this.drawInternal(source, srcWidth, srcHeight, targetWidth, targetHeight, 1.0, 1.0, 0.0, 0.0);
  }

  private drawInternal(
    source: RenderSource,
    srcWidth: number,
    srcHeight: number,
    outWidth: number,
    outHeight: number,
    scaleX: number,
    scaleY: number,
    offsetX: number,
    offsetY: number
  ): void {
    this.ensureSourceTexture(srcWidth, srcHeight);
    this.uploadUniformBuffer(outWidth, outHeight, scaleX, scaleY, offsetX, offsetY);

    if (typeof this.device.queue.copyExternalImageToTexture === 'function' && this.sourceTexture) {
      this.device.queue.copyExternalImageToTexture(
        { source },
        { texture: this.sourceTexture },
        [srcWidth, srcHeight]
      );
    }

    const encoder = this.device.createCommandEncoder();
    const view = this.context.getCurrentTexture().createView();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: { r: 0.04, g: 0.04, b: 0.04, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.draw(6);
    pass.end();

    this.device.queue.submit([encoder.finish()]);
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.sourceTexture?.destroy?.();
    this.sourceTexture = null;
    this.device.destroy?.();
  }
}

export type ProgressiveRendererBackend = 'webgpu' | 'webgl2' | 'canvas2d';

export interface ProgressiveRendererResult {
  backend: ProgressiveRendererBackend;
  renderer: WebGPURenderer | WebGL2Renderer | Canvas2DFallback;
  fallbackReason?: string;
}

/**
 * Progressive enhancement pipeline:
 * 1. Attempts WebGPU when requested and adapter + device are available.
 * 2. Falls back cleanly to WebGL2Renderer.
 * 3. Falls back cleanly to Canvas2DFallback.
 */
export async function createProgressiveRenderer(
  canvas: HTMLCanvasElement,
  initialParams: ToneParameters = NONE_PRESET,
  options: RendererOptions & { preferWebGPU?: boolean } = {}
): Promise<ProgressiveRendererResult> {
  let fallbackReason: string | undefined;

  if (options.preferWebGPU !== false) {
    const gpuCaps = await detectWebGPUSupport();
    if (gpuCaps.supported && gpuCaps.adapterAvailable) {
      try {
        const renderer = await WebGPURenderer.create(canvas, initialParams, options);
        return { backend: 'webgpu', renderer };
      } catch (err) {
        fallbackReason = err instanceof Error ? err.message : 'WebGPU initialization failed';
      }
    } else {
      fallbackReason = gpuCaps.reason ?? 'WebGPU unavailable';
    }
  }

  try {
    const renderer = new WebGL2Renderer(canvas, initialParams, options);
    return { backend: 'webgl2', renderer, fallbackReason };
  } catch (err) {
    const glReason = err instanceof Error ? err.message : 'WebGL2 unavailable';
    const renderer = new Canvas2DFallback(canvas, initialParams, options);
    return {
      backend: 'canvas2d',
      renderer,
      fallbackReason: fallbackReason ? `${fallbackReason}; ${glReason}` : glReason,
    };
  }
}
