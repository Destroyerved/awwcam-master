export type CrtPhosphorType = 'color' | 'white' | 'green' | 'amber';

export interface CrtParameters {
  /** Master intensity blend [0, 1] */
  intensity: number;
  /** Barrel/radial curvature distortion [0, 0.20] */
  barrelDistortion: number;
  /** Horizontal scanline darkness strength [0, 1] */
  scanlineStrength: number;
  /** Scanline raster density multiplier [0.2, 2.0] */
  scanlineDensity: number;
  /** Chromatic aberration RGB offset distance [0, 0.02] */
  chromaticAberration: number;
  /** Highlight bloom/glow intensity [0, 1] */
  bloom: number;
  /** Time-based scanline jitter / sync displacement [0, 0.05] */
  jitter: number;
  /** Phosphor display type */
  phosphor: CrtPhosphorType;
}

export interface CrtShaderParameters {
  crtIntensity?: number;
  crtBarrelDistortion?: number;
  crtScanlineStrength?: number;
  crtScanlineDensity?: number;
  crtAberration?: number;
  crtBloom?: number;
  crtJitter?: number;
  scanlineDensity?: number;
  enableBloom?: boolean;
  enableAberration?: boolean;
  phosphorColor?: [number, number, number];
  isMonochromePhosphor?: boolean;
  noiseSeed?: number;
}

