import { FrameDefinition, FrameId, GuideDefinition, GuideId, FrameSettings } from '../types/frame';

export const DEFAULT_FRAME_SETTINGS: FrameSettings = {
  frameId: 'none',
  borderWidth: 4,
  borderColor: '#FFFFFF',
  innerPadding: 0,
  cornerRadius: 0,
  caption: '',
  showDate: false,
  showTime: false,
  dateStampFormat: 'date_only',
  showCameraLabel: false,
  cameraLabel: 'AWWCAM CCD-03',
  showMarkings: true,
  frameOpacity: 1.0,
  activeGuideId: 'none',
  bakeGuideIntoExport: false,
  spiralDirection: 'br',
};

export const FRAME_REGISTRY: FrameDefinition[] = [
  {
    id: 'clean_border',
    name: 'Clean Border',
    shortLabel: 'BORDER',
    category: 'border',
    description: 'Crisp solid photographic border with customizable thickness and tone',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 5,
      borderColor: '#F5F5F0',
      innerPadding: 2,
      cornerRadius: 0,
    },
    supportedControls: {
      borderWidth: true,
      borderColor: true,
      innerPadding: true,
      cornerRadius: true,
      opacity: true,
    },
  },
  {
    id: 'instant_print',
    name: 'Instant Print',
    shortLabel: 'INSTANT',
    category: 'vintage',
    description: 'Classic Polaroid-style archival print card with wide bottom chin and handwriting area',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 5,
      borderColor: '#F8F6F0',
      innerPadding: 0,
      caption: '',
      showDate: true,
    },
    supportedControls: {
      borderColor: true,
      caption: true,
      dateStamp: true,
      opacity: true,
    },
  },
  {
    id: 'digicam_date',
    name: 'Digicam Date',
    shortLabel: 'DIGICAM',
    category: 'vintage',
    description: 'Authentic 2000s amber LCD digital date/time stamp and Awwcam camera badge',
    aspectRelationship: 'inner_overlay',
    defaultSettings: {
      showDate: true,
      showTime: false,
      showCameraLabel: true,
      cameraLabel: 'AWWCAM CCD-03',
      dateStampFormat: 'date_only',
      frameOpacity: 0.95,
    },
    supportedControls: {
      dateStamp: true,
      timeStamp: true,
      cameraLabel: true,
      opacity: true,
    },
  },
  {
    id: 'negative_35mm',
    name: '35mm Negative',
    shortLabel: '35MM',
    category: 'film',
    description: 'Authentic 35mm film rebate with precision sprocket perforations, frame numbers, and DX edge code',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 8,
      borderColor: '#0A0A0A',
      showMarkings: true,
      showDate: false,
      cameraLabel: 'AWWCAM 400 FILM',
    },
    supportedControls: {
      markings: true,
      cameraLabel: true,
      opacity: true,
    },
  },
  {
    id: 'medium_format_120',
    name: '120 Medium Format',
    shortLabel: '120 FILM',
    category: 'film',
    description: 'Professional 120/220 medium format roll film rebate with registration crosshairs and frame numbering',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 7,
      borderColor: '#0D0D0D',
      showMarkings: true,
      cameraLabel: 'AWWCAM 120',
    },
    supportedControls: {
      markings: true,
      cameraLabel: true,
      opacity: true,
    },
  },
  {
    id: 'cinema_matte',
    name: 'Cinema Matte',
    shortLabel: 'CINEMA',
    category: 'cinema',
    description: 'Theatrical aperture matte with gently rounded film corners, scope letterboxing, and optical soundtrack margin',
    aspectRelationship: 'inner_overlay',
    defaultSettings: {
      borderWidth: 4,
      borderColor: '#050505',
      cornerRadius: 12,
      showMarkings: true,
      cameraLabel: 'SCOPE 2.39',
    },
    supportedControls: {
      borderWidth: true,
      cornerRadius: true,
      cameraLabel: true,
      opacity: true,
    },
  },
  {
    id: 'gallery_print',
    name: 'Gallery Print',
    shortLabel: 'GALLERY',
    category: 'border',
    description: 'Museum-grade archival mat board (passe-partout) with bevel relief line and centered caption title plate',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 8,
      borderColor: '#FAF9F6',
      innerPadding: 3,
      caption: 'EXHIBIT NO. 01',
      showDate: true,
    },
    supportedControls: {
      borderWidth: true,
      borderColor: true,
      innerPadding: true,
      caption: true,
      dateStamp: true,
      opacity: true,
    },
  },
  {
    id: 'contact_sheet',
    name: 'Contact Sheet',
    shortLabel: 'CONTACT',
    category: 'film',
    description: 'Darkroom contact proof with grease pencil red crop marks, negative roll index, and exposure indices',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 6,
      borderColor: '#121212',
      showMarkings: true,
      caption: 'ROLL #04',
    },
    supportedControls: {
      markings: true,
      caption: true,
      opacity: true,
    },
  },
  {
    id: 'viewfinder_corners',
    name: 'Viewfinder Corners',
    shortLabel: 'CORNERS',
    category: 'viewfinder',
    description: 'Precision rangefinder framing brackets, focal reticles, and tactical HUD coordinate indices',
    aspectRelationship: 'inner_overlay',
    defaultSettings: {
      borderColor: '#F5F5F0',
      showMarkings: true,
      frameOpacity: 0.9,
    },
    supportedControls: {
      borderColor: true,
      markings: true,
      opacity: true,
    },
  },
  {
    id: 'minimal_white',
    name: 'Minimal White Border',
    shortLabel: 'WHITE',
    category: 'clean',
    description: 'Crisp architectural hairline white framing border',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 3,
      borderColor: '#FFFFFF',
      innerPadding: 0,
      cornerRadius: 0,
    },
    supportedControls: {
      borderWidth: true,
      opacity: true,
    },
  },
  {
    id: 'minimal_black',
    name: 'Minimal Black Border',
    shortLabel: 'BLACK',
    category: 'clean',
    description: 'Deep obsidian minimalist border isolating photo contrast',
    aspectRelationship: 'outer_wrap',
    defaultSettings: {
      borderWidth: 3,
      borderColor: '#0A0A0A',
      innerPadding: 0,
      cornerRadius: 0,
    },
    supportedControls: {
      borderWidth: true,
      opacity: true,
    },
  },
  {
    id: 'none',
    name: 'No Frame',
    shortLabel: 'RAW',
    category: 'clean',
    description: 'Pure, edge-to-edge unbordered photographic capture',
    aspectRelationship: 'inner_overlay',
    defaultSettings: {
      borderWidth: 0,
      borderColor: 'transparent',
    },
    supportedControls: {},
  },
];

