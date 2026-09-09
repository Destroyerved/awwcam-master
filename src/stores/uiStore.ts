import { create } from 'zustand';
import { UIPanel } from '../types/ui';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  showGrid: boolean;
  showLevel: boolean;
  soundEnabled: boolean;
  advancedAdjustmentsExpanded: boolean;
  hasSeenFirstTimeHint: boolean;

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
  setAdvancedAdjustmentsExpanded: (expanded: boolean) => void;
  toggleAdvancedAdjustmentsExpanded: () => void;
  setHasSeenFirstTimeHint: (hasSeen: boolean) => void;
  closeAllPanels: () => void;
  resetUI: () => void;
}

const initialState = {
  hudVisible: true,
  activePanel: 'none' as UIPanel,
  showGrid: false,
  showLevel: false,
  soundEnabled: false,
  advancedAdjustmentsExpanded: false,
  hasSeenFirstTimeHint: false,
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
  setAdvancedAdjustmentsExpanded: (advancedAdjustmentsExpanded) =>
    set({ advancedAdjustmentsExpanded }),
  toggleAdvancedAdjustmentsExpanded: () =>
    set((state) => ({
      advancedAdjustmentsExpanded: !state.advancedAdjustmentsExpanded,
    })),
  setHasSeenFirstTimeHint: (hasSeenFirstTimeHint) => set({ hasSeenFirstTimeHint }),
  closeAllPanels: () => set({ activePanel: 'none' }),
  resetUI: () => set(initialState),
}));
