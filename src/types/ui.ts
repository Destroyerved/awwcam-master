export type UIPanel = 'none' | 'filters' | 'adjustments' | 'gallery' | 'settings' | 'aspect_ratio' | 'timer';

export type AppScreen = 'landing' | 'camera';

export type TerminalTheme = 'cyan' | 'orange';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  showHistogram: boolean;
}
