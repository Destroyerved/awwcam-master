import { baseFragmentShader } from './shaders/base.frag';
import { baseVertexShader } from './shaders/base.vert';
import { calculateCappedDimensions } from './resolution';

export interface ToneParameters {
  exposure: number;
  blackPoint: number;
  whitePoint: number;
  gamma: number;
  contrast: number;
}

export const CLASSIC_PRESET: ToneParameters = {
  blackPoint: 0.03,
  whitePoint: 0.97,
  gamma: 1.0,
  contrast: 1.05,
  exposure: 0.0,
};

export class WebGL2Renderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram | null = null;
  private vertShader: WebGLShader | null = null;
  private fragShader: WebGLShader | null = null;
  private vbo: WebGLBuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private videoTexture: WebGLTexture | null = null;
  private uVideoTextureLoc: WebGLUniformLocation | null = null;

  // Uniform locations for tone parameters
  private uExposureLoc: WebGLUniformLocation | null = null;
  private uBlackPointLoc: WebGLUniformLocation | null = null;
  private uWhitePointLoc: WebGLUniformLocation | null = null;
  private uGammaLoc: WebGLUniformLocation | null = null;
  private uContrastLoc: WebGLUniformLocation | null = null;

  // Active tone parameters (defaults to CLASSIC preset)
  private toneParams: ToneParameters = { ...CLASSIC_PRESET };
  private isDestroyed = false;

  constructor(canvas: HTMLCanvasElement, initialParams: ToneParameters = CLASSIC_PRESET) {
    this.canvas = canvas;
    this.toneParams = { ...initialParams };

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      desynchronized: true,
      preserveDrawingBuffer: false,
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
    this.uExposureLoc = gl.getUniformLocation(program, 'u_exposure');
    this.uBlackPointLoc = gl.getUniformLocation(program, 'u_blackPoint');
    this.uWhitePointLoc = gl.getUniformLocation(program, 'u_whitePoint');
    this.uGammaLoc = gl.getUniformLocation(program, 'u_gamma');
    this.uContrastLoc = gl.getUniformLocation(program, 'u_contrast');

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

  public setToneParameters(params: Partial<ToneParameters>): void {
    this.toneParams = {
      ...this.toneParams,
      ...params,
    };
  }

  public getToneParameters(): ToneParameters {
    return { ...this.toneParams };
  }

  public render(video: HTMLVideoElement): void {
    if (this.isDestroyed || !this.program || !this.gl) return;

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (!video.videoWidth || !video.videoHeight) return;

    const gl = this.gl;

    // Cap working resolution to ~1280px on longest edge preserving aspect ratio
    const { width, height } = calculateCappedDimensions(
      video.videoWidth,
      video.videoHeight,
      1280
    );

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    gl.useProgram(this.program);

    // Upload tone uniforms
    if (this.uExposureLoc) gl.uniform1f(this.uExposureLoc, this.toneParams.exposure);
    if (this.uBlackPointLoc) gl.uniform1f(this.uBlackPointLoc, this.toneParams.blackPoint);
    if (this.uWhitePointLoc) gl.uniform1f(this.uWhitePointLoc, this.toneParams.whitePoint);
    if (this.uGammaLoc) gl.uniform1f(this.uGammaLoc, this.toneParams.gamma);
    if (this.uContrastLoc) gl.uniform1f(this.uContrastLoc, this.toneParams.contrast);

    // Upload video frame to texture
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    if (this.uVideoTextureLoc) gl.uniform1i(this.uVideoTextureLoc, 0);

    // Draw full-screen textured quad
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;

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
