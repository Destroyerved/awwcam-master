export type UIPanel = 'none' | 'filters' | 'adjustments' | 'gallery' | 'settings' | 'aspect_ratio' | 'timer' | 'photo_mode_options';

export type AppScreen = 'landing' | 'camera';

export type TerminalAccent = 'cyan' | 'amber' | 'red' | 'green';

export type TerminalTheme = TerminalAccent | 'orange';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  showHistogram: boolean;
}
