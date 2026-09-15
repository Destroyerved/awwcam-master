export type PhotoModeCategory =
  | 'standard'
  | 'retro'
  | 'experimental'
  | 'vision'
  | 'print'
  | 'sensor';

export type PhotoModeProcessingType =
  | 'shader'
  | 'framebuffer'
  | 'cpu'
  | 'hybrid';

export type PhotoModeRendererKind =
  | 'shader'
  | 'shader-multipass'
  | 'shader-plus-overlay';

export interface PhotoModeControl {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
  description?: string;
}

export interface PhotoModeDefinition {
  id: string;
  name: string;
  label: string;
  shortLabel?: string;
  description: string;
  microDescription?: string;
  category: PhotoModeCategory;
  icon?: string;
  processingType: PhotoModeProcessingType;
  rendererKind: PhotoModeRendererKind;
  fragmentShader?: string;
  requiresPreviousFrame?: boolean;
  requiresFramebuffer?: boolean;
  requiresCpuProcessing?: boolean;
  requiresAnalysisCanvas?: boolean;
  captureOnlyProcessing?: boolean;
  forceAspectRatio?: number | null;
  defaultAspectRatio?: string;
  overlaysHudText?: boolean;
  supportsIntensity?: boolean;
  controls?: readonly PhotoModeControl[];
}
