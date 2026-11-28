import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type IntroState = { seen: boolean; markSeen: () => void };

/** Whether the first-run tour was already shown (or skipped). Lives in the webview, like the theme. */
export const useIntroStore = create<IntroState>()(
  persist((set) => ({ seen: false, markSeen: () => set({ seen: true }) }), {
    name: 'baixou-intro',
  }),
);
