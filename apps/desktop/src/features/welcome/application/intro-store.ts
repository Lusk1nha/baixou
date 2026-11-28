import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type IntroState = {
  seen: boolean;
  markSeen: () => void;
  /** What the person asked to be called. Optional; only used for greetings. */
  name: string;
  setName: (name: string) => void;
};

/** First-run tour state. Lives in the webview, like the theme. */
export const useIntroStore = create<IntroState>()(
  persist(
    (set) => ({
      seen: false,
      markSeen: () => set({ seen: true }),
      name: '',
      setName: (name) => set({ name }),
    }),
    { name: 'baixou-intro' },
  ),
);
