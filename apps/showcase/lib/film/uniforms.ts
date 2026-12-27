import type { Look } from './looks';

export type UniformValue = number | number[];

/** Light leaks start in a corner: top left, top right, bottom right or bottom left. */
const LEAK_CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Settings of the shader that this site leaves alone. */
export const NEUTRAL: Record<string, UniformValue> = {
  u_intensity: 1,
  u_whitePoint: 1,
  u_gamma: 1,
  u_contrast: 1,
  u_uvScale: [1, 1],
  u_uvOffset: [0, 0],
};

/** The same mapping from a look to the shader as in the web app (WebGL2Renderer.ts). */
export function filmUniforms(look: Look): Record<string, UniformValue> {
  const m = look.colorMatrix;
  const { toneCurve, halation, bloom, lightLeak } = look;
  // A plain CCD look has none of the analog effects, not even the vignette in its data
  const analog =
    look.engineGroup === 'film' || bloom.strength > 0 || halation.strength > 0 || lightLeak.strength > 0 || toneCurve.fade > 0 || look.monochrome;
  const film = (value: number) => (analog ? value : 0);
  return {
    u_digicamEnable: 1,
    // Written row by row in the data, but WebGL wants it column by column
    u_digicamColorMatrix: [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]],
    u_digicamWhiteBalance: look.whiteBalance,
    u_digicamContrast: look.contrast,
    u_digicamSaturation: look.saturation,
    u_digicamHighlightClip: look.highlightResponse,
    u_digicamShadowClip: look.shadowResponse,
    u_digicamSharpening: look.sharpening,
    u_digicamNoise: look.noise,
    u_digicamJpegStrength: look.jpegStrength,
    u_digicamFlash: look.flashProfile,
    u_digicamLensDistortion: look.lensDistortion,
    u_digicamChromaticAberration: look.chromaticAberration,
    u_filmFade: film(toneCurve.fade),
    u_filmHalation: film(halation.strength),
    u_filmHalationThreshold: halation.threshold,
    u_filmHalationColor: halation.color,
    u_filmBloom: film(bloom.strength),
    u_filmBloomThreshold: bloom.threshold,
    u_filmStrength: look.defaultStrength,
    u_filmMonochrome: look.monochrome ? 1 : 0,
    u_filmToneBlackPoint: toneCurve.blackPoint,
    u_filmToneWhitePoint: toneCurve.whitePoint,
    u_filmToneGamma: toneCurve.gamma,
    u_filmToneShadows: toneCurve.shadows,
    u_filmToneMidtones: toneCurve.midtones,
    u_filmToneHighlights: toneCurve.highlights,
    u_filmLightLeak: film(lightLeak.strength),
    u_filmLeakColor: lightLeak.color,
    u_filmLeakOrigin: LEAK_CORNERS[lightLeak.corner] ?? LEAK_CORNERS[0],
    u_filmVignette: film(look.vignette.strength),
    u_filmShadowTint: look.shadowTint,
    u_filmHighlightTint: look.highlightTint,
  };
}
