import { create } from 'zustand';
import { UIPanel, AppScreen, WorkspaceMode, TerminalTheme, TerminalAccent } from '../types/ui';
import { useDigicamStore } from './digicamStore';

export type ActiveSidebar = 'none' | 'cameras' | 'digicam' | 'filters' | 'photo-mode' | 'adjust' | 'gallery' | 'frames';

export interface UIState {
  hudVisible: boolean;
  activePanel: UIPanel;
  activeSidebar: ActiveSidebar;
  activeCameraSection: 'look' | 'mode' | 'tone' | 'palette';
  desktopWorkspaceMode: WorkspaceMode;
  studioSelectedPhotoId: string | null;
  isShortcutHelpOpen: boolean;
  isDiagnosticsOpen: boolean;
  isAuthModalOpen: boolean;
  isPhotoModeSidebarOpen: boolean;
  isAdjustOpen: boolean;
  isFiltersSidebarOpen: boolean;
  showGrid: boolean;
  showLevel: boolean;
  soundEnabled: boolean;
  advancedAdjustmentsExpanded: boolean;
  hasSeenFirstTimeHint: boolean;
  hasSeenDatamoshHint: boolean;
  currentScreen: AppScreen;
  skipLanding: boolean;
  terminalTheme: TerminalTheme;
  terminalAccent: TerminalAccent;
  hasBooted: boolean;

  // Actions
  setHudVisible: (visible: boolean) => void;
  toggleHud: () => void;
  setActivePanel: (panel: UIPanel) => void;
  togglePanel: (panel: UIPanel) => void;
  setActiveSidebar: (sidebar: ActiveSidebar) => void;
  toggleSidebar: (sidebar: ActiveSidebar) => void;
  setActiveCameraSection: (section: 'look' | 'mode' | 'tone' | 'palette') => void;
  setDesktopWorkspaceMode: (mode: WorkspaceMode) => void;
  setStudioSelectedPhotoId: (id: string | null) => void;
  setShortcutHelpOpen: (open: boolean) => void;
  toggleShortcutHelp: () => void;
  setDiagnosticsOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  setPhotoModeSidebarOpen: (open: boolean) => void;
  togglePhotoModeSidebar: () => void;
  setAdjustOpen: (open: boolean) => void;
  toggleAdjustOpen: () => void;
  setFiltersSidebarOpen: (open: boolean) => void;
  toggleFiltersSidebar: () => void;
  setShowGrid: (show: boolean) => void;
  toggleGrid: () => void;
  setShowLevel: (show: boolean) => void;
  toggleLevel: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  setAdvancedAdjustmentsExpanded: (expanded: boolean) => void;
  toggleAdvancedAdjustmentsExpanded: () => void;
  setHasSeenFirstTimeHint: (hasSeen: boolean) => void;
  setHasSeenDatamoshHint: (hasSeen: boolean) => void;
  setCurrentScreen: (screen: AppScreen) => void;
  setSkipLanding: (skip: boolean) => void;
  setTerminalTheme: (theme: TerminalTheme) => void;
  setTerminalAccent: (accent: TerminalAccent) => void;
  setHasBooted: (hasBooted: boolean) => void;
  closeAllPanels: () => void;
  resetUI: () => void;
}

