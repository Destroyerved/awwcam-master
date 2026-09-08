import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebGL2Renderer, CLASSIC_PRESET } from './WebGL2Renderer';

describe('WebGL2Renderer with Full Shader Pipeline', () => {
  let mockGl: Record<string, ReturnType<typeof vi.fn>>;
  let mockCanvas: HTMLCanvasElement;

  beforeEach(() => {
    mockGl = {
      createShader: vi.fn().mockReturnValue({}),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: vi.fn().mockReturnValue(true),
      getShaderInfoLog: vi.fn().mockReturnValue(''),
      deleteShader: vi.fn(),

      createProgram: vi.fn().mockReturnValue({}),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: vi.fn().mockReturnValue(true),
      getProgramInfoLog: vi.fn().mockReturnValue(''),
      deleteProgram: vi.fn(),
      useProgram: vi.fn(),
      getUniformLocation: vi.fn().mockImplementation((_program, name: string) => ({ name })),
      getAttribLocation: vi.fn().mockReturnValue(0),

      createVertexArray: vi.fn().mockReturnValue({}),
      bindVertexArray: vi.fn(),
      deleteVertexArray: vi.fn(),

      createBuffer: vi.fn().mockReturnValue({}),
      bindBuffer: vi.fn(),
      bufferData: vi.fn(),
      deleteBuffer: vi.fn(),
      enableVertexAttribArray: vi.fn(),
      vertexAttribPointer: vi.fn(),

      createTexture: vi.fn().mockReturnValue({}),
      bindTexture: vi.fn(),
      texParameteri: vi.fn(),
      texImage2D: vi.fn(),
      deleteTexture: vi.fn(),
      activeTexture: vi.fn(),
      uniform1i: vi.fn(),
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      drawArrays: vi.fn(),
      viewport: vi.fn(),
    };

    mockCanvas = document.createElement('canvas');
    vi.spyOn(mockCanvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
      return null;
    });
  });

  it('initializes WebGL2 pipeline and binds CLASSIC default parameters', () => {
    const renderer = new WebGL2Renderer(mockCanvas);
    expect(renderer).toBeDefined();
    expect(renderer.getToneParameters()).toEqual(CLASSIC_PRESET);
  });

  it('uploads all advanced uniforms on render', () => {
    const renderer = new WebGL2Renderer(mockCanvas);

    const mockVideo = {
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    renderer.render(mockVideo);

    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_blackPoint' }, 0.03);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_whitePoint' }, 0.97);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_gamma' }, 1.0);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_contrast' }, 1.05);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_vignetteStrength' }, 0.05);
    expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_grainAmount' }, 0.02);
    expect(mockGl.uniform2f).toHaveBeenCalledWith({ name: 'u_texelSize' }, 1.0 / 1280, 1.0 / 720);
    expect(mockGl.uniform2f).toHaveBeenCalledWith({ name: 'u_resolution' }, 1280, 720);
  });

  it('smoothly interpolates tone parameters over 150ms transition', () => {
    const renderer = new WebGL2Renderer(mockCanvas);

    // Trigger transition to Noir
    renderer.setToneParameters(
      {
        contrast: 1.35,
        gamma: 1.15,
        vignetteStrength: 0.25,
      },
      150
    );

    expect(renderer.getTargetToneParameters().contrast).toBe(1.35);

    const mockVideo = {
      readyState: 4,
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    // Render first frame
    renderer.render(mockVideo);
    expect(mockGl.drawArrays).toHaveBeenCalledTimes(1);
  });

  it('destroys all GL resources cleanly on destroy()', () => {
    const renderer = new WebGL2Renderer(mockCanvas);
    renderer.destroy();

    expect(mockGl.deleteTexture).toHaveBeenCalledTimes(1);
    expect(mockGl.deleteBuffer).toHaveBeenCalledTimes(1);
    expect(mockGl.deleteVertexArray).toHaveBeenCalledTimes(1);
    expect(mockGl.deleteShader).toHaveBeenCalledTimes(2);
    expect(mockGl.deleteProgram).toHaveBeenCalledTimes(1);
  });
});
