export type NightVisionPhosphorType = 'green' | 'white' | 'amber';

export type NightVisionMaskType = 'circle' | 'binocular' | 'full';

export interface NightVisionShaderParameters {
  phosphorColor?: [number, number, number];
  gain?: number; // low-light shadow lift gain, 0.0 - 1.0 (default 0.75)
  noiseAmount?: number; // tube scintillation static noise, 0.0 - 1.0 (default 0.18)
  enableBloom?: boolean; // highlight bloom glow (default true)
  goggleMaskMode?: number; // 0.0 = full, 1.0 = circle, 2.0 = binocular (default 1.0)
  enableHexGrid?: boolean; // microchannel plate (MCP) hex mesh (default true)
}
