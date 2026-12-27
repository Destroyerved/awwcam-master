import { describe, it, expect } from 'vitest';
import { baseFragmentShader } from './base.frag';

describe('baseFragmentShader', () => {
  it('contains Rec.709 luminance calculation', () => {
    expect(baseFragmentShader).toContain('dot(color.rgb, vec3(0.2126, 0.7152, 0.0722))');
  });

  it('contains all required uniform declarations', () => {
    expect(baseFragmentShader).toContain('uniform float u_exposure;');
    expect(baseFragmentShader).toContain('uniform float u_blackPoint;');
    expect(baseFragmentShader).toContain('uniform float u_whitePoint;');
    expect(baseFragmentShader).toContain('uniform float u_gamma;');
    expect(baseFragmentShader).toContain('uniform float u_contrast;');
    expect(baseFragmentShader).toContain('uniform float u_shadows;');
    expect(baseFragmentShader).toContain('uniform float u_highlights;');
    expect(baseFragmentShader).toContain('uniform float u_blacksTrim;');
    expect(baseFragmentShader).toContain('uniform float u_whitesTrim;');
    expect(baseFragmentShader).toContain('uniform float u_vignetteStrength;');
    expect(baseFragmentShader).toContain('uniform float u_grainAmount;');
    expect(baseFragmentShader).toContain('uniform float u_grainSeed;');
    expect(baseFragmentShader).toContain('uniform float u_grainSize;');
    expect(baseFragmentShader).toContain('uniform float u_sharpness;');
    expect(baseFragmentShader).toContain('uniform vec2 u_texelSize;');
    expect(baseFragmentShader).toContain('uniform vec2 u_resolution;');
    // Darkroom Tone & Palette uniforms
    expect(baseFragmentShader).toContain('uniform vec3 u_shadowColor;');
    expect(baseFragmentShader).toContain('uniform vec3 u_midtoneColor;');
    expect(baseFragmentShader).toContain('uniform vec3 u_highlightColor;');
    expect(baseFragmentShader).toContain('uniform float u_tintIntensity;');
    expect(baseFragmentShader).toContain('uniform vec3 u_shadowTintColor;');
    expect(baseFragmentShader).toContain('uniform vec3 u_midtoneTintColor;');
    expect(baseFragmentShader).toContain('uniform vec3 u_highlightTintColor;');
    expect(baseFragmentShader).toContain('uniform float u_paletteStrength;');
    expect(baseFragmentShader).toContain('uniform float u_monochrome;');
    expect(baseFragmentShader).toContain('uniform float u_ditherMode;');
  });

  it('contains Bayer 4x4 and 8x8 ordered dithering matrices and threshold snapping stage', () => {
    expect(baseFragmentShader).toContain('const float bayer4x4[16]');
    expect(baseFragmentShader).toContain('const float bayer8x8[64]');
    expect(baseFragmentShader).toContain('if (u_ditherMode > 0.5) {');
    expect(baseFragmentShader).toContain('L = L < threshold ? 0.0 : 1.0;');
  });

  it('contains smoothstep shadows and highlights split adjustment', () => {
    expect(baseFragmentShader).toContain('float shadowWeight = 1.0 - smoothstep(0.0, 0.5, L);');
    expect(baseFragmentShader).toContain('float highlightWeight = smoothstep(0.5, 1.0, L);');
  });

  it('contains blacks and whites extreme trim weighting', () => {
    expect(baseFragmentShader).toContain('float blackTrimWeight = 1.0 - smoothstep(0.0, 0.2, L);');
    expect(baseFragmentShader).toContain('float whiteTrimWeight = smoothstep(0.8, 1.0, L);');
  });

  it('contains 4-tap unsharp mask sharpness stage', () => {
    expect(baseFragmentShader).toContain('vec2(u_texelSize.x, 0.0)');
    expect(baseFragmentShader).toContain('vec2(0.0, u_texelSize.y)');
    expect(baseFragmentShader).toContain('float blurL = (l0 + l1 + l2 + l3) * 0.25;');
  });

  it('contains radial vignette calculation from center', () => {
    expect(baseFragmentShader).toContain('vec2 uvFromCenter = v_texCoord - vec2(0.5);');
    expect(baseFragmentShader).toContain('smoothstep(0.3, 0.85, dist) * u_vignetteStrength');
  });

  it('contains procedural per-pixel grain formula', () => {
    expect(baseFragmentShader).toContain('vec2 grainCoord = (v_texCoord * u_resolution) / max(u_grainSize, 0.5);');
    expect(baseFragmentShader).toContain('sin(dot(grainCoord + vec2(u_grainSeed');
  });

  it('computes luminance-derived color adjustment curve, 3-way palette grading, monochrome blend, and duotone stage', () => {
    expect(baseFragmentShader).toContain('float lumaRatio = baseL > 0.0001 ? (L / baseL) : 1.0;');
    expect(baseFragmentShader).toContain('vec3 colorAdjusted = baseL > 0.0001 ? clamp(color.rgb * lumaRatio, 0.0, 1.0) : vec3(L);');
    expect(baseFragmentShader).toContain('if (u_paletteStrength > 0.0001) {');
    expect(baseFragmentShader).toContain('float shadowStrength = min(pStr * 1.4, 1.0);');
    expect(baseFragmentShader).toContain('float highlightStrength = min(pStr * 1.4, 1.0);');
    expect(baseFragmentShader).toContain('vec3 shadowGraded = tinted * (u_shadowTintColor * 2.0);');
    expect(baseFragmentShader).toContain('tinted = mix(tinted, midtoneGraded, midtoneWeight * midtoneStrength);');
    expect(baseFragmentShader).toContain('vec3 finalColorRgb = mix(colorAdjusted, vec3(L), clamp(u_monochrome, 0.0, 1.0));');
    expect(baseFragmentShader).toContain('if (u_monochrome > 0.001 && u_tintIntensity > 0.0001) {');
    expect(baseFragmentShader).toContain('duotoneColor = mix(u_shadowColor, u_midtoneColor, L * 2.0);');
    expect(baseFragmentShader).toContain('duotoneColor = mix(u_midtoneColor, u_highlightColor, (L - 0.5) * 2.0);');
    expect(baseFragmentShader).toContain('fragColor = vec4(finalColorRgb, color.a);');
  });

  it('sharpens the detail of the camera picture, not the color change of the look', () => {
    expect(baseFragmentShader).toContain('(rawSensorRgb - blur) * u_digicamSharpening');
    expect(baseFragmentShader).not.toContain('(color.rgb - blur)');
  });

  it('shrinks the blocks of the JPEG effect along with a small preview', () => {
    expect(baseFragmentShader).toContain('float previewScale = min(max(u_resolution.x, u_resolution.y) / 1440.0, 1.0);');
    expect(baseFragmentShader).toContain('if (blockSize > 1.0)');
  });
});
