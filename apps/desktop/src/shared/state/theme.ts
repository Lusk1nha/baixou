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

// Where the user last pressed: the new theme grows from there.
let origin = { x: 0, y: 0 };

const isDark = (theme: Theme) => theme === 'dark' || (theme === 'system' && darkQuery().matches);

/** The Linux desktop webview. A view transition makes WebKitGTK 2.52 enter accelerated compositing mid-page: without
 * the DMA-BUF renderer (D32) that dereferences a missing backing store and kills the app (AcceleratedBackingStore::update),
 * so it gets the fade. Chrome and Firefox on Linux keep the reveal. */
export const isWebKitGtk = (userAgent: string) =>
  /Linux/.test(userAgent) &&
  /AppleWebKit/.test(userAgent) &&
  !/Chrome|Chromium|Android/.test(userAgent);

/** Switches theme with a circular reveal from the last press; falls back to a colour fade, or nothing. */
function transitionTheme(theme: Theme) {
  const root = document.documentElement;
  if (root.classList.contains('dark') === isDark(theme)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return applyTheme(theme);
  if (!document.startViewTransition || isWebKitGtk(navigator.userAgent)) {
    root.classList.add('theme-fade');
    applyTheme(theme);
    window.setTimeout(() => root.classList.remove('theme-fade'), 350);
    return;
  }
  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  void document
    .startViewTransition(() => applyTheme(theme))
    .ready.then(() =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 600,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    );
}

/** Keeps the page in sync with the chosen theme and, on "system", with the OS. */
export function syncTheme(): () => void {
  origin = { x: innerWidth / 2, y: 0 };
  const remember = (e: PointerEvent) => (origin = { x: e.clientX, y: e.clientY });
  window.addEventListener('pointerdown', remember, true);
  applyTheme(useThemeStore.getState().theme);
  const unsubscribe = useThemeStore.subscribe((state) => transitionTheme(state.theme));
  const query = darkQuery();
  const onOsChange = () => applyTheme(useThemeStore.getState().theme);
  query.addEventListener('change', onOsChange);
  return () => {
    unsubscribe();
    window.removeEventListener('pointerdown', remember, true);
    query.removeEventListener('change', onOsChange);
  };
}
