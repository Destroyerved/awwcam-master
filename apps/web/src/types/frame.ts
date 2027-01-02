export type FrameId =
  | 'clean_border'
  | 'instant_print'
  | 'digicam_date'
  | 'negative_35mm'
  | 'medium_format_120'
  | 'cinema_matte'
  | 'gallery_print'
  | 'contact_sheet'
  | 'viewfinder_corners'
  | 'minimal_white'
  | 'minimal_black'
  /** Paper of an old camera. It comes with the camera, so the frame picker doesn't list it. */
  | 'camera_instant'
  | 'camera_border'
  | 'none';

export type GuideId =
  | 'none'
  | 'rule_of_thirds'
  | 'golden_ratio'
  | 'golden_spiral'
  | 'center_crosshair'
  | 'horizon_level'
  | 'portrait_safe_zone'
  | 'cinema_safe_area'
  | 'focus_brackets'
  | 'anamorphic_guides';

export type DateStampFormat = 'date_only' | 'date_and_time' | 'time_only';

export type FrameAspectRelationship =
  | 'outer_wrap'    // Expands outside photo, preserving photo's internal aspect ratio
  | 'inner_overlay' // Overlays directly within or at the borders of the photo area
  | 'inset_matte';  // Letterboxes with inner padding

export interface FrameSettings {
  frameId: FrameId;
  borderWidth: number;       // relative border thickness percentage (1 to 20)
  borderColor: string;       // hex or CSS color
  innerPadding: number;      // padding between image and border
  cornerRadius: number;      // rounded corners in pixels or relative
  caption: string;           // optional caption / handwritten note
  showDate: boolean;         // whether date stamp is displayed
  showTime: boolean;         // whether time stamp is displayed
  dateStampFormat: DateStampFormat;
  showCameraLabel: boolean;  // e.g. "AWWCAM CCD-03"
  cameraLabel: string;
  showMarkings: boolean;     // sprocket holes, frame numbers, grease pencil
  frameOpacity: number;      // 0.0 to 1.0
  activeGuideId: GuideId;    // active viewfinder composition guide
  bakeGuideIntoExport: boolean; // whether to bake composition guide into final print
  spiralDirection: 'tl' | 'tr' | 'bl' | 'br';
}

export interface FrameDefinition {
  id: FrameId;
  name: string;
  shortLabel: string;
  category: 'border' | 'vintage' | 'film' | 'cinema' | 'viewfinder' | 'clean';
  description: string;
  aspectRelationship: FrameAspectRelationship;
  defaultSettings: Partial<FrameSettings>;
  supportedControls: {
    borderWidth?: boolean;
    borderColor?: boolean;
    innerPadding?: boolean;
    cornerRadius?: boolean;
    caption?: boolean;
    dateStamp?: boolean;
    timeStamp?: boolean;
    cameraLabel?: boolean;
    markings?: boolean;
    opacity?: boolean;
  };
}

export interface GuideDefinition {
  id: GuideId;
  name: string;
  shortLabel: string;
  description: string;
}
