export type DepthRampType = 'turbo' | 'viridis' | 'grayscale';

export interface DepthRampOption {
  id: DepthRampType;
  label: string;
  dotColor: string;
}

export interface DepthShaderParameters {
  depthRampColors?: number[]; // Flattened array of 15 floats (5 vec3 stops)
  depthContourDensity?: number;
}
