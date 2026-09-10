import { describe, it, expect, vi } from 'vitest';
import { nightVisionFragmentShader } from './nightVision.frag';
import {
  NIGHT_VISION_PHOSPHOR_COLORS,
  NIGHT_VISION_PHOSPHOR_OPTIONS,
  NIGHT_VISION_MASK_OPTIONS,
  DEFAULT_NIGHT_VISION_PHOSPHOR,
  DEFAULT_NIGHT_VISION_MASK,
} from './constants';
import { renderNightVisionHUD } from './hudOverlay';

describe('Night Vision Photo Mode', () => {
  describe('GLSL ES 3.00 Fragment Shader', () => {
    it('declares #version 300 es and precision highp float', () => {
      expect(nightVisionFragmentShader).toContain('#version 300 es');
      expect(nightVisionFragmentShader).toContain('precision highp float;');
    });

    it('declares all required Night Vision uniforms', () => {
      expect(nightVisionFragmentShader).toContain('uniform sampler2D u_videoTexture;');
      expect(nightVisionFragmentShader).toContain('uniform vec2 u_texelSize;');
      expect(nightVisionFragmentShader).toContain('uniform vec2 u_resolution;');
      expect(nightVisionFragmentShader).toContain('uniform float u_time;');
      expect(nightVisionFragmentShader).toContain('uniform float u_noiseSeed;');
      expect(nightVisionFragmentShader).toContain('uniform vec3 u_nvColor;');
      expect(nightVisionFragmentShader).toContain('uniform float u_nvGain;');
      expect(nightVisionFragmentShader).toContain('uniform float u_nvNoise;');
      expect(nightVisionFragmentShader).toContain('uniform float u_nvBloom;');
      expect(nightVisionFragmentShader).toContain('uniform float u_nvGoggleMask;');
      expect(nightVisionFragmentShader).toContain('uniform float u_nvHexGrid;');
    });

    it('contains Rec.709 luminance conversion weights', () => {
      expect(nightVisionFragmentShader).toContain('dot(rawColor.rgb, vec3(0.2126, 0.7152, 0.0722))');
    });

    it('contains heavy gain and shadow lift formula', () => {
      expect(nightVisionFragmentShader).toContain('float shadowWeight = 1.0 - smoothstep(0.0, 0.55, luma);');
      expect(nightVisionFragmentShader).toContain('pow(luma, 0.68)');
    });

    it('contains 4-tap neighbor sampling for bright source bloom', () => {
      expect(nightVisionFragmentShader).toContain('vec2 offset = u_texelSize * 2.5;');
      expect(nightVisionFragmentShader).toContain('float neighborLuma = (l0 + l1 + l2 + l3) * 0.25;');
      expect(nightVisionFragmentShader).toContain('if (neighborLuma > 0.75)');
    });

    it('contains circular and dual-circle goggle masking logic', () => {
      expect(nightVisionFragmentShader).toContain('if (u_nvGoggleMask > 1.5)');
      expect(nightVisionFragmentShader).toContain('else if (u_nvGoggleMask > 0.5)');
    });

    it('contains microchannel plate (MCP) hexagonal grid', () => {
      expect(nightVisionFragmentShader).toContain('if (u_nvHexGrid > 0.5)');
      expect(nightVisionFragmentShader).toContain('vec2 r = vec2(1.0, 1.7320508);');
    });
  });

  describe('Constants & Configuration', () => {
    it('defines P43 green, WP white, and amber phosphor color swatches', () => {
      expect(NIGHT_VISION_PHOSPHOR_COLORS.green).toEqual([0.45, 1.0, 0.28]);
      expect(NIGHT_VISION_PHOSPHOR_COLORS.white).toEqual([0.85, 0.96, 1.0]);
      expect(NIGHT_VISION_PHOSPHOR_COLORS.amber).toEqual([1.0, 0.75, 0.25]);
    });

    it('defines phosphor and mask options with proper defaults', () => {
      expect(NIGHT_VISION_PHOSPHOR_OPTIONS).toHaveLength(3);
      expect(NIGHT_VISION_MASK_OPTIONS).toHaveLength(3);
      expect(DEFAULT_NIGHT_VISION_PHOSPHOR).toBe('green');
      expect(DEFAULT_NIGHT_VISION_MASK).toBe('circle');
    });
  });

  describe('HUD Overlay Canvas Renderer', () => {
    it('renders tactical readout, battery, and optical reticle onto 2D context', () => {
      const fillTextSpy = vi.fn();
      const strokeSpy = vi.fn();
      const saveSpy = vi.fn();
      const restoreSpy = vi.fn();
      const beginPathSpy = vi.fn();
      const moveToSpy = vi.fn();
      const lineToSpy = vi.fn();

      const mockCtx = {
        save: saveSpy,
        restore: restoreSpy,
        fillText: fillTextSpy,
        stroke: strokeSpy,
        beginPath: beginPathSpy,
        moveTo: moveToSpy,
        lineTo: lineToSpy,
        font: '',
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        textBaseline: '',
        textAlign: '',
      } as unknown as CanvasRenderingContext2D;

      renderNightVisionHUD({
        ctx: mockCtx,
        width: 1280,
        height: 720,
        phosphor: 'green',
        gainPercent: 87,
        batteryPercent: 78,
      });

      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(restoreSpy).toHaveBeenCalledTimes(1);
      expect(fillTextSpy).toHaveBeenCalledWith(
        expect.stringContaining('GEN 3 · GAIN 87%'),
        expect.any(Number),
        expect.any(Number)
      );
      expect(fillTextSpy).toHaveBeenCalledWith(
        expect.stringContaining('PWR [▮▮▮▯] 78%'),
        expect.any(Number),
        expect.any(Number)
      );
      expect(strokeSpy).toHaveBeenCalled();
    });
  });
});
