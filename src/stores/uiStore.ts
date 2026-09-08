import { create } from 'zustand';
import { UIPanel } from '../types/ui';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  soundEnabled: boolean;

  // Actions
  setHudVisible: (visible: boolean) => void;
  toggleHud: () => void;
  setActivePanel: (panel: UIPanel) => void;
  togglePanel: (panel: UIPanel) => void;
  setShowGrid: (show: boolean) => void;
  toggleGrid: () => void;
  setShowLevel: (show: boolean) => void;
  toggleLevel: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  closeAllPanels: () => void;
  resetUI: () => void;
}

const initialState = {
  hudVisible: true,
  activePanel: 'none' as UIPanel,
  showGrid: false,
  showLevel: false,
  soundEnabled: false,
};

export const useUIStore = create<UIState>((set) => ({
  ...initialState,

  setHudVisible: (hudVisible) => set({ hudVisible }),
  toggleHud: () => set((state) => ({ hudVisible: !state.hudVisible })),
  setActivePanel: (activePanel) => set({ activePanel }),
  togglePanel: (panel) =>
    set((state) => ({
      activePanel: state.activePanel === panel ? 'none' : panel,
    })),
  setShowGrid: (showGrid) => set({ showGrid }),
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setShowLevel: (showLevel) => set({ showLevel }),
  toggleLevel: () => set((state) => ({ showLevel: !state.showLevel })),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
  closeAllPanels: () => set({ activePanel: 'none' }),
  resetUI: () => set(initialState),
}));
