export interface DatamoshShaderParameters {
  intensity: number; // 0.0 to 1.0 (default: 0.50)
  glitchSeed?: number;
}

export interface DatamoshConfig {
  defaultIntensity: number;
  glitchTickIntervalMs: number;
}