export const GUIDES_REGISTRY: GuideDefinition[] = [
  {
    id: 'rule_of_thirds',
    name: 'Rule of Thirds',
    shortLabel: 'THIRDS',
    description: 'Classical 3×3 golden composition grid with four power-point intersections',
  },
  {
    id: 'golden_ratio',
    name: 'Golden Ratio',
    shortLabel: 'PHI (1:1.618)',
    description: 'Harmonic Phi grid based on the divine proportion (1 : 0.618 : 1)',
  },
  {
    id: 'golden_spiral',
    name: 'Golden Spiral',
    shortLabel: 'SPIRAL',
    description: 'Fibonacci logarithmic spiral guiding visual flow toward dynamic focal center',
  },
  {
    id: 'center_crosshair',
    name: 'Center Crosshair',
    shortLabel: 'CROSSHAIR',
    description: 'Precision central targeting reticle with graduated focal sub-ticks',
  },
  {
    id: 'horizon_level',
    name: 'Horizon Level',
    shortLabel: 'HORIZON',
    description: 'Roll and pitch leveling crossbeam for architectural and landscape alignment',
  },
  {
    id: 'portrait_safe_zone',
    name: 'Portrait Safe Zone',
    shortLabel: 'PORTRAIT',
    description: 'Head-and-shoulders composition boundary for balanced portraiture',
  },
  {
    id: 'cinema_safe_area',
    name: 'Cinema Safe Area',
    shortLabel: 'SAFE AREA',
    description: 'SMPTE standard 90% Action Safe and 80% Title Safe broadcast rectangles',
  },
  {
    id: 'focus_brackets',
    name: 'Focus Brackets',
    shortLabel: 'AF BRACKETS',
    description: 'Central autofocus zone brackets with peripheral subject acquisition marks',
  },
  {
    id: 'anamorphic_guides',
    name: 'Anamorphic Guides',
    shortLabel: 'ANAMORPHIC',
    description: '2.39:1 Scope and 2.0:1 Univisium cinema framing lines',
  },
  {
    id: 'none',
    name: 'Guides Off',
    shortLabel: 'OFF',
    description: 'Clear viewfinder free of composition lines',
  },
];

export function getFrameDefinition(id: FrameId): FrameDefinition {
  const found = FRAME_REGISTRY.find((f) => f.id === id);
  return found || FRAME_REGISTRY[FRAME_REGISTRY.length - 1]; // fallback to 'none'
}

export function getGuideDefinition(id: GuideId): GuideDefinition {
  const found = GUIDES_REGISTRY.find((g) => g.id === id);
  return found || GUIDES_REGISTRY[GUIDES_REGISTRY.length - 1]; // fallback to 'none'
}