const initialState = {
  hudVisible: true,
  activePanel: 'none' as UIPanel,
  activeSidebar: 'none' as ActiveSidebar,
  activeCameraSection: 'look' as 'look' | 'mode' | 'tone' | 'palette',
  desktopWorkspaceMode: 'camera' as WorkspaceMode,
  studioSelectedPhotoId: null as string | null,
  isShortcutHelpOpen: false,
  isDiagnosticsOpen: false,
  isAuthModalOpen: false,
  isPhotoModeSidebarOpen: false,
  isAdjustOpen: false,
  isFiltersSidebarOpen: false,
  showGrid: false,
  showLevel: false,
  soundEnabled: false,
  advancedAdjustmentsExpanded: false,
  hasSeenFirstTimeHint: false,
  hasSeenDatamoshHint: false,
  currentScreen: 'camera' as AppScreen,
  skipLanding: true,
  terminalTheme: 'cyan' as TerminalTheme,
  terminalAccent: 'cyan' as TerminalAccent,
  hasBooted: false,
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
  setActiveSidebar: (activeSidebar) => {
    useDigicamStore.setState({ isDigicamSidebarOpen: activeSidebar === 'digicam' });
    set({
      activeSidebar,
      isPhotoModeSidebarOpen: activeSidebar === 'photo-mode',
      isAdjustOpen: activeSidebar === 'adjust',
      isFiltersSidebarOpen: activeSidebar === 'filters',
    });
  },
  toggleSidebar: (sidebar) => {
    const current = useUIStore.getState().activeSidebar;
    const next = current === sidebar ? 'none' : sidebar;
    useDigicamStore.setState({ isDigicamSidebarOpen: next === 'digicam' });
    set({
      activeSidebar: next,
      isPhotoModeSidebarOpen: next === 'photo-mode',
      isAdjustOpen: next === 'adjust',
      isFiltersSidebarOpen: next === 'filters',
    });
  },
  setActiveCameraSection: (activeCameraSection) => set({ activeCameraSection }),
  setDesktopWorkspaceMode: (desktopWorkspaceMode) =>
    set({
      desktopWorkspaceMode,
      activePanel: desktopWorkspaceMode === 'gallery' ? 'gallery' : 'none',
    }),
  setStudioSelectedPhotoId: (studioSelectedPhotoId) => set({ studioSelectedPhotoId }),
  setShortcutHelpOpen: (isShortcutHelpOpen) => set({ isShortcutHelpOpen }),
  toggleShortcutHelp: () =>
    set((state) => ({ isShortcutHelpOpen: !state.isShortcutHelpOpen })),
  setDiagnosticsOpen: (isDiagnosticsOpen) => set({ isDiagnosticsOpen }),
  setAuthModalOpen: (isAuthModalOpen) => set({ isAuthModalOpen }),
  setPhotoModeSidebarOpen: (isPhotoModeSidebarOpen) => set({ isPhotoModeSidebarOpen }),
  togglePhotoModeSidebar: () =>
    set((state) => ({ isPhotoModeSidebarOpen: !state.isPhotoModeSidebarOpen })),
  setAdjustOpen: (isAdjustOpen) => set({ isAdjustOpen }),
  toggleAdjustOpen: () =>
    set((state) => ({ isAdjustOpen: !state.isAdjustOpen })),
  setFiltersSidebarOpen: (isFiltersSidebarOpen) => set({ isFiltersSidebarOpen }),
  toggleFiltersSidebar: () =>
    set((state) => ({ isFiltersSidebarOpen: !state.isFiltersSidebarOpen })),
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
  setHasSeenDatamoshHint: (hasSeenDatamoshHint) => set({ hasSeenDatamoshHint }),
  setCurrentScreen: (currentScreen) => set({ currentScreen }),
  setSkipLanding: (skipLanding) => set({ skipLanding }),
  setTerminalTheme: (terminalTheme) => {
    const accent: TerminalAccent = terminalTheme === 'orange' ? 'amber' : terminalTheme;
    set({ terminalTheme, terminalAccent: accent });
  },
  setTerminalAccent: (terminalAccent) => set({ terminalAccent, terminalTheme: terminalAccent }),
  setHasBooted: (hasBooted) => set({ hasBooted }),
  closeAllPanels: () => {
    useDigicamStore.setState({ isDigicamSidebarOpen: false });
    set((state) => ({
      activePanel: 'none',
      activeSidebar: 'none',
      isPhotoModeSidebarOpen: false,
      isAdjustOpen: false,
      isFiltersSidebarOpen: false,
      desktopWorkspaceMode:
        state.desktopWorkspaceMode === 'gallery' ? 'camera' : state.desktopWorkspaceMode,
    }));
  },
  resetUI: () => set(initialState),
}));
