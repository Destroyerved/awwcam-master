import { describe, it, expect } from 'vitest';
import {
  depthMapFragmentShader,
  DEPTH_RAMP_STOPS,
  getDepthRampFloats,
  DEPTH_RAMP_OPTIONS,
} from './index';

describe('Depth Map Photo Mode', () => {
  describe('Shader', () => {
    it('defines standard GLSL ES 3.00 uniforms and depth ramp array', () => {
      expect(depthMapFragmentShader).toContain('#version 300 es');
      expect(depthMapFragmentShader).toContain('uniform sampler2D u_videoTexture;');
      expect(depthMapFragmentShader).toContain('uniform vec2 u_texelSize;');
      expect(depthMapFragmentShader).toContain('uniform vec2 u_resolution;');
      expect(depthMapFragmentShader).toContain('uniform vec3 u_depthRampColors[5];');
      expect(depthMapFragmentShader).toContain('vec3 sampleDepthRamp(float d)');
      expect(depthMapFragmentShader).toContain('1.0 - gl_FragCoord.y / max(u_resolution.y, 1.0)');
      expect(depthMapFragmentShader).toContain('fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);');
    });
  });

  describe('Color Ramp Constants', () => {
    it('defines 5 stops for turbo, viridis, and grayscale presets', () => {
      expect(DEPTH_RAMP_STOPS.turbo).toHaveLength(5);
      expect(DEPTH_RAMP_STOPS.viridis).toHaveLength(5);
      expect(DEPTH_RAMP_STOPS.grayscale).toHaveLength(5);

      // Verify each stop is a valid RGB triplet with values in [0, 1]
      for (const ramp of ['turbo', 'viridis', 'grayscale'] as const) {
        DEPTH_RAMP_STOPS[ramp].forEach((stop) => {
          expect(stop).toHaveLength(3);
          stop.forEach((val) => {
            expect(val).toBeGreaterThanOrEqual(0.0);
            expect(val).toBeLessThanOrEqual(1.0);
          });
        });
      }
    });

    it('flattens ramp stops to 15 floats for WebGL uniform upload', () => {
      const turboFloats = getDepthRampFloats('turbo');
      expect(turboFloats).toHaveLength(15);

      const viridisFloats = getDepthRampFloats('viridis');
      expect(viridisFloats).toHaveLength(15);

      const grayscaleFloats = getDepthRampFloats('grayscale');
      expect(grayscaleFloats).toHaveLength(15);
    });

    it('defines options for UI swatch picker', () => {
      expect(DEPTH_RAMP_OPTIONS).toHaveLength(3);
      const ids = DEPTH_RAMP_OPTIONS.map((o) => o.id);
      expect(ids).toEqual(['turbo', 'viridis', 'grayscale']);
    });
  });
});
