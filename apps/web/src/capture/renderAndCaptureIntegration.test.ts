import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { captureFrame, reprocessFrame } from './capturePipeline';
import { WebGL2Renderer } from '../rendering/WebGL2Renderer';
import { getFilterById } from '../filters/registry';
import { getPaletteById } from '../filters/tints';
import { applyAdjustments } from '../filters/applyAdjustments';
import { CCD_01_COOL, CCD_02_FLASH, CCD_03_POCKET, CCD_04_LOWLIGHT, CCD_05_SUNNY, CCD_06_SNAP } from '../digicams/registry';
import { useDigicamStore } from '../stores/digicamStore';
import { useFilterStore } from '../stores/filterStore';
import { useColorTreatmentStore } from '../stores/colorTreatmentStore';

describe('Phase 07 — Renderer and Capture Integration', () => {
  let mockVideo: HTMLVideoElement;

  beforeEach(() => {
    mockVideo = document.createElement('video');
    Object.defineProperty(mockVideo, 'readyState', { value: 4, writable: true });
    Object.defineProperty(mockVideo, 'videoWidth', { value: 1920, writable: true });
    Object.defineProperty(mockVideo, 'videoHeight', { value: 1440, writable: true });

    // Reset stores to predictable defaults
    useDigicamStore.setState({
      activeDigicamId: 'ccd-01',
      digicamSettings: {
        color: 1.0,
        sharpness: 0.6,
        noise: 0.04,
        exposureResponse: 1.0,
        flashSimulation: 0.0,
        jpegStrength: 0.3,
        lensDistortion: 0.02,
        chromaticAberration: 0.003,
        dateStamp: true,
      },
    });

    useFilterStore.setState({
      activeFilterId: 'classic',
      activePaletteId: 'none',
      activePhotoModeId: 'none',
      paletteStrength: 0.0,
      tintIntensity: 0.0,
      adjustmentOverrides: {
        exposure: 0.0,
        contrast: 0.0,
        gamma: 1.0,
        shadows: 0.0,
        highlights: 0.0,
        blacks: 0.0,
        whites: 0.0,
        sharpness: 0.0,
        intensity: 1.0,
        grain: 0.0,
        vignette: 0.0,
      },
    });

    useColorTreatmentStore.getState().resetColorTreatment();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Independent Application State', () => {
    it('maintains separate values for activeDigicam, activePhotoMode, activeLook, activePalette, and toneAdjustments without cross-reset', () => {

      // Change Digicam
      useDigicamStore.getState().setActiveDigicamId('ccd-02');
      expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
      // Look, Palette, Photo Mode, Tone remain intact
      expect(useFilterStore.getState().activeFilterId).toBe('classic');
      expect(useFilterStore.getState().activePaletteId).toBe('none');
      expect(useFilterStore.getState().activePhotoModeId).toBe('none');

      // Change Photo Mode
      useFilterStore.getState().setActivePhotoMode('crt');
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
      // Digicam remains intact
      expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
      expect(useFilterStore.getState().activeFilterId).toBe('classic');

      // Change Look
      useFilterStore.getState().setActiveFilterId('noir');
      expect(useFilterStore.getState().activeFilterId).toBe('noir');
      expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

      // Change Palette
      useFilterStore.getState().setActivePaletteId('teal-and-orange');
      expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');
      expect(useFilterStore.getState().activeFilterId).toBe('noir');
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');

      // Change Tone Adjustments
      useFilterStore.getState().setAdjustment('exposure', 0.5);
      useFilterStore.getState().setAdjustment('contrast', 15);
      expect(useFilterStore.getState().adjustmentOverrides.exposure).toBe(0.5);
      expect(useFilterStore.getState().adjustmentOverrides.contrast).toBe(15);
      expect(useDigicamStore.getState().activeDigicamId).toBe('ccd-02');
      expect(useFilterStore.getState().activePhotoModeId).toBe('crt');
      expect(useFilterStore.getState().activeFilterId).toBe('noir');
      expect(useFilterStore.getState().activePaletteId).toBe('teal-and-orange');
    });
  });

  describe('2. WebGL Multi-Pass Pipeline Architecture', () => {
    let mockGl: Record<string, ReturnType<typeof vi.fn> | number>;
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
        texSubImage2D: vi.fn(),
        copyTexSubImage2D: vi.fn(),
        deleteTexture: vi.fn(),
        activeTexture: vi.fn(),
        uniform1i: vi.fn(),
        uniform1f: vi.fn(),
        uniform2f: vi.fn(),
        uniform3f: vi.fn(),
        uniform3fv: vi.fn(),
        uniformMatrix3fv: vi.fn(),
        drawArrays: vi.fn(),
        viewport: vi.fn(),

        createFramebuffer: vi.fn().mockReturnValue({}),
        bindFramebuffer: vi.fn(),
        framebufferTexture2D: vi.fn(),
        checkFramebufferStatus: vi.fn().mockReturnValue(36053),
        deleteFramebuffer: vi.fn(),

        FRAMEBUFFER_COMPLETE: 36053,
        FRAMEBUFFER: 36160,
        COLOR_ATTACHMENT0: 36064,
        TEXTURE0: 33984,
        TEXTURE1: 33985,
      };

      mockCanvas = document.createElement('canvas');
      vi.spyOn(mockCanvas, 'getContext').mockImplementation((type: string) => {
        if (type === 'webgl2') return mockGl as unknown as WebGL2RenderingContext;
        return null;
      });
    });

    it('renders single pass when Photo Mode is NONE', () => {
      const renderer = new WebGL2Renderer(mockCanvas);
      renderer.setDigicamProfile('ccd-01');
      renderer.setPhotoMode('none');

      renderer.render(mockVideo);

      // Pass 1 renders directly with 1 draw call, zero intermediate FBO overhead
      expect(mockGl.drawArrays).toHaveBeenCalledTimes(1);
      // Digicam uniforms uploaded to base shader
      expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_digicamEnable' }, 1.0);
    });

    it('renders two passes when Photo Mode is active (Pass 1: Digicam+Look+Palette+Tone -> FBO, Pass 2: Photo Mode -> Canvas)', () => {
      const renderer = new WebGL2Renderer(mockCanvas);
      renderer.setDigicamProfile('ccd-01');
      renderer.setPhotoMode('crt');

      renderer.render(mockVideo);

      // FBO allocation & binding for Pass 1
      expect(mockGl.createFramebuffer).toHaveBeenCalled();
      expect(mockGl.framebufferTexture2D).toHaveBeenCalled();
      // Pass 1 draws to FBO, Pass 2 draws to null (screen)
      expect(mockGl.bindFramebuffer).toHaveBeenCalledWith(mockGl.FRAMEBUFFER, expect.anything());
      expect(mockGl.bindFramebuffer).toHaveBeenCalledWith(mockGl.FRAMEBUFFER, null);
      // Exactly 2 draw calls: Pass 1 + Pass 2
      expect(mockGl.drawArrays).toHaveBeenCalledTimes(2);
      // Both Digicam (Pass 1) and CRT uniforms (Pass 2) are uploaded
      expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_digicamEnable' }, 1.0);
      expect(mockGl.uniform1f).toHaveBeenCalledWith({ name: 'u_crtIntensity' }, 1.0);
    });
  });

  describe('3. Verified Pipeline Combinations (Preview and Output Files)', () => {
    it('Combination 1: COOL CCD + CLASSIC', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-01',
        CCD_01_COOL
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.blob.size).toBeGreaterThan(0);
      expect(result.rawBlob.size).toBeGreaterThan(0);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
      expect(result.filename).toMatch(/\.jpg$/);
      expect(result.filename.startsWith('awwcam-')).toBe(true);
    });

    it('Combination 2: COOL CCD + NOIR', async () => {
      const activeFilter = getFilterById('noir');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '16:9',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-01',
        CCD_01_COOL
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1080); // 16:9 center-cropped from 1920x1440
    });

    it('Combination 3: DIRECT FLASH + CLASSIC', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '1:1',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-02',
        CCD_02_FLASH
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1440);
      expect(result.height).toBe(1440); // 1:1 square crop
    });

    it('Combination 4: POCKET COLOR + TEAL PALETTE', async () => {
      const activeFilter = getFilterById('classic');
      const palette = getPaletteById('teal-and-orange');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, palette, 0.85);

      const result = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-03',
        CCD_03_POCKET
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
    });

    it('Combination 5: LOW LIGHT + NIGHT VISION', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'night-vision',
        {
          nvColor: [0.45, 1.0, 0.28],
          nvGain: 0.85,
          nvNoise: 0.25,
          nvBloom: 1.0,
          nvGoggleMask: 1.0,
        },
        false,
        'ccd-04',
        CCD_04_LOWLIGHT
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
    });

    it('Combination 6: SUNNY COMPACT + 1-BIT', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        '1-bit',
        {
          oneBitThreshold: 0.5,
          oneBitContrast: 1.3,
          oneBitDitherSize: 2.0,
          oneBitMatrixType: 2.0,
          oneBitInkColor: [0.04, 0.04, 0.04],
          oneBitPaperColor: [0.96, 0.96, 0.94],
        },
        false,
        'ccd-05',
        CCD_05_SUNNY
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
    });

    it('Combination 7: SNAP JPEG + CRT', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, {}, null, 0, null, 0);

      const result = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'crt',
        {
          crtIntensity: 1.0,
          crtBarrelDistortion: 0.08,
          crtScanlineStrength: 0.45,
          crtScanlineDensity: 1.0,
          crtBloom: 0.35,
          crtJitter: 0.01,
          phosphorColor: [0.96, 0.98, 1.0],
          isMonochromePhosphor: false,
        },
        false,
        'ccd-06',
        CCD_06_SNAP
      );

      expect(result).toBeDefined();
      expect(result.blob).toBeInstanceOf(Blob);
      expect(result.rawBlob).toBeInstanceOf(Blob);
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1440);
    });
  });

  describe('4. Post-Capture Reprocessing Consistency', () => {
    it('reprocesses raw frame with Digicam and Photo Mode updates into a fresh blob', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(activeFilter, { exposure: 0.2 }, null, 0, null, 0);

      const captureResult = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-01',
        CCD_01_COOL
      );

      // Reprocess rawBlob with CRT and Snap JPEG
      const reprocessedBlob = await reprocessFrame(
        mockVideo,
        captureResult.width,
        captureResult.height,
        toneParams,
        'crt',
        { crtIntensity: 1.0 },
        'ccd-06',
        CCD_06_SNAP
      );

      expect(reprocessedBlob).toBeInstanceOf(Blob);
      expect(reprocessedBlob.size).toBeGreaterThan(0);
      // Original raw frame blob remains pristine
      expect(captureResult.rawBlob).toBeInstanceOf(Blob);
    });
  });

  describe('5. Color Treatment (Monochrome & Duotone) Capture Integration', () => {
    it('captures frame with Monochrome Color Treatment at full target resolution', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(
        activeFilter,
        {},
        null,
        0,
        null,
        0,
        {
          type: 'monochrome',
          monochrome: {
            color: '#829CB8',
            strength: 0.8,
            contrast: 1.1,
            blackPoint: 0.02,
            whitePoint: 0.98,
          },
        }
      );

      expect(toneParams.colorTreatmentType).toBe(1.0);
      expect(toneParams.monoHasTint).toBe(1.0);
      expect(toneParams.monoStrength).toBeCloseTo(0.8);

      const captureResult = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-01',
        CCD_01_COOL
      );

      expect(captureResult).toBeDefined();
      expect(captureResult.blob).toBeInstanceOf(Blob);
      expect(captureResult.width).toBe(1920);
      expect(captureResult.height).toBe(1440);
    });

    it('captures frame with Duotone Color Treatment combining shadow and highlight mapping', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(
        activeFilter,
        {},
        null,
        0,
        null,
        0,
        {
          type: 'duotone',
          duotone: {
            shadowColor: '#1A1829',
            highlightColor: '#F4E8D0',
            strength: 1.0,
            midpoint: 0.5,
            contrast: 1.0,
            blackPoint: 0.0,
            whitePoint: 1.0,
          },
        }
      );

      expect(toneParams.colorTreatmentType).toBe(2.0);
      expect(toneParams.duoStrength).toBe(1.0);
      expect(toneParams.duoMidpoint).toBe(0.5);

      const captureResult = await captureFrame(
        mockVideo,
        '16:9',
        toneParams,
        undefined,
        'none',
        {},
        false,
        'ccd-03',
        CCD_03_POCKET
      );

      expect(captureResult).toBeDefined();
      expect(captureResult.blob).toBeInstanceOf(Blob);
      expect(captureResult.width).toBe(1920);
      expect(captureResult.height).toBe(1080);
    });

    it('renders Duotone Color Treatment through Photo Modes (e.g. CRT, One-Bit)', async () => {
      const activeFilter = getFilterById('classic');
      const toneParams = applyAdjustments(
        activeFilter,
        {},
        null,
        0,
        null,
        0,
        {
          type: 'duotone',
          duotone: {
            shadowColor: '#002244',
            highlightColor: '#FFDD88',
            strength: 1.0,
            midpoint: 0.55,
            contrast: 1.2,
            blackPoint: 0.0,
            whitePoint: 1.0,
          },
        }
      );

      const captureResult = await captureFrame(
        mockVideo,
        '4:3',
        toneParams,
        undefined,
        'crt',
        { crtIntensity: 0.9 },
        false,
        'ccd-02',
        CCD_02_FLASH
      );

      expect(captureResult).toBeDefined();
      expect(captureResult.blob).toBeInstanceOf(Blob);
      expect(captureResult.width).toBe(1920);
      expect(captureResult.height).toBe(1440);
    });
  });
});
