import type { Look } from './looks';
import { baseFragmentShader } from './shader';
import { filmUniforms, NEUTRAL, type UniformValue } from './uniforms';

const VERTEX = `#version 300 es
in vec2 a_position;
uniform vec4 u_crop;
out vec2 v_texCoord;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  vec2 uv = vec2(a_position.x, -a_position.y) * 0.5 + 0.5;
  v_texCoord = u_crop.xy + uv * u_crop.zw;
}`;

export type FilmSource = HTMLVideoElement | HTMLImageElement | ImageBitmap;

const sizeOf = (source: FilmSource): [number, number] => {
  if ('videoWidth' in source) return [source.videoWidth, source.videoHeight];
  if ('naturalWidth' in source) return [source.naturalWidth, source.naturalHeight];
  return [source.width, source.height];
};

/** Draws a video or a picture through one of the looks. The photobooth uses it. */
export class FilmCanvas {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private locations = new Map<string, WebGLUniformLocation | null>();

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('This browser has no WebGL 2');
    this.gl = gl;
    this.program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, baseFragmentShader],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) ?? 'The film shader failed');
    gl.useProgram(this.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(this.program, 'a_position');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
    this.set(NEUTRAL);
  }

  private set(values: Record<string, UniformValue>) {
    const { gl } = this;
    for (const [name, value] of Object.entries(values)) {
      if (!this.locations.has(name)) this.locations.set(name, gl.getUniformLocation(this.program, name));
      const at = this.locations.get(name) ?? null;
      if (typeof value === 'number') gl.uniform1f(at, value);
      else if (value.length === 2) gl.uniform2fv(at, value);
      else if (value.length === 3) gl.uniform3fv(at, value);
      else if (value.length === 4) gl.uniform4fv(at, value);
      else gl.uniformMatrix3fv(at, false, value);
    }
  }

  /**
   * Fills the canvas with the middle of the source. `zoom` and `shift` pick a smaller part of it,
   * `mirror` flips it like a selfie. Returns false while the source has no picture yet.
   */
  draw(source: FilmSource, look: Look, { mirror = false, zoom = 1, shift = [0, 0] as [number, number], seed = 1 } = {}): boolean {
    const { gl, canvas } = this;
    const [width, height] = sizeOf(source);
    if (!width || !height) return false;
    const scale = Math.min(width / canvas.width, height / canvas.height) / zoom;
    const w = (canvas.width * scale) / width;
    const h = (canvas.height * scale) / height;
    const x = (1 - w) * (0.5 + shift[0] / 2);
    const y = (1 - h) * (0.5 + shift[1] / 2);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.set(filmUniforms(look));
    this.set({
      u_texelSize: [w / canvas.width, h / canvas.height],
      u_resolution: [canvas.width, canvas.height],
      u_crop: mirror ? [x + w, y, -w, h] : [x, y, w, h],
      u_grainSeed: seed,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
