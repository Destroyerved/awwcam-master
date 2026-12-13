import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  detectWebGPUSupport,
  WebGPURenderer,
  createProgressiveRenderer,
  FILM_WGSL_SHADER,
} from './WebGPURenderer';
import { WebGL2Renderer } from './WebGL2Renderer';
import { Canvas2DFallback } from './Canvas2DFallback';

describe('WebGPURenderer & Progressive Fallback', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('contains valid WGSL vertex and fragment entrypoints for the film pipeline', () => {
    expect(FILM_WGSL_SHADER).toContain('fn vs_main');
    expect(FILM_WGSL_SHADER).toContain('fn fs_main');
    expect(FILM_WGSL_SHADER).toContain('luma709');
  });

  it('detects absence of WebGPU cleanly without throwing', async () => {
    const caps = await detectWebGPUSupport();
    expect(caps.supported).toBe(false);
    expect(caps.adapterAvailable).toBe(false);
  });

  it('initializes and renders with mocked WebGPU adapter and device', async () => {
    const mockPass = {
      setPipeline: vi.fn(),
      setBindGroup: vi.fn(),
      draw: vi.fn(),
      end: vi.fn(),
    };
    const mockEncoder = {
      beginRenderPass: vi.fn().mockReturnValue(mockPass),
      finish: vi.fn().mockReturnValue({}),
    };
    const mockDevice = {
      createShaderModule: vi.fn().mockReturnValue({}),
      createBuffer: vi.fn().mockReturnValue({}),
      createTexture: vi.fn().mockReturnValue({ createView: vi.fn().mockReturnValue({}), destroy: vi.fn() }),
      createSampler: vi.fn().mockReturnValue({}),
      createBindGroupLayout: vi.fn().mockReturnValue({}),
      createPipelineLayout: vi.fn().mockReturnValue({}),
      createRenderPipeline: vi.fn().mockReturnValue({}),
      createBindGroup: vi.fn().mockReturnValue({}),
      createCommandEncoder: vi.fn().mockReturnValue(mockEncoder),
      queue: {
        writeBuffer: vi.fn(),
        copyExternalImageToTexture: vi.fn(),
        submit: vi.fn(),
      },
      destroy: vi.fn(),
    };
    const mockGpuCtx = {
      configure: vi.fn(),
      getCurrentTexture: vi.fn().mockReturnValue({ createView: vi.fn().mockReturnValue({}) }),
    };

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        ...originalNavigator,
        gpu: {
          getPreferredCanvasFormat: () => 'bgra8unorm',
          requestAdapter: vi.fn().mockResolvedValue({
            info: { vendor: 'MockGPU', description: 'Test Adapter' },
            requestDevice: vi.fn().mockResolvedValue(mockDevice),
          }),
        },
      },
    });

    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgpu') return mockGpuCtx as unknown as RenderingContext;
      return null;
    });

    const caps = await detectWebGPUSupport();
    expect(caps.supported).toBe(true);
    expect(caps.adapterAvailable).toBe(true);

    const renderer = await WebGPURenderer.create(canvas);
    renderer.setDigicamProfile('film-16', { filmStrength: 0.85 });
    const mockVideo = {
      readyState: 4,
      videoWidth: 1280,
      videoHeight: 720,
    } as unknown as HTMLVideoElement;
    renderer.render(mockVideo);

    expect(mockDevice.queue.writeBuffer).toHaveBeenCalled();
    expect(mockDevice.queue.copyExternalImageToTexture).toHaveBeenCalled();
    expect(mockPass.draw).toHaveBeenCalledWith(6);
    expect(mockDevice.queue.submit).toHaveBeenCalled();

    renderer.destroy();
    expect(mockDevice.destroy).toHaveBeenCalled();
  });

  it('falls back automatically from WebGPU -> WebGL2 -> Canvas2D', async () => {
    const canvas = document.createElement('canvas');
    // Force WebGPU absent & WebGL2 null -> falls back to Canvas2DFallback
    vi.spyOn(canvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2' || type === 'webgpu') return null;
      return {
        drawImage: vi.fn(),
        getImageData: vi.fn(),
        putImageData: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });

    const res = await createProgressiveRenderer(canvas);
    expect(res.backend).toBe('canvas2d');
    expect(res.renderer).toBeInstanceOf(Canvas2DFallback);
    res.renderer.destroy();

    // Now simulate WebGL2 available when WebGPU is absent
    const mockGl = {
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
    };
    const glCanvas = document.createElement('canvas');
    vi.spyOn(glCanvas, 'getContext').mockImplementation((type: string) => {
      if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
      return null;
    });

    const glRes = await createProgressiveRenderer(glCanvas);
    expect(glRes.backend).toBe('webgl2');
    expect(glRes.renderer).toBeInstanceOf(WebGL2Renderer);
    glRes.renderer.destroy();
  });
});
