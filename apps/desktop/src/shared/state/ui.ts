import { create } from 'zustand';

type UiState = {
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
  /** Bumped to ask the paste field to take focus (from Ctrl K, for instance). */
  focusAddRequest: number;
  requestFocusAdd: () => void;
};

export const useUiStore = create<UiState>()((set) => ({
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  focusAddRequest: 0,
  requestFocusAdd: () => set((state) => ({ focusAddRequest: state.focusAddRequest + 1 })),
}));
