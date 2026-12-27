import { create } from 'zustand';
import { NO_INSETS, type Box, type Insets } from '../capture/frameGeometry';

interface ViewfinderState {
  /** Space the controls take along the edges of the screen */
  insets: Insets;
  /** Where the picture is on screen, for the controls that sit on it */
  picture: Box | null;
  setInsets: (insets: Insets) => void;
  setPicture: (picture: Box | null) => void;
}

export const useViewfinderStore = create<ViewfinderState>((set) => ({
  insets: NO_INSETS,
  picture: null,
  setInsets: (insets) =>
    set((old) =>
      (Object.keys(insets) as (keyof Insets)[]).every((edge) => old.insets[edge] === insets[edge]) ? old : { insets }
    ),
  setPicture: (picture) => set({ picture }),
}));
