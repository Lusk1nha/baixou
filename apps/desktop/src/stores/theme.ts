import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'system' | 'light' | 'dark';

type ThemeState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

// The storage key and shape are read by public/boot.js before React mounts.
export const useThemeStore = create<ThemeState>()(
  persist((set) => ({ theme: 'system', setTheme: (theme) => set({ theme }) }), {
    name: 'baixou-theme',
  }),
);

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && darkQuery().matches);
  document.documentElement.classList.toggle('dark', dark);
}

/** Keeps the page in sync with the chosen theme and, on "system", with the OS. */
export function syncTheme(): () => void {
  applyTheme(useThemeStore.getState().theme);
  const unsubscribe = useThemeStore.subscribe((state) => applyTheme(state.theme));
  const query = darkQuery();
  const onOsChange = () => applyTheme(useThemeStore.getState().theme);
  query.addEventListener('change', onOsChange);
  return () => {
    unsubscribe();
    query.removeEventListener('change', onOsChange);
  };
}
