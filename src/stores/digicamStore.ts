import { create } from 'zustand';

interface DigicamState {
  activeDigicamId: string;
  isDigicamSidebarOpen: boolean;

  setActiveDigicamId: (id: string) => void;
  setDigicamSidebarOpen: (isOpen: boolean) => void;
  toggleDigicamSidebar: () => void;
}

export const useDigicamStore = create<DigicamState>((set) => ({
  activeDigicamId: 'ccd-03', // POCKET COLOR is default
  isDigicamSidebarOpen: false,

  setActiveDigicamId: (id) => set({ activeDigicamId: id }),
  setDigicamSidebarOpen: (isOpen) => set({ isDigicamSidebarOpen: isOpen }),
  toggleDigicamSidebar: () => set((state) => ({ isDigicamSidebarOpen: !state.isDigicamSidebarOpen })),
}));
