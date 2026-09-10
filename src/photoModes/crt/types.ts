export type CrtPhosphorType = 'white' | 'green' | 'amber';

export interface CrtShaderParameters {
  scanlineDensity?: number;
  enableBloom?: boolean;
  enableAberration?: boolean;
  phosphorColor?: [number, number, number];
  noiseSeed?: number;
}
