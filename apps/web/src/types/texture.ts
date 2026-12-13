export type GrainPresetId =
  | 'clean'
  | 'fine'
  | 'grain_35mm'
  | 'grain_16mm'
  | 'grain_8mm'
  | 'coarse'
  | 'heavy'
  | 'digital_noise';

export type GrainCharacter = 'monochrome' | 'chromatic' | 'mixed';

export type GrainDistribution =
  | 'uniform'
  | 'shadow_weighted'
  | 'highlight_weighted'
  | 'fine_clustered'
  | 'organic_clustered';

export interface GrainSettings {
  presetId: GrainPresetId;
  density: number;            // 0–100: particle spatial frequency / count
  size: number;               // 0–100: grain cluster radius
  intensity: number;          // 0–100: contrast amplitude of variation
  irregularity: number;       // 0–100: fractal crystal lattice deformation
  shadowBias: number;         // 0–100: deposition weighting in dark tones
  highlightReduction: number; // 0–100: attenuation roll-off in bright areas
  character: GrainCharacter;  // monochrome, chromatic, or mixed
  distribution: GrainDistribution; // statistical distribution across dynamic range
  seed: number;               // stable deterministic noise seed
}

export interface GrainPresetDefinition {
  id: GrainPresetId;
  name: string;
  shortLabel: string;
  description: string;
  settings: Omit<GrainSettings, 'presetId' | 'seed'>;
}
