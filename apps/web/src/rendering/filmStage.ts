import type { DigitalConfig } from '@awwcam/film-profiles';
import type { DigicamProfile } from '../digicams/types';
import type { DigicamSettings } from '../stores/digicamStore';
import { BLUR_TAPS, blurShader, developShader, filmVertexShader, printShader } from './shaders/film';

/** A part of the canvas: left, top, width and height, each from 0 to 1. */
export interface PictureRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const WHOLE_CANVAS: PictureRect = { x: 0, y: 0, width: 1, height: 1 };

/** The viewfinder is developed with at most this many pixels on its short side, to stay smooth. */
export const LIVE_DETAIL = 1080;

/** A profile that needs the film stage, because its effects depend on the pixels of the camera. */
export type DetailedDigicam = DigicamProfile & { detail: number; digital: DigitalConfig };

export function needsFilmStage(profile: DigicamProfile | null | undefined): profile is DetailedDigicam {
  return Boolean(profile?.detail && profile.digital);
}

/**
 * How large to develop. Noise, grain and soft edges are as large as a pixel, so a photo has to be
 * developed with the pixels the camera had to look like one of its photos. `scale` shrinks effects
 * that are measured in pixels when there are fewer of them.
 */
export function developSize(
  width: number,
  height: number,
  picture: PictureRect,
  detail: number,
  live: boolean
): { width: number; height: number; scale: number } {
  const short = Math.max(1, Math.min(width * picture.width, height * picture.height));
  const shrink = Math.min(1, (live ? Math.min(detail, LIVE_DETAIL) : detail) / short);
  return {
    width: Math.max(1, Math.round(width * shrink)),
    height: Math.max(1, Math.round(height * shrink)),
    scale: Math.min(1, (short * shrink) / detail),
  };
}

/** One side of a bell curve, from the middle outwards. Both sides together add up to 1. */
export function blurWeights(radius: number): { taps: number; weights: Float32Array } {
  const r = Math.min(24, Math.max(1, radius));
  const sigma = Math.max(0.8, r * 0.45);
  const taps = Math.min(BLUR_TAPS, Math.ceil(r));
  const weights = new Float32Array(BLUR_TAPS + 1);
  let sum = 0;
  for (let i = 0; i <= taps; i++) {
    weights[i] = Math.exp(-(i * i) / (2 * sigma * sigma));
    sum += i === 0 ? weights[i] : weights[i] * 2;
  }
  return { taps, weights: weights.map((weight) => weight / sum) };
}

const LEAK_ORIGINS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
const BLACK = [0, 0, 0] as const;

export interface DevelopOptions {
  scene: WebGLTexture;
  /** Which part of the camera frame fills the canvas. */
  sceneScale: [number, number];
  sceneOffset: [number, number];
  width: number;
  height: number;
  picture: PictureRect;
  mirrored: boolean;
  profile: DetailedDigicam;
  settings?: Partial<DigicamSettings> | null;
  /** Changes the noise from frame to frame. 0 for a photo, which has to look the same every time. */
  seed: number;
}

interface Target {
  framebuffer: WebGLFramebuffer;
  textures: WebGLTexture[];
  width: number;
  height: number;
}

