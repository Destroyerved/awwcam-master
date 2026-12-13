export type UIPanel =
  | 'none'
  | 'filters'
  | 'adjustments'
  | 'gallery'
  | 'settings'
  | 'aspect_ratio'
  | 'timer'
  | 'photo_mode_options'
  | 'photo_mode_sidebar'
  | 'look'
  | 'palette'
  | 'tone';

export type AppScreen = 'landing' | 'camera';

export type WorkspaceMode = 'camera' | 'studio' | 'gallery';

export type TerminalAccent = 'cyan' | 'amber' | 'red' | 'green';

export type TerminalTheme = TerminalAccent | 'orange';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  showHistogram: boolean;
}
