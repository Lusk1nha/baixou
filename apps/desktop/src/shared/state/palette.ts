import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const palettes = ['ocean', 'indigo', 'aurora', 'volt'] as const;
export type Palette = (typeof palettes)[number];

type PaletteState = {
  palette: Palette;
  setPalette: (palette: Palette) => void;
};

// The storage key and shape are read by public/boot.js before React mounts.
export const usePaletteStore = create<PaletteState>()(
  persist((set) => ({ palette: 'ocean', setPalette: (palette) => set({ palette }) }), {
    name: 'baixou-palette',
  }),
);

const apply = (palette: Palette) => {
  if (palette === 'ocean') delete document.documentElement.dataset.palette;
  else document.documentElement.dataset.palette = palette;
};

/** Keeps `<html data-palette>` in sync with the chosen palette (Ocean is the default, no attribute). */
export function syncPalette(): () => void {
  apply(usePaletteStore.getState().palette);
  return usePaletteStore.subscribe((state) => apply(state.palette));
}
