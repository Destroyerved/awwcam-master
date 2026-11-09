export type StandardAspectRatio =
  // Photo
  | '1:1'
  | '4:3'
  | '5:4'
  | '3:2'
  | '16:9'
  // Portrait
  | '3:4'
  | '2:3'
  | '4:5'
  | '9:16'
  // Classic Cinema
  | '1.33:1'
  | '1.37:1'
  | '1.66:1'
  | '1.85:1'
  | '2:1'
  // IMAX
  | '1.43:1'
  | '1.90:1'
  // Wide Cinema
  | '2.20:1'
  | '2.35:1'
  | '2.39:1'
  | '2.55:1'
  | '2.76:1'
  | '3:1'
  // Special / Other
  | 'original'
  | 'custom'
  // Legacy / Mode-specific
  | '3:7'
  | '9:21';

export type AspectRatio = StandardAspectRatio | (string & {});

export type OutputResolution = 'standard' | 'high' | 'maximum';

export type FormatCategory =
  | 'photo'
  | 'portrait'
  | 'classic_cinema'
  | 'imax'
  | 'wide_cinema'
  | 'other';

export interface CustomDimensions {
  width: number;
  height: number;
}

export type TimerMode = 0 | 3 | 5 | 10;

export type CaptureFlowState = 'idle' | 'counting_down' | 'capturing' | 'processing' | 'reviewing';

export type FlashMode = 'off' | 'on' | 'auto';
