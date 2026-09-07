export type UIPanel = 'none' | 'filters' | 'adjustments' | 'gallery' | 'settings' | 'aspect_ratio' | 'timer';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  showHistogram: boolean;
}