/** A linked program that remembers where its values go. */
class Program {
  readonly handle: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    const program = gl.createProgram();
    if (!program) throw new Error('No program for the film stage');
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('No shader for the film stage');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(`Film shader: ${gl.getShaderInfoLog(shader)}`);
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Film program: ${gl.getProgramInfoLog(program)}`);
    }
    this.handle = program;
  }

  private at(name: string): WebGLUniformLocation | null {
    let place = this.places.get(name);
    if (place === undefined) {
      place = this.gl.getUniformLocation(this.handle, name);
      this.places.set(name, place);
    }
    return place;
  }

  set(name: string, ...values: readonly number[]): void {
    const { gl } = this;
    const place = this.at(name);
    if (!place) return;
    if (values.length === 1) gl.uniform1f(place, values[0]);
    else if (values.length === 2) gl.uniform2f(place, values[0], values[1]);
    else if (values.length === 3) gl.uniform3f(place, values[0], values[1], values[2]);
    else gl.uniform4f(place, values[0], values[1], values[2], values[3]);
  }

  setInt(name: string, value: number): void {
    const place = this.at(name);
    if (place) this.gl.uniform1i(place, value);
  }

  setList(name: string, values: Float32Array): void {
    const place = this.at(name);
    if (place) this.gl.uniform1fv(place, values);
  }

  texture(name: string, unit: number, texture: WebGLTexture): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
    this.setInt(name, unit);
  }
}

/** Develops pictures the way the cameras did. Everything it makes stays on the graphics card. */
export class FilmStage {
  private readonly developer: Program;
  private readonly blur: Program;
  private readonly print: Program;
  private readonly quad: WebGLVertexArrayObject;
  private readonly corners: WebGLBuffer;
  private targets: Partial<Record<'developed' | 'sideways' | 'glow' | 'print', Target>> = {};

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.developer = new Program(gl, filmVertexShader, developShader);
    this.blur = new Program(gl, filmVertexShader, blurShader);
    this.print = new Program(gl, filmVertexShader, printShader);

    const quad = gl.createVertexArray();
    const corners = gl.createBuffer();
    if (!quad || !corners) throw new Error('No geometry for the film stage');
    this.quad = quad;
    this.corners = corners;
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 0, 1, 1, -1, 1, 1, -1, 1, 0, 0, 1, 1, 1, 0]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /** Returns the finished picture. As in every framebuffer, its top row is the last one. */
  develop(options: DevelopOptions): WebGLTexture {
    const { gl } = this;
    const { profile, settings, picture, seed, scene, width, height } = options;
    const size = developSize(width, height, picture, profile.detail, seed !== 0);
    const look = profile.film ?? {};
    const { digital } = profile;
    const strength = settings?.filmStrength ?? profile.defaultStrength ?? 1;
    const noise = settings?.noise ?? profile.noise;
    // The grain slider also moves the other kinds of noise, as on Android
    const grainScale = profile.noise > 0 ? Math.min(2, noise / profile.noise) : 1;
    const jpeg = settings?.jpegStrength ?? profile.jpegStrength;
    const halation = look.halation ?? profile.halation?.strength ?? 0;
    const bloom = settings?.bloomStrength ?? look.bloom ?? profile.bloom?.strength ?? 0;
    const curve = look.toneCurve ?? profile.toneCurve;
    const color = profile.colorMatrix;

    gl.bindVertexArray(this.quad);

    const shared = (program: Program) => {
      gl.useProgram(program.handle);
      program.texture('u_scene', 0, scene);
      program.set('u_sceneScale', ...options.sceneScale);
      program.set('u_sceneOffset', ...options.sceneOffset);
      program.set('u_picture', picture.x, picture.y, picture.width, picture.height);
      program.set('u_strength', strength);
      program.set('u_seed', seed);
      program.set('u_monochrome', profile.monochrome ? 1 : 0);
    };

    const developed = this.target('developed', size.width, size.height, 2);
    const develop = this.developer;
    shared(develop);
    develop.set('u_resolution', size.width, size.height);
    develop.set('u_lensDistortion', settings?.lensDistortion ?? profile.lensDistortion);
    develop.set('u_chromaticAberration', settings?.chromaticAberration ?? profile.chromaticAberration);
    develop.set('u_jpeg', jpeg);
    develop.set('u_whiteBalance', ...profile.whiteBalance);
    develop.set('u_colorRow0', color[0], color[1], color[2]);
    develop.set('u_colorRow1', color[3], color[4], color[5]);
    develop.set('u_colorRow2', color[6], color[7], color[8]);
    develop.set('u_saturation', profile.saturation * (settings?.color ?? 1));
    develop.set('u_flash', settings?.flashSimulation ?? profile.flashProfile);
    develop.set('u_blackPoint', curve?.blackPoint ?? 0);
    develop.set('u_whitePoint', curve?.whitePoint ?? 1);
    develop.set('u_gammaInv', 1 / Math.max(curve?.gamma ?? 1, 0.0001));
    develop.set('u_curve', curve?.shadows ?? 0, curve?.midtones ?? 0, curve?.highlights ?? 0);
    develop.set('u_contrast', profile.contrast * (settings?.exposureResponse ?? 1));
    develop.set('u_range', Math.max(0, profile.shadowResponse), Math.min(1, profile.highlightResponse));
    develop.set('u_sharpening', settings?.sharpness ?? profile.sharpening);
    develop.set('u_noise', noise);
    develop.set(
      'u_grain',
      (profile.grain?.amount ?? 0) * grainScale,
      profile.grain?.size ?? 1,
      profile.grain?.roughness ?? 0.5
    );
    develop.set('u_halation', halation, look.halationThreshold ?? profile.halation?.threshold ?? 0.85);
    develop.set('u_bloom', bloom, look.bloomThreshold ?? profile.bloom?.threshold ?? 0.85);
    develop.set('u_softness', digital.softness * size.scale);
    develop.set('u_chromaNoise', digital.chromaNoise * grainScale);
    develop.set('u_chromaCell', Math.max(2, 5 * size.scale));
    develop.set('u_blocks', Math.min(1, jpeg * 1.6));
    develop.set('u_blockSize', Math.max(4, 8 * size.scale));
    this.draw(developed);

    const glow = this.glow(developed, (halation + bloom) * strength > 0.0001, profile, size.scale);

    const finished = this.target('print', width, height, 1);
    const print = this.print;
    shared(print);
    print.texture('u_developed', 1, developed.textures[0]);
    print.texture('u_glow', 2, glow);
    print.set('u_mirror', options.mirrored ? 1 : 0);
    print.set('u_halation', halation);
    print.set('u_halationColor', ...(look.halationColor ?? profile.halation?.color ?? [1, 0.32, 0.12]));
    print.set('u_bloom', bloom);
    print.set('u_shadowTint', ...(look.shadowTint ?? BLACK));
    print.set('u_highlightTint', ...(look.highlightTint ?? BLACK));
    print.set('u_fade', look.fade ?? curve?.fade ?? 0);
    print.set('u_leak', look.lightLeak ?? 0);
    print.set('u_leakColor', ...(look.leakColor ?? [1, 0.45, 0.15]));
    print.set('u_leakOrigin', ...LEAK_ORIGINS[look.leakCorner ?? 0]);
    print.set(
      'u_vignette',
      look.vignette ?? profile.vignette?.strength ?? 0,
      profile.vignette?.radius ?? 0.55,
      profile.vignette?.softness ?? 0.45
    );
    print.set('u_bleed', digital.bleed);
    print.set('u_smear', digital.smear);
    print.set('u_scanlines', digital.scanlines);
    print.set('u_lines', Math.min(288, Math.max(120, profile.detail / 2)));
    // Only moving pictures flicker
    print.set('u_flicker', seed === 0 ? 0 : digital.flicker);
    print.set('u_monoTint', ...digital.monoTint);
    this.draw(finished);

    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    return finished.textures[0];
  }

  private glow(developed: Target, glows: boolean, profile: DetailedDigicam, scale: number): WebGLTexture {
    const { gl } = this;
    const width = Math.max(1, developed.width >> 1);
    const height = Math.max(1, developed.height >> 1);
    const glow = this.target('glow', width, height, 1);
    if (!glows) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, glow.framebuffer);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return glow.textures[0];
    }
    const sideways = this.target('sideways', width, height, 1);
    const radius = Math.max(profile.halation?.radius ?? 1, profile.bloom?.radius ?? 1) * scale;
    const { taps, weights } = blurWeights(radius);
    gl.useProgram(this.blur.handle);
    this.blur.setInt('u_taps', taps);
    this.blur.setList('u_weights', weights);
    this.blur.texture('u_glow', 0, developed.textures[1]);
    this.blur.set('u_step', 1 / developed.width, 0);
    this.draw(sideways);
    this.blur.texture('u_glow', 0, sideways.textures[0]);
    this.blur.set('u_step', 0, 1 / developed.height);
    this.draw(glow);
    return glow.textures[0];
  }

  private draw(target: Target): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private target(name: 'developed' | 'sideways' | 'glow' | 'print', width: number, height: number, count: number): Target {
    const { gl } = this;
    const known = this.targets[name];
    if (known && known.width === width && known.height === height) return known;
    if (known) this.release(known);

    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new Error('No framebuffer for the film stage');
    const textures: WebGLTexture[] = [];
    gl.activeTexture(gl.TEXTURE0);
    for (let i = 0; i < count; i++) {
      const texture = gl.createTexture();
      if (!texture) throw new Error('No texture for the film stage');
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      textures.push(texture);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    textures.forEach((texture, i) =>
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0)
    );
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const target = { framebuffer, textures, width, height };
    this.targets[name] = target;
    return target;
  }

  private release(target: Target): void {
    this.gl.deleteFramebuffer(target.framebuffer);
    target.textures.forEach((texture) => this.gl.deleteTexture(texture));
  }

  destroy(): void {
    Object.values(this.targets).forEach((target) => this.release(target));
    this.targets = {};
    for (const program of [this.developer, this.blur, this.print]) this.gl.deleteProgram(program.handle);
    this.gl.deleteVertexArray(this.quad);
    this.gl.deleteBuffer(this.corners);
  }
}
