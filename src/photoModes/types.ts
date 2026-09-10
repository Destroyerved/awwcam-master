export type PhotoModeRendererKind =
  | 'shader'
  | 'shader-multipass'
  | 'shader-plus-overlay';

export interface PhotoModeDefinition {
  id: string;
  label: string;
  description: string;
  rendererKind: PhotoModeRendererKind;
  fragmentShader?: string;
  requiresPreviousFrame?: boolean;
  requiresAnalysisCanvas?: boolean;
  defaultAspectRatio?: string;
}
