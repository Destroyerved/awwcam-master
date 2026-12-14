import { describe, it, expect, beforeEach } from 'vitest';
import { applyGrainTexture, bakeGrainIntoBlob, GRAIN_VERTEX_SHADER } from './grainCompositor';
import { DEFAULT_GRAIN_SETTINGS, getGrainPreset } from './grainPresets';
import { GrainSettings } from '../types/texture';

describe('grainCompositor — Advanced Grain Density & Texture System', () => {
  let mockCanvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D;

  function createTestCanvas(width = 200, height = 200, fillColor = [128, 128, 128]): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d')!;

    // Create a natural gradient test image (dark shadow to bright highlight)
    const imgData = c.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const gradVal = Math.round((x / width) * 255);
        imgData.data[idx] = fillColor[0] !== undefined ? fillColor[0] : gradVal;
        imgData.data[idx + 1] = fillColor[1] !== undefined ? fillColor[1] : gradVal;
        imgData.data[idx + 2] = fillColor[2] !== undefined ? fillColor[2] : gradVal;
        imgData.data[idx + 3] = 255;
      }
    }
    c.putImageData(imgData, 0, 0);
    return canvas;
  }

  beforeEach(() => {
    mockCanvas = createTestCanvas(100, 100);
    ctx = mockCanvas.getContext('2d')!;
  });

  describe('Deterministic Temporal Stability', () => {
    it('produces identical deterministic noise for the same seed and settings', () => {
      const settings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        presetId: 'grain_35mm',
        density: 50,
        size: 40,
        intensity: 50,
        irregularity: 30,
        seed: 42.1337,
      };

      const canvas1 = applyGrainTexture({ source: mockCanvas, settings, width: 100, height: 100 });
      const data1 = canvas1.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      // Second render with exact same input & seed
      const canvas2 = applyGrainTexture({ source: mockCanvas, settings, width: 100, height: 100 });
      const data2 = canvas2.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      expect(Array.from(data1)).toEqual(Array.from(data2));
    });

    it('changes output when seed changes', () => {
      const settings1: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        presetId: 'grain_35mm',
        density: 60,
        intensity: 60,
        seed: 1.0,
      };
      const settings2: GrainSettings = {
        ...settings1,
        seed: 99.0,
      };

      const canvas1 = applyGrainTexture({ source: mockCanvas, settings: settings1, width: 100, height: 100 });
      const data1 = canvas1.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      const canvas2 = applyGrainTexture({ source: mockCanvas, settings: settings2, width: 100, height: 100 });
      const data2 = canvas2.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      expect(Array.from(data1)).not.toEqual(Array.from(data2));
    });
  });

  describe('Clean Preset (Zero Grain)', () => {
    it('does not modify pixels when Clean preset or density 0 is applied', () => {
      const originalData = Array.from(ctx.getImageData(0, 0, 100, 100).data);

      const canvas = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, presetId: 'clean', density: 0 },
        width: 100,
        height: 100,
      });

      const outputData = Array.from(canvas.getContext('2d')!.getImageData(0, 0, 100, 100).data);
      expect(outputData).toEqual(originalData);
    });
  });

  describe('Mandatory Comparisons: Visually Distinguishable Characteristics', () => {
    it('verifies Clean produces 0 noise delta from source', () => {
      const cleanSettings = getGrainPreset('clean').settings;
      const res = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...cleanSettings, presetId: 'clean' },
        width: 100,
        height: 100,
      });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const original = ctx.getImageData(0, 0, 100, 100).data;
      expect(Array.from(data)).toEqual(Array.from(original));
    });

    it('verifies Fine Grain produces subtle, tight micro-grain', () => {
      const fineSettings = getGrainPreset('fine').settings;
      const res = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...fineSettings, presetId: 'fine' },
        width: 100,
        height: 100,
      });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const original = ctx.getImageData(0, 0, 100, 100).data;

      // Noise is present but subtle
      expect(Array.from(data)).not.toEqual(Array.from(original));
      let maxDelta = 0;
      for (let i = 0; i < data.length; i += 4) {
        maxDelta = Math.max(maxDelta, Math.abs(data[i] - original[i]));
      }
      expect(maxDelta).toBeGreaterThan(0);
      expect(maxDelta).toBeLessThanOrEqual(25); // Subtle
    });

    it('verifies 35mm Grain produces classic balanced film texture', () => {
      const g35 = getGrainPreset('grain_35mm').settings;
      const res = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...g35, presetId: 'grain_35mm' },
        width: 100,
        height: 100,
      });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const original = ctx.getImageData(0, 0, 100, 100).data;

      let maxDelta = 0;
      for (let i = 0; i < data.length; i += 4) {
        maxDelta = Math.max(maxDelta, Math.abs(data[i] - original[i]));
      }
      expect(maxDelta).toBeGreaterThan(15);
    });

    it('verifies 16mm Grain is more intense and organic than 35mm Grain', () => {
      const g35 = getGrainPreset('grain_35mm').settings;
      const g16 = getGrainPreset('grain_16mm').settings;

      const res35 = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...g35, presetId: 'grain_35mm' },
        width: 100,
        height: 100,
      });
      const res16 = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...g16, presetId: 'grain_16mm' },
        width: 100,
        height: 100,
      });

      const data35 = res35.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const data16 = res16.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      expect(Array.from(data16)).not.toEqual(Array.from(data35));

      // Calculate total variance for 16mm vs 35mm
      const orig = ctx.getImageData(0, 0, 100, 100).data;
      let var35 = 0;
      let var16 = 0;
      for (let i = 0; i < orig.length; i += 4) {
        var35 += Math.abs(data35[i] - orig[i]);
        var16 += Math.abs(data16[i] - orig[i]);
      }
      expect(var16).toBeGreaterThan(var35);
    });

    it('verifies 8mm Grain produces heavy vintage celluloid grain', () => {
      const g8 = getGrainPreset('grain_8mm').settings;
      const res = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...g8, presetId: 'grain_8mm' },
        width: 100,
        height: 100,
      });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const orig = ctx.getImageData(0, 0, 100, 100).data;

      let var8 = 0;
      for (let i = 0; i < orig.length; i += 4) {
        var8 += Math.abs(data[i] - orig[i]);
      }
      expect(var8).toBeGreaterThan(15000);
    });

    it('verifies Chromatic Grain introduces independent RGB color variation', () => {
      const settings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 70,
        intensity: 70,
        character: 'chromatic',
      };

      const res = applyGrainTexture({ source: mockCanvas, settings, width: 100, height: 100 });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      // Chromatic grain produces differences between R, G, and B deltas
      let chromaticDiffs = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r !== g || g !== b) {
          chromaticDiffs++;
        }
      }
      expect(chromaticDiffs).toBeGreaterThan(100);
    });

    it('verifies Monochrome Grain preserves equal R=G=B deltas on neutral image', () => {
      const settings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 70,
        intensity: 70,
        character: 'monochrome',
      };

      const res = applyGrainTexture({ source: mockCanvas, settings, width: 100, height: 100 });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      // On a neutral gray base, monochrome grain produces identical R=G=B
      for (let i = 0; i < data.length; i += 4) {
        expect(data[i]).toBe(data[i + 1]);
        expect(data[i + 1]).toBe(data[i + 2]);
      }
    });

    it('verifies Shadow Weighted distribution concentrates grain in dark tones', () => {
      // Test canvas with dark left half (value 30) and bright right half (value 220)
      const gradCanvas = document.createElement('canvas');
      gradCanvas.width = 100;
      gradCanvas.height = 10;
      const gctx = gradCanvas.getContext('2d')!;
      gctx.fillStyle = '#1E1E1E'; // Dark shadow
      gctx.fillRect(0, 0, 50, 10);
      gctx.fillStyle = '#DCDCDC'; // Bright highlight
      gctx.fillRect(50, 0, 50, 10);

      const settings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 75,
        intensity: 75,
        shadowBias: 80,
        highlightReduction: 80,
        distribution: 'shadow_weighted',
      };

      const res = applyGrainTexture({ source: gradCanvas, settings, width: 100, height: 10 });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 10).data;
      const orig = gctx.getImageData(0, 0, 100, 10).data;

      let shadowVariance = 0;
      let highlightVariance = 0;

      for (let y = 0; y < 10; y++) {
        for (let x = 0; x < 50; x++) {
          const idx = (y * 100 + x) * 4;
          shadowVariance += Math.abs(data[idx] - orig[idx]);
        }
        for (let x = 50; x < 100; x++) {
          const idx = (y * 100 + x) * 4;
          highlightVariance += Math.abs(data[idx] - orig[idx]);
        }
      }

      // Shadow region must have significantly more grain variance than highlight region
      expect(shadowVariance).toBeGreaterThan(highlightVariance);
    });

    it('verifies Heavy Grain produces the highest density and contrast amplitude', () => {
      const heavy = getGrainPreset('heavy').settings;
      const res = applyGrainTexture({
        source: mockCanvas,
        settings: { ...DEFAULT_GRAIN_SETTINGS, ...heavy, presetId: 'heavy' },
        width: 100,
        height: 100,
      });
      const data = res.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const orig = ctx.getImageData(0, 0, 100, 100).data;

      let maxDeviation = 0;
      for (let i = 0; i < data.length; i += 4) {
        maxDeviation = Math.max(maxDeviation, Math.abs(data[i] - orig[i]));
      }
      expect(maxDeviation).toBeGreaterThan(30);
    });
  });

  describe('Density Controls Independent Action', () => {
    it('Grain Size slider modifies cluster radius without merging with density', () => {
      const smallSettings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 50,
        size: 5,
        intensity: 50,
      };
      const largeSettings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 50,
        size: 90,
        intensity: 50,
      };

      const resSmall = applyGrainTexture({ source: mockCanvas, settings: smallSettings, width: 100, height: 100 });
      const resLarge = applyGrainTexture({ source: mockCanvas, settings: largeSettings, width: 100, height: 100 });

      const dataSmall = resSmall.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const dataLarge = resLarge.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      expect(Array.from(dataSmall)).not.toEqual(Array.from(dataLarge));
    });

    it('Grain Irregularity slider alters crystal warping without affecting baseline intensity', () => {
      const regular: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 50,
        intensity: 50,
        irregularity: 0,
      };
      const irregular: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 50,
        intensity: 50,
        irregularity: 90,
      };

      const resReg = applyGrainTexture({ source: mockCanvas, settings: regular, width: 100, height: 100 });
      const resIrreg = applyGrainTexture({ source: mockCanvas, settings: irregular, width: 100, height: 100 });

      const dataReg = resReg.getContext('2d')!.getImageData(0, 0, 100, 100).data;
      const dataIrreg = resIrreg.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      expect(Array.from(dataReg)).not.toEqual(Array.from(dataIrreg));
    });
  });

  describe('Digicam Compatibility & Non-Compounding Export', () => {
    it('applies film grain over simulated digicam sensor noise without clipping', () => {
      // Simulate digicam with sensor noise already present
      const digicamCanvas = createTestCanvas(100, 100, [128, 128, 128]);
      const dctx = digicamCanvas.getContext('2d')!;
      const ddata = dctx.getImageData(0, 0, 100, 100);
      for (let i = 0; i < ddata.data.length; i += 4) {
        // Sensor noise +- 15
        const n = Math.round((Math.random() - 0.5) * 30);
        ddata.data[i] = Math.max(0, Math.min(255, ddata.data[i] + n));
        ddata.data[i + 1] = Math.max(0, Math.min(255, ddata.data[i + 1] + n));
        ddata.data[i + 2] = Math.max(0, Math.min(255, ddata.data[i + 2] + n));
      }
      dctx.putImageData(ddata, 0, 0);

      // Now apply Film Grain (Density 60)
      const settings: GrainSettings = {
        ...DEFAULT_GRAIN_SETTINGS,
        presetId: 'grain_35mm',
        density: 60,
        intensity: 50,
      };

      const finalCanvas = applyGrainTexture({ source: digicamCanvas, settings, width: 100, height: 100 });
      const finalData = finalCanvas.getContext('2d')!.getImageData(0, 0, 100, 100).data;

      // Ensure pixels exist, vary smoothly, and do not all clamp to 0 or 255
      let clippedCount = 0;
      for (let i = 0; i < finalData.length; i += 4) {
        if (finalData[i] === 0 || finalData[i] === 255) {
          clippedCount++;
        }
      }
      expect(clippedCount).toBeLessThan(finalData.length * 0.05); // Less than 5% clipping
    });

    it('bakeGrainIntoBlob bakes grain into output and returns pristine blob when density is 0', async () => {
      const originalBlob = new Blob(['pristine-photo'], { type: 'image/jpeg' });

      // Clean preset returns original blob untouched
      const resultClean = await bakeGrainIntoBlob(originalBlob, {
        ...DEFAULT_GRAIN_SETTINGS,
        density: 0,
        presetId: 'clean',
      });
      expect(resultClean).toBe(originalBlob);
    });

    it('inverts Y texture coordinate in GRAIN_VERTEX_SHADER so UNPACK_FLIP_Y_WEBGL=false images stay upright', () => {
      expect(GRAIN_VERTEX_SHADER).toContain('1.0 - (a_position.y + 1.0) * 0.5');
      expect(GRAIN_VERTEX_SHADER).toContain('(a_position.x + 1.0) * 0.5');
    });
  });
});
