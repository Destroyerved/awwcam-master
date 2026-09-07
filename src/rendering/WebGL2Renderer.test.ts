import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WebGL2Renderer } from './WebGL2Renderer';

describe('WebGL2Renderer', () => {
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
      getUniformLocation: vi.fn().mockReturnValue({}),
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
      drawArrays: vi.fn(),
      viewport: vi.fn(),
    };

    mockCanvas = document.createElement('canvas');
    vi.spyOn(mockCanvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
      return null;
    });
  });

  it('initializes WebGL2 pipeline, compiling shaders and setting up buffers', () => {
    const renderer = new WebGL2Renderer(mockCanvas);
    expect(renderer).toBeDefined();
    expect(mockGl.createShader).toHaveBeenCalledTimes(2);
    expect(mockGl.compileShader).toHaveBeenCalledTimes(2);
    expect(mockGl.createProgram).toHaveBeenCalledTimes(1);
    expect(mockGl.linkProgram).toHaveBeenCalledTimes(1);
    expect(mockGl.createTexture).toHaveBeenCalledTimes(1);
  });

  it('throws error if WebGL2 context is unavailable', () => {
    const brokenCanvas = document.createElement('canvas');
    vi.spyOn(brokenCanvas, 'getContext').mockReturnValue(null);

    expect(() => new WebGL2Renderer(brokenCanvas)).toThrow('WebGL2 is not supported');
  });

  it('uploads video texture and draws full-screen quad on render', () => {
    const renderer = new WebGL2Renderer(mockCanvas);

    const mockVideo = {
      readyState: 4, // HAVE_ENOUGH_DATA
      videoWidth: 1920,
      videoHeight: 1080,
    } as unknown as HTMLVideoElement;

    renderer.render(mockVideo);

    expect(mockCanvas.width).toBe(1280);
    expect(mockCanvas.height).toBe(720);
    expect(mockGl.viewport).toHaveBeenCalledWith(0, 0, 1280, 720);
    expect(mockGl.texImage2D).toHaveBeenCalled();
    expect(mockGl.drawArrays).toHaveBeenCalled();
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
